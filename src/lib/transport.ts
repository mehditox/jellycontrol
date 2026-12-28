import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type {
  HttpRequestOptions,
  HttpResponse,
  RuntimePlatform,
  ServerConnectionConfig,
  ServiceName,
} from '../types/api';
import { getServiceBaseUrl } from './storage';

export class HttpError extends Error {
  status: number;
  statusText: string;
  url: string;
  body: string;

  constructor(status: number, statusText: string, url: string, body: string, message?: string) {
    super(message || `HTTP ${status} ${statusText || ''}`.trim());
    this.name = 'HttpError';
    this.status = status;
    this.statusText = statusText;
    this.url = url;
    this.body = body;
  }
}

/** In-memory cookie jar used when Electron Node fetch or CapacitorHttp runs against qBittorrent */
const cookieJar = new Map<string, string>();

export function detectRuntime(): RuntimePlatform {
  if (typeof window !== 'undefined' && typeof window.jellyControl?.httpRequest === 'function') {
    return 'electron';
  }
  try {
    if (Capacitor.isNativePlatform()) {
      return 'capacitor';
    }
  } catch {
    // Ignore when Capacitor runtime isn't initialized.
  }
  if (import.meta.env.DEV) {
    return 'browser-dev';
  }
  return 'browser';
}

export function shouldUseDevProxy(config: ServerConnectionConfig): boolean {
  return detectRuntime() === 'browser-dev' && config.useDevProxy !== false;
}

export function resolveServiceTarget(
  config: ServerConnectionConfig,
  service: ServiceName,
  path: string,
): {
  url: string;
  directUrl: string;
  baseUrl: string;
  headers: Record<string, string>;
} {
  const baseUrl = getServiceBaseUrl(config, service).replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const directUrl = `${baseUrl}${normalizedPath}`;

  if (shouldUseDevProxy(config)) {
    return {
      url: `/proxy/${service}${normalizedPath}`,
      directUrl,
      baseUrl,
      headers: {
        'X-JC-Target': baseUrl,
      },
    };
  }

  return {
    url: directUrl,
    directUrl,
    baseUrl,
    headers: {},
  };
}

function normalizeHeaders(headers?: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {};
  if (!headers) return result;
  for (const [k, v] of Object.entries(headers)) {
    if (v === undefined || v === null) continue;
    result[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
  }
  return result;
}

function headersToObject(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => {
    result[key.toLowerCase()] = value;
  });
  return result;
}

function storeCookieFromResponse(scope: string | undefined, headers: Record<string, string>): void {
  if (!scope) return;
  const setCookie = headers['set-cookie'];
  if (!setCookie) return;
  // Extract SID=... pair if present (qBittorrent session cookie) or first cookie pair.
  const sidMatch = setCookie.match(/\bSID=([^;\s,]+)/i);
  if (sidMatch) {
    cookieJar.set(scope, `SID=${sidMatch[1]}`);
    return;
  }
  const firstPair = setCookie.split(';')[0]?.trim();
  if (firstPair && firstPair.includes('=')) {
    cookieJar.set(scope, firstPair);
  }
}

export function clearCookieScope(scope: string): void {
  cookieJar.delete(scope);
}

function serializeBody(
  body: unknown,
  headers: Record<string, string>,
): { serialized?: string; headers: Record<string, string> } {
  const nextHeaders = { ...headers };
  if (body === undefined || body === null) {
    return { serialized: undefined, headers: nextHeaders };
  }
  if (typeof body === 'string') {
    return { serialized: body, headers: nextHeaders };
  }
  if (body instanceof URLSearchParams) {
    if (!Object.keys(nextHeaders).some((k) => k.toLowerCase() === 'content-type')) {
      nextHeaders['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
    }
    return { serialized: body.toString(), headers: nextHeaders };
  }
  if (!Object.keys(nextHeaders).some((k) => k.toLowerCase() === 'content-type')) {
    nextHeaders['Content-Type'] = 'application/json';
  }
  return { serialized: JSON.stringify(body), headers: nextHeaders };
}

function parseResponseData<T>(
  rawText: string,
  headers: Record<string, string>,
  responseType: 'json' | 'text',
): T {
  if (responseType === 'text') {
    return rawText as unknown as T;
  }
  const trimmed = rawText.trim();
  if (!trimmed) {
    return undefined as unknown as T;
  }
  const contentType = headers['content-type'] ?? '';
  if (
    contentType.includes('application/json') ||
    contentType.includes('+json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[')
  ) {
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      return rawText as unknown as T;
    }
  }
  return rawText as unknown as T;
}

