import type {
  ConnectionMode,
  ServerApiKeys,
  ServerConnectionConfig,
  ServerHosts,
  ServerPorts,
  ServiceName,
} from '../types/api';

export const STORAGE_KEY = 'jellycontrol.config.v1';

const env = (import.meta.env ?? {}) as Record<string, string | undefined>;

export const HOST_PRESETS: Record<Exclude<ConnectionMode, 'custom'>, ServerHosts> = {
  tailscale: {
    mediaHost: env.VITE_JC_TS_MEDIA_HOST?.trim() || '',
    pveHost: env.VITE_JC_TS_PVE_HOST?.trim() || '',
  },
  lan: {
    mediaHost: env.VITE_JC_LAN_MEDIA_HOST?.trim() || '',
    pveHost: env.VITE_JC_LAN_PVE_HOST?.trim() || '',
  },
};

export const DEFAULT_PORTS: ServerPorts = {
  seerr: Number(env.VITE_JC_PORT_SEERR) || 5055,
  radarr: Number(env.VITE_JC_PORT_RADARR) || 7878,
  sonarr: Number(env.VITE_JC_PORT_SONARR) || 8989,
  qbt: Number(env.VITE_JC_PORT_QBT) || 8081,
  jellyfin: Number(env.VITE_JC_PORT_JELLYFIN) || 8096,
  gdriveTelemetry: Number(env.VITE_JC_PORT_GDRIVE) || 8097,
};

export const DEFAULT_API_KEYS: ServerApiKeys = {
  seerrKey: env.VITE_JC_SEERR_KEY?.trim() || '',
  radarrKey: env.VITE_JC_RADARR_KEY?.trim() || '',
  sonarrKey: env.VITE_JC_SONARR_KEY?.trim() || '',
  jellyfinToken: env.VITE_JC_JELLYFIN_TOKEN?.trim() || '',
  qbtUsername: env.VITE_JC_QBT_USERNAME?.trim() || '',
  qbtPassword: env.VITE_JC_QBT_PASSWORD || '',
};

export const SERVICE_LABELS: Record<ServiceName, string> = {
  seerr: 'Seerr',
  radarr: 'Radarr',
  sonarr: 'Sonarr',
  qbt: 'qBittorrent',
  jellyfin: 'Jellyfin',
  gdrive: 'GDrive Telemetry',
};

const hasEnvDefaults = Boolean(
  HOST_PRESETS.tailscale.mediaHost || HOST_PRESETS.lan.mediaHost || env.VITE_JC_MEDIA_HOST,
);

const initialMode: ConnectionMode =
  env.VITE_JC_DEFAULT_MODE === 'tailscale' ||
  env.VITE_JC_DEFAULT_MODE === 'lan' ||
  env.VITE_JC_DEFAULT_MODE === 'custom'
    ? env.VITE_JC_DEFAULT_MODE
    : HOST_PRESETS.tailscale.mediaHost
      ? 'tailscale'
      : HOST_PRESETS.lan.mediaHost
        ? 'lan'
        : 'custom';

