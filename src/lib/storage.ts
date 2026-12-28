import type {
  ConnectionMode,
  ServerApiKeys,
  ServerConnectionConfig,
  ServerHosts,
  ServerPorts,
  ServiceName,
} from '../types/api';

export const STORAGE_KEY = 'jellycontrol.config.v1';

export const HOST_PRESETS: Record<Exclude<ConnectionMode, 'custom'>, ServerHosts> = {
  tailscale: {
    mediaHost: '100.64.0.10',
    pveHost: '100.64.0.11',
  },
  lan: {
    mediaHost: '192.168.1.100',
    pveHost: '192.168.1.100',
  },
};

export const DEFAULT_PORTS: ServerPorts = {
  seerr: 5055,
  radarr: 7878,
  sonarr: 8989,
  qbt: 8081,
  jellyfin: 8096,
  gdriveTelemetry: 8097,
};

export const DEFAULT_API_KEYS: ServerApiKeys = {
  seerrKey: '',
  radarrKey: '',
  sonarrKey: '',
  jellyfinToken: '',
  qbtUsername: '',
  qbtPassword: '',
};

export const SERVICE_LABELS: Record<ServiceName, string> = {
  seerr: 'Seerr',
  radarr: 'Radarr',
  sonarr: 'Sonarr',
  qbt: 'qBittorrent',
  jellyfin: 'Jellyfin',
  gdrive: 'GDrive Telemetry',
};

export const DEFAULT_CONFIG: ServerConnectionConfig = {
  mode: 'custom',
  protocol: 'http',
  hosts: {
    mediaHost: 'localhost',
    pveHost: 'localhost',
  },
  ports: { ...DEFAULT_PORTS },
  apiKeys: { ...DEFAULT_API_KEYS },
  autoSearchOnRequest: true,
  useDevProxy: true,
};

function sanitizeHost(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizePort(value: unknown, fallback: number): number {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 65535) return fallback;
  return num;
}

function sanitizeString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeConfig(raw: unknown): ServerConnectionConfig {
  const parsed = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawMode = parsed.mode;
  const mode: ConnectionMode =
    rawMode === 'tailscale' || rawMode === 'lan' || rawMode === 'custom'
      ? rawMode
      : DEFAULT_CONFIG.mode;

  const rawHosts =
    parsed.hosts && typeof parsed.hosts === 'object'
      ? (parsed.hosts as Record<string, unknown>)
      : {};
  const rawPorts =
    parsed.ports && typeof parsed.ports === 'object'
      ? (parsed.ports as Record<string, unknown>)
      : {};
  const rawKeys =
    parsed.apiKeys && typeof parsed.apiKeys === 'object'
      ? (parsed.apiKeys as Record<string, unknown>)
      : {};

  return {
    mode,
    protocol: parsed.protocol === 'https' ? 'https' : 'http',
    hosts: {
      mediaHost: sanitizeHost(rawHosts.mediaHost, DEFAULT_CONFIG.hosts.mediaHost),
      pveHost: sanitizeHost(rawHosts.pveHost, DEFAULT_CONFIG.hosts.pveHost),
    },
    ports: {
      seerr: sanitizePort(rawPorts.seerr, DEFAULT_PORTS.seerr),
      radarr: sanitizePort(rawPorts.radarr, DEFAULT_PORTS.radarr),
      sonarr: sanitizePort(rawPorts.sonarr, DEFAULT_PORTS.sonarr),
      qbt: sanitizePort(rawPorts.qbt, DEFAULT_PORTS.qbt),
      jellyfin: sanitizePort(rawPorts.jellyfin, DEFAULT_PORTS.jellyfin),
      gdriveTelemetry: sanitizePort(
        rawPorts.gdriveTelemetry,
        DEFAULT_PORTS.gdriveTelemetry,
      ),
    },
    apiKeys: {
      seerrKey: sanitizeString(rawKeys.seerrKey),
      radarrKey: sanitizeString(rawKeys.radarrKey),
      sonarrKey: sanitizeString(rawKeys.sonarrKey),
      jellyfinToken: sanitizeString(rawKeys.jellyfinToken),
      qbtUsername: sanitizeString(rawKeys.qbtUsername),
      qbtPassword: typeof rawKeys.qbtPassword === 'string' ? rawKeys.qbtPassword : '',
    },
    autoSearchOnRequest:
      typeof parsed.autoSearchOnRequest === 'boolean'
        ? parsed.autoSearchOnRequest
        : DEFAULT_CONFIG.autoSearchOnRequest,
    useDevProxy:
      typeof parsed.useDevProxy === 'boolean'
        ? parsed.useDevProxy
        : DEFAULT_CONFIG.useDevProxy,
  };
}

export function loadConfig(): ServerConnectionConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return normalizeConfig(DEFAULT_CONFIG);
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return normalizeConfig(DEFAULT_CONFIG);
    return normalizeConfig(JSON.parse(raw));
  } catch {
    return normalizeConfig(DEFAULT_CONFIG);
  }
}

export function saveConfig(config: ServerConnectionConfig): ServerConnectionConfig {
  const normalized = normalizeConfig(config);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage quota/privacy mode errors in non-persistent browsers.
  }
  return normalized;
}

export function resetConfig(): ServerConnectionConfig {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors.
  }
  return normalizeConfig(DEFAULT_CONFIG);
}

export function applyModePreset(
  config: ServerConnectionConfig,
  mode: ConnectionMode,
): ServerConnectionConfig {
  if (mode === 'custom') {
    return { ...config, mode };
  }
  return {
    ...config,
    mode,
    hosts: {
      ...HOST_PRESETS[mode],
    },
  };
}

export function getServiceBaseUrl(
  config: ServerConnectionConfig,
  service: ServiceName,
): string {
  const scheme = config.protocol === 'https' ? 'https' : 'http';
  switch (service) {
    case 'seerr':
      return `${scheme}://${config.hosts.mediaHost}:${config.ports.seerr}`;
    case 'radarr':
      return `${scheme}://${config.hosts.mediaHost}:${config.ports.radarr}`;
    case 'sonarr':
      return `${scheme}://${config.hosts.mediaHost}:${config.ports.sonarr}`;
    case 'qbt':
      return `${scheme}://${config.hosts.mediaHost}:${config.ports.qbt}`;
    case 'jellyfin':
      return `${scheme}://${config.hosts.mediaHost}:${config.ports.jellyfin}`;
    case 'gdrive':
      return `${scheme}://${config.hosts.pveHost}:${config.ports.gdriveTelemetry}`;
  }
}
