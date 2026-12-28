'use strict';

const { app, BrowserWindow, ipcMain, Menu, nativeTheme, screen, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const APP_TITLE = 'JellyControl — Homelab Media Control';
const BG_COLOR = '#090d16';
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 820;
const MIN_WIDTH = 420;
const MIN_HEIGHT = 640;

const BLOCKED_REQUEST_HEADERS = new Set([
  'host',
  'content-length',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'proxy-connection',
  'proxy-authorization',
  'te',
  'trailer',
  'x-jc-target',
]);

let mainWindow = null;

// Enforce dark native titlebar & controls on Windows 10/11
nativeTheme.themeSource = 'dark';
app.setName('JellyControl');
if (process.platform === 'win32') {
  app.setAppUserModelId('com.jellycontrol.app');
}

// Single-instance lock so relaunching focuses the existing window
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
});

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function clampToVisibleDisplay(state) {
  const safe = {
    width: Math.max(MIN_WIDTH, Number(state.width) || DEFAULT_WIDTH),
    height: Math.max(MIN_HEIGHT, Number(state.height) || DEFAULT_HEIGHT),
    x: typeof state.x === 'number' && Number.isFinite(state.x) ? state.x : undefined,
    y: typeof state.y === 'number' && Number.isFinite(state.y) ? state.y : undefined,
    isMaximized: Boolean(state.isMaximized),
  };

  if (safe.x === undefined || safe.y === undefined) {
    return safe;
  }

  const displays = screen.getAllDisplays();
  const visible = displays.some((d) => {
    const wa = d.workArea;
    return (
      safe.x + safe.width > wa.x + 80 &&
      safe.x < wa.x + wa.width - 80 &&
      safe.y + safe.height > wa.y + 80 &&
      safe.y < wa.y + wa.height - 80
    );
  });

  if (!visible) {
    safe.x = undefined;
    safe.y = undefined;
  }
  return safe;
}

function loadWindowState() {
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf-8');
    return clampToVisibleDisplay(JSON.parse(raw));
  } catch {
    return {
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
      x: undefined,
      y: undefined,
      isMaximized: false,
    };
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    const payload = {
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      isMaximized,
    };
    fs.mkdirSync(path.dirname(getWindowStatePath()), { recursive: true });
    fs.writeFileSync(getWindowStatePath(), JSON.stringify(payload, null, 2), 'utf-8');
  } catch {
    // Ignore persistence write errors
  }
}

function resolveIconPath() {
  const candidates = [
    path.join(__dirname, 'icon.png'),
    path.join(__dirname, 'icon.ico'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function sanitizeRequestHeaders(rawHeaders, parsedUrl) {
  const clean = {};
  if (rawHeaders && typeof rawHeaders === 'object') {
    for (const [key, value] of Object.entries(rawHeaders)) {
      if (value === undefined || value === null) continue;
      const lower = String(key).toLowerCase();
      if (BLOCKED_REQUEST_HEADERS.has(lower)) continue;
      clean[lower] = String(value);
    }
  }

  // qBittorrent CSRF protection requires matching Origin/Referer on mutating /api/v2/ calls
  if (parsedUrl.pathname.startsWith('/api/v2/')) {
    if (!clean.origin) clean.origin = parsedUrl.origin;
    if (!clean.referer) clean.referer = `${parsedUrl.origin}/`;
  }

  return clean;
}

function collectResponseHeaders(headers) {
  const result = {};
  headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower !== 'set-cookie') {
      result[lower] = value;
    }
  });

  if (typeof headers.getSetCookie === 'function') {
    const cookies = headers.getSetCookie();
    if (cookies.length > 0) {
      result['set-cookie'] = cookies.join(', ');
    }
  } else {
    const sc = headers.get('set-cookie');
    if (sc) {
      result['set-cookie'] = sc;
    }
  }

  return result;
}

function registerIpcHandlers() {
  ipcMain.handle('http-request', async (_event, payload) => {
    if (!payload || typeof payload.url !== 'string') {
      throw new Error('Invalid http-request payload: missing URL');
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(payload.url);
    } catch {
      throw new Error(`Invalid URL: ${payload.url}`);
    }

    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new Error(`Unsupported protocol: ${parsedUrl.protocol}`);
    }

    const method = String(payload.method || 'GET').toUpperCase();
    const timeoutMs = Math.min(Math.max(Number(payload.timeoutMs) || 15000, 1000), 120000);
    const headers = sanitizeRequestHeaders(payload.headers, parsedUrl);
    const body =
      method === 'GET' || method === 'HEAD' || payload.body === undefined || payload.body === null
        ? undefined
        : String(payload.body);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(parsedUrl.toString(), {
        method,
        headers,
        body,
        redirect: 'follow',
        signal: controller.signal,
      });

      const responseBody = await response.text();
      return {
        status: response.status,
        statusText: response.statusText || '',
        ok: response.ok,
        headers: collectResponseHeaders(response.headers),
        body: responseBody,
      };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error(`Request timed out after ${timeoutMs}ms (${parsedUrl.origin})`);
      }
      const message = err instanceof Error ? err.message : String(err);
      const cause = err && err.cause && err.cause.message ? ` — ${err.cause.message}` : '';
      throw new Error(`Network error reaching ${parsedUrl.origin}: ${message}${cause}`);
    } finally {
      clearTimeout(timer);
    }
  });
}

function getDevServerUrl() {
  if (process.env.VITE_DEV_SERVER_URL) {
    return process.env.VITE_DEV_SERVER_URL;
  }
  if (process.argv.includes('--dev')) {
    return 'http://127.0.0.1:5173';
  }
  return null;
}

function createMainWindow() {
  const state = loadWindowState();
  const icon = resolveIconPath();
  const devServerUrl = getDevServerUrl();
  const allowedOrigin = devServerUrl ? new URL(devServerUrl).origin : null;

  const win = new BrowserWindow({
    title: APP_TITLE,
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    backgroundColor: BG_COLOR,
    darkTheme: true,
    autoHideMenuBar: true,
    show: false,
    icon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  Menu.setApplicationMenu(null);

  let saveTimer = null;
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveWindowState(win), 250);
  };

  win.on('resize', scheduleSave);
  win.on('move', scheduleSave);
  win.on('close', () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveWindowState(win);
  });

  win.once('ready-to-show', () => {
    if (state.isMaximized) {
      win.maximize();
    }
    win.show();
    if (devServerUrl) {
      win.webContents.openDevTools({ mode: 'detach' });
    }
  });

  // Open external links in the default system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        shell.openExternal(url);
      }
    } catch {
      // Ignore malformed URLs
    }
    return { action: 'deny' };
  });

  // Prevent unintended navigation away from the app shell
  win.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      const isFile = parsed.protocol === 'file:';
      const isAllowedDev = allowedOrigin && parsed.origin === allowedOrigin;
      if (!isFile && !isAllowedDev) {
        event.preventDefault();
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          shell.openExternal(targetUrl);
        }
      }
    } catch {
      event.preventDefault();
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  if (devServerUrl) {
    win.loadURL(devServerUrl);
  } else {
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
    win.loadFile(indexPath);
  }

  mainWindow = win;
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