export async function httpRequest<T = unknown>(
  options: HttpRequestOptions,
): Promise<HttpResponse<T>> {
  const runtime = detectRuntime();
  const method = (options.method ?? 'GET').toUpperCase() as NonNullable<HttpRequestOptions['method']>;
  const timeoutMs = options.timeoutMs ?? 15000;
  const responseType = options.responseType ?? 'json';

  const baseHeaders: Record<string, string> = {
    Accept: responseType === 'json' ? 'application/json, text/plain, */*' : '*/*',
    ...options.headers,
  };

  if (options.cookieScope && runtime !== 'browser-dev' && runtime !== 'browser') {
    const savedCookie = cookieJar.get(options.cookieScope);
    if (savedCookie && !Object.keys(baseHeaders).some((k) => k.toLowerCase() === 'cookie')) {
      baseHeaders.Cookie = savedCookie;
    }
  }

  const { serialized, headers } = serializeBody(options.body, baseHeaders);

  let status = 0;
  let statusText = '';
  let ok = false;
  let resHeaders: Record<string, string> = {};
  let rawText = '';

  if (runtime === 'electron' && window.jellyControl) {
    const res = await window.jellyControl.httpRequest({
      url: options.url,
      method,
      headers,
      body: method === 'GET' || method === 'HEAD' ? undefined : serialized,
      timeoutMs,
    });
    status = res.status;
    statusText = res.statusText ?? '';
    ok = typeof res.ok === 'boolean' ? res.ok : status >= 200 && status < 300;
    resHeaders = normalizeHeaders(res.headers);
    rawText = typeof res.body === 'string' ? res.body : JSON.stringify(res.body ?? '');
    storeCookieFromResponse(options.cookieScope, resHeaders);
  } else if (runtime === 'capacitor') {
    const res = await CapacitorHttp.request({
      url: options.url,
      method,
      headers,
      data: method === 'GET' || method === 'HEAD' ? undefined : serialized,
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
      responseType: 'text',
    });
    status = res.status;
    statusText = '';
    ok = status >= 200 && status < 300;
    resHeaders = normalizeHeaders(res.headers as Record<string, unknown>);
    rawText =
      typeof res.data === 'string'
        ? res.data
        : res.data !== undefined && res.data !== null
          ? JSON.stringify(res.data)
          : '';
    storeCookieFromResponse(options.cookieScope, resHeaders);
  } else {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(options.url, {
        method,
        headers,
        body: method === 'GET' || method === 'HEAD' ? undefined : serialized,
        credentials: options.credentials ?? 'omit',
        signal: controller.signal,
      });
      status = res.status;
      statusText = res.statusText;
      ok = res.ok;
      resHeaders = headersToObject(res.headers);
      rawText = await res.text();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new HttpError(0, 'Timeout', options.url, '', `Request timed out after ${timeoutMs}ms`);
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
    }
  }

  const data = parseResponseData<T>(rawText, resHeaders, responseType);

  if (!ok && !options.skipThrowOnError) {
    const snippet = rawText.trim().slice(0, 220);
    throw new HttpError(
      status,
      statusText,
      options.url,
      rawText,
      snippet ? `HTTP ${status}: ${snippet}` : `HTTP ${status} ${statusText}`.trim(),
    );
  }

  return {
    status,
    statusText,
    ok,
    headers: resHeaders,
    data,
    rawText,
    url: options.url,
    via: runtime,
  };
}

export async function serviceRequest<T = unknown>(
  config: ServerConnectionConfig,
  service: ServiceName,
  path: string,
  options: Omit<HttpRequestOptions, 'url'> = {},
): Promise<HttpResponse<T>> {
  const target = resolveServiceTarget(config, service, path);
  return httpRequest<T>({
    ...options,
    url: target.url,
    headers: {
      ...target.headers,
      ...options.headers,
    },
    cookieScope: options.cookieScope ?? (service === 'qbt' ? target.baseUrl : undefined),
    credentials: options.credentials ?? (service === 'qbt' ? 'include' : 'omit'),
  });
}