export const DEFAULT_CONFIG: ServerConnectionConfig = {
  mode: initialMode,
  protocol: env.VITE_JC_PROTOCOL === 'https' ? 'https' : 'http',
  hosts: {
    mediaHost:
      env.VITE_JC_MEDIA_HOST?.trim() ||
      (initialMode !== 'custom' ? HOST_PRESETS[initialMode].mediaHost : '') ||
      'localhost',
    pveHost:
      env.VITE_JC_PVE_HOST?.trim() ||
      (initialMode !== 'custom' ? HOST_PRESETS[initialMode].pveHost : '') ||
      'localhost',
  },
  presets: {
    tailscale: { ...HOST_PRESETS.tailscale },
    lan: { ...HOST_PRESETS.lan },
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
  const rawPresets =
    parsed.presets && typeof parsed.presets === 'object'
      ? (parsed.presets as Record<string, unknown>)
      : {};
  const rawTs =
    rawPresets.tailscale && typeof rawPresets.tailscale === 'object'
      ? (rawPresets.tailscale as Record<string, unknown>)
      : {};
  const rawLan =
    rawPresets.lan && typeof rawPresets.lan === 'object'
      ? (rawPresets.lan as Record<string, unknown>)
      : {};
  const rawPorts =
    parsed.ports && typeof parsed.ports === 'object'
      ? (parsed.ports as Record<string, unknown>)
      : {};
  const rawKeys =
    parsed.apiKeys && typeof parsed.apiKeys === 'object'
      ? (parsed.apiKeys as Record<string, unknown>)
      : {};

  const presets: Record<Exclude<ConnectionMode, 'custom'>, ServerHosts> = {
    tailscale: {
      mediaHost: sanitizeHost(rawTs.mediaHost, HOST_PRESETS.tailscale.mediaHost),
      pveHost: sanitizeHost(rawTs.pveHost, HOST_PRESETS.tailscale.pveHost),
    },
    lan: {
      mediaHost: sanitizeHost(rawLan.mediaHost, HOST_PRESETS.lan.mediaHost),
      pveHost: sanitizeHost(rawLan.pveHost, HOST_PRESETS.lan.pveHost),
    },
  };

  return {
    mode,
    protocol: parsed.protocol === 'https' ? 'https' : DEFAULT_CONFIG.protocol,
    hosts: {
      mediaHost: sanitizeHost(rawHosts.mediaHost, DEFAULT_CONFIG.hosts.mediaHost),
      pveHost: sanitizeHost(rawHosts.pveHost, DEFAULT_CONFIG.hosts.pveHost),
    },
    presets,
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
      seerrKey: sanitizeString(rawKeys.seerrKey) || DEFAULT_API_KEYS.seerrKey,
      radarrKey: sanitizeString(rawKeys.radarrKey) || DEFAULT_API_KEYS.radarrKey,
      sonarrKey: sanitizeString(rawKeys.sonarrKey) || DEFAULT_API_KEYS.sonarrKey,
      jellyfinToken: sanitizeString(rawKeys.jellyfinToken) || DEFAULT_API_KEYS.jellyfinToken,
      qbtUsername: sanitizeString(rawKeys.qbtUsername) || DEFAULT_API_KEYS.qbtUsername,
      qbtPassword:
        typeof rawKeys.qbtPassword === 'string' && rawKeys.qbtPassword.length > 0
          ? rawKeys.qbtPassword
          : DEFAULT_API_KEYS.qbtPassword,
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
    const parsed = JSON.parse(raw) as Record<string, unknown>;

    // If a local build has .env.local defaults and stored config is still an untouched dummy placeholder, upgrade it cleanly
    if (hasEnvDefaults && parsed && typeof parsed === 'object') {
      const mh = String((parsed.hosts as Record<string, unknown> | undefined)?.mediaHost ?? '');
      const keys = (parsed.apiKeys as Record<string, unknown> | undefined) ?? {};
      const noKeys = !keys.seerrKey && !keys.radarrKey && !keys.sonarrKey && !keys.jellyfinToken;
      if (noKeys && (mh === 'localhost' || mh === '100.64.0.10' || mh === '192.168.1.100')) {
        return saveConfig(DEFAULT_CONFIG);
      }
    }
    return normalizeConfig(parsed);
  } catch {
    return normalizeConfig(DEFAULT_CONFIG);
  }
}

export function saveConfig(config: ServerConnectionConfig): ServerConnectionConfig {
  const normalized = normalizeConfig(config);
  if (normalized.mode !== 'custom' && normalized.presets) {
    normalized.presets[normalized.mode] = { ...normalized.hosts };
  }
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
  const saved = config.presets?.[mode] ?? HOST_PRESETS[mode];
  // Never overwrite the user's current hosts with an empty/blank preset
  if (!saved.mediaHost) {
    return { ...config, mode };
  }
  return {
    ...config,
    mode,
    hosts: {
      mediaHost: saved.mediaHost,
      pveHost: saved.pveHost || saved.mediaHost,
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
