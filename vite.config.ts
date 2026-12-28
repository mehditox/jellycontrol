import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import http from 'node:http';
import https from 'node:https';
import type { IncomingMessage, ServerResponse } from 'node:http';

const DEFAULT_PROXY_TARGETS: Record<string, string> = {
  seerr: 'http://localhost:5055',
  radarr: 'http://localhost:7878',
  sonarr: 'http://localhost:8989',
  qbt: 'http://localhost:8081',
  jellyfin: 'http://localhost:8096',
  gdrive: 'http://localhost:8097',
};

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

function readRawBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function rewriteSetCookie(cookie: string): string {
  return cookie
    .replace(/;\s*Domain=[^;]*/gi, '')
    .replace(/;\s*Secure/gi, '')
    .replace(/;\s*SameSite=[^;]*/gi, '; SameSite=Lax');
}

/**
 * Dynamic CORS-free proxy middleware for browser dev mode.
 * Routes: /proxy/seerr, /proxy/radarr, /proxy/sonarr, /proxy/qbt, /proxy/jellyfin, /proxy/gdrive
 * Clients can override the upstream base URL per request via header `X-JC-Target: http://host:port`.
 */
function jellyControlProxyPlugin(): Plugin {
  const handleProxy = async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ) => {
    const rawUrl = req.url ?? '';
    const match = rawUrl.match(/^\/proxy\/(seerr|radarr|sonarr|qbt|jellyfin|gdrive)(\/.*|\?.*)?$/);
    if (!match) {
      return next();
    }

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.end();
      return;
    }

    const service = match[1];
    const remainder = match[2] ?? '';
    const customTarget = req.headers['x-jc-target'];
    const targetBase =
      typeof customTarget === 'string' && customTarget.trim().length > 0
        ? customTarget.trim().replace(/\/+$/, '')
        : DEFAULT_PROXY_TARGETS[service];

    let upstreamUrl: URL;
    try {
      upstreamUrl = new URL(`${targetBase}${remainder.startsWith('/') || remainder.startsWith('?') ? remainder : remainder ? `/${remainder}` : ''}`);
      if (upstreamUrl.protocol !== 'http:' && upstreamUrl.protocol !== 'https:') {
        throw new Error('Only http/https targets are permitted');
      }
    } catch (err) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: 'Invalid proxy target URL',
          detail: err instanceof Error ? err.message : String(err),
        }),
      );
      return;
    }

    const outboundHeaders: Record<string, string | string[]> = {};
    for (const [key, value] of Object.entries(req.headers)) {
      const lower = key.toLowerCase();
      if (
        value === undefined ||
        HOP_BY_HOP_HEADERS.has(lower) ||
        lower === 'x-jc-target' ||
        lower === 'origin' ||
        lower === 'referer'
      ) {
        continue;
      }
      outboundHeaders[lower] = value;
    }

    // qBittorrent checks Origin/Referer for CSRF protection; align them with target origin.
    if (service === 'qbt') {
      outboundHeaders.origin = upstreamUrl.origin;
      outboundHeaders.referer = `${upstreamUrl.origin}/`;
    }

    const body =
      req.method && !['GET', 'HEAD'].includes(req.method.toUpperCase())
        ? await readRawBody(req)
        : undefined;
    if (body && body.length > 0) {
      outboundHeaders['content-length'] = String(body.length);
    }

    const client = upstreamUrl.protocol === 'https:' ? https : http;
    const proxyReq = client.request(
      upstreamUrl,
      {
        method: req.method ?? 'GET',
        headers: outboundHeaders,
        timeout: 15000,
      },
      (proxyRes) => {
        res.statusCode = proxyRes.statusCode ?? 502;
        for (const [key, value] of Object.entries(proxyRes.headers)) {
          if (value === undefined) continue;
          const lower = key.toLowerCase();
          if (
            lower === 'transfer-encoding' ||
            lower === 'access-control-allow-origin' ||
            lower === 'access-control-allow-credentials'
          ) {
            continue;
          }
          if (lower === 'set-cookie') {
            const cookies = Array.isArray(value) ? value : [value];
            res.setHeader('set-cookie', cookies.map(rewriteSetCookie));
          } else {
            res.setHeader(key, value);
          }
        }
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        proxyRes.pipe(res);
      },
    );

    proxyReq.on('timeout', () => {
      proxyReq.destroy(new Error(`Upstream timeout after 15s: ${upstreamUrl.origin}`));
    });

    proxyReq.on('error', (err) => {
      if (!res.headersSent) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            error: 'Proxy request failed',
            service,
            target: upstreamUrl.origin,
            detail: err.message,
          }),
        );
      } else {
        res.end();
      }
    });

    if (body && body.length > 0) {
      proxyReq.write(body);
    }
    proxyReq.end();
  };

  return {
    name: 'jellycontrol-dynamic-proxy',
    configureServer(server) {
      server.middlewares.use(handleProxy);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handleProxy);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), jellyControlProxyPlugin()],
  server: {
    host: true,
    port: 5173,
    watch: {
      ignored: ['**/release/**', '**/android/**', '**/dist/**'],
    },
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
});
