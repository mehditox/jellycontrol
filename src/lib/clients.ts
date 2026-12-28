import type {
  ArrCommandResult,
  ArrRootFolder,
  ArrSystemStatus,
  GdriveStatus,
  JellyfinItem,
  JellyfinItemCounts,
  JellyfinPublicSystemInfo,
  JellyfinSession,
  QbtTorrent,
  QbtTransferInfo,
  RadarrMovie,
  RadarrQueueResponse,
  RequestWithAutoSearchResult,
  SeerrMediaResult,
  SeerrPagedRequestsResponse,
  SeerrPagedResponse,
  SeerrRequest,
  SeerrRequestPayload,
  SeerrStatus,
  ServerConnectionConfig,
  ServiceHealth,
  ServiceName,
  SonarrQueueResponse,
  SonarrSeries,
} from '../types/api';
import { getServiceBaseUrl, SERVICE_LABELS } from './storage';
import { HttpError, resolveServiceTarget, serviceRequest } from './transport';

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

function arrHeaders(apiKey: string): Record<string, string> {
  return apiKey ? { 'X-Api-Key': apiKey } : {};
}

function jellyfinHeaders(token: string): Record<string, string> {
  if (!token) return {};
  return {
    'X-Emby-Token': token,
    Authorization: `MediaBrowser Token="${token}", Client="JellyControl", Device="App", DeviceId="jellycontrol-client", Version="1.0.0"`,
  };
}

function toQueryString(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    sp.set(key, String(value));
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

function normalizeHashes(hashes: string | string[]): string {
  return Array.isArray(hashes) ? hashes.join('|') : hashes;
}

// ---------------------------------------------------------------------------
// Formatting Helpers (exported for UI convenience)
// ---------------------------------------------------------------------------

export function getTmdbPosterUrl(
  posterPath: string | null | undefined,
  size: 'w185' | 'w342' | 'w500' | 'original' = 'w342',
): string | null {
  if (!posterPath) return null;
  if (posterPath.startsWith('http://') || posterPath.startsWith('https://')) return posterPath;
  return `${TMDB_IMAGE_BASE}/${size}${posterPath.startsWith('/') ? posterPath : `/${posterPath}`}`;
}

export function getArrPosterUrl(
  images: Array<{ coverType: string; remoteUrl?: string; url?: string }> | undefined,
): string | null {
  if (!images || images.length === 0) return null;
  const poster = images.find((img) => img.coverType === 'poster') ?? images[0];
  return poster?.remoteUrl ?? poster?.url ?? null;
}

// ---------------------------------------------------------------------------
// Seerr Client
// ---------------------------------------------------------------------------

export function createSeerrClient(config: ServerConnectionConfig) {
  const headers = () => arrHeaders(config.apiKeys.seerrKey);

  return {
    async getStatus(): Promise<SeerrStatus> {
      const res = await serviceRequest<SeerrStatus>(config, 'seerr', '/api/v1/status', {
        headers: headers(),
      });
      return res.data;
    },

    async search(query: string, page = 1): Promise<SeerrPagedResponse<SeerrMediaResult>> {
      const qs = toQueryString({ query: query.trim(), page, language: 'en' });
      const res = await serviceRequest<SeerrPagedResponse<SeerrMediaResult>>(
        config,
        'seerr',
        `/api/v1/search${qs}`,
        { headers: headers() },
      );
      return res.data;
    },

    async trending(page = 1): Promise<SeerrPagedResponse<SeerrMediaResult>> {
      const qs = toQueryString({ page, language: 'en' });
      const res = await serviceRequest<SeerrPagedResponse<SeerrMediaResult>>(
        config,
        'seerr',
        `/api/v1/discover/trending${qs}`,
        { headers: headers() },
      );
      return res.data;
    },

    async discoverMovies(page = 1): Promise<SeerrPagedResponse<SeerrMediaResult>> {
      const qs = toQueryString({ page, language: 'en' });
      const res = await serviceRequest<SeerrPagedResponse<SeerrMediaResult>>(
        config,
        'seerr',
        `/api/v1/discover/movies${qs}`,
        { headers: headers() },
      );
      return res.data;
    },

    async discoverTv(page = 1): Promise<SeerrPagedResponse<SeerrMediaResult>> {
      const qs = toQueryString({ page, language: 'en' });
      const res = await serviceRequest<SeerrPagedResponse<SeerrMediaResult>>(
        config,
        'seerr',
        `/api/v1/discover/tv${qs}`,
        { headers: headers() },
      );
      return res.data;
    },

    async getRequests(
      params: { take?: number; skip?: number; filter?: string; sort?: string } = {},
    ): Promise<SeerrPagedRequestsResponse> {
      const qs = toQueryString({
        take: params.take ?? 40,
        skip: params.skip ?? 0,
        filter: params.filter ?? 'all',
        sort: params.sort ?? 'added',
      });
      const res = await serviceRequest<SeerrPagedRequestsResponse>(
        config,
        'seerr',
        `/api/v1/request${qs}`,
        { headers: headers() },
      );
      return res.data;
    },

    async requestMedia(payload: SeerrRequestPayload): Promise<SeerrRequest> {
      const body: Record<string, unknown> = {
        mediaType: payload.mediaType,
        mediaId: payload.mediaId,
        is4k: payload.is4k ?? false,
      };
      if (payload.mediaType === 'tv') {
        body.seasons = payload.seasons ?? 'all';
      }
      if (payload.serverId !== undefined) body.serverId = payload.serverId;
      if (payload.profileId !== undefined) body.profileId = payload.profileId;
      if (payload.rootFolder !== undefined) body.rootFolder = payload.rootFolder;

      const res = await serviceRequest<SeerrRequest>(config, 'seerr', '/api/v1/request', {
        method: 'POST',
        headers: headers(),
        body,
      });
      return res.data;
    },

    async approveRequest(requestId: number): Promise<SeerrRequest> {
      const res = await serviceRequest<SeerrRequest>(
        config,
        'seerr',
        `/api/v1/request/${requestId}/approve`,
        { method: 'POST', headers: headers() },
      );
      return res.data;
    },

    async deleteRequest(requestId: number): Promise<void> {
      await serviceRequest(config, 'seerr', `/api/v1/request/${requestId}`, {
        method: 'DELETE',
        headers: headers(),
      });
    },

    getPosterUrl: getTmdbPosterUrl,
  };
}

// ---------------------------------------------------------------------------
// Radarr Client
// ---------------------------------------------------------------------------

export function createRadarrClient(config: ServerConnectionConfig) {
  const headers = () => arrHeaders(config.apiKeys.radarrKey);

  return {
    async ping(): Promise<string> {
      const res = await serviceRequest<{ status?: string } | string>(config, 'radarr', '/ping', {
        headers: headers(),
      });
      if (typeof res.data === 'string') return res.data;
      return res.data?.status ?? 'OK';
    },

    async getSystemStatus(): Promise<ArrSystemStatus> {
      const res = await serviceRequest<ArrSystemStatus>(
        config,
        'radarr',
        '/api/v3/system/status',
        { headers: headers() },
      );
      return res.data;
    },

    async getMovies(): Promise<RadarrMovie[]> {
      const res = await serviceRequest<RadarrMovie[]>(config, 'radarr', '/api/v3/movie', {
        headers: headers(),
      });
      return Array.isArray(res.data) ? res.data : [];
    },

    async getMovieByTmdbId(tmdbId: number): Promise<RadarrMovie | null> {
      const res = await serviceRequest<RadarrMovie[]>(
        config,
        'radarr',
        `/api/v3/movie${toQueryString({ tmdbId })}`,
        { headers: headers() },
      );
      return Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null;
    },

    async getQueue(pageSize = 50): Promise<RadarrQueueResponse> {
      const qs = toQueryString({
        page: 1,
        pageSize,
        includeUnknownMovieItems: true,
        includeMovie: true,
      });
      const res = await serviceRequest<RadarrQueueResponse>(
        config,
        'radarr',
        `/api/v3/queue${qs}`,
        { headers: headers() },
      );
      return res.data;
    },

    async getRootFolders(): Promise<ArrRootFolder[]> {
      const res = await serviceRequest<ArrRootFolder[]>(config, 'radarr', '/api/v3/rootfolder', {
        headers: headers(),
      });
      return Array.isArray(res.data) ? res.data : [];
    },

    async searchMovie(movieIds: number | number[]): Promise<ArrCommandResult> {
      const ids = Array.isArray(movieIds) ? movieIds : [movieIds];
      const res = await serviceRequest<ArrCommandResult>(config, 'radarr', '/api/v3/command', {
        method: 'POST',
        headers: headers(),
        body: { name: 'MoviesSearch', movieIds: ids },
      });
      return res.data;
    },

    async searchMissing(): Promise<ArrCommandResult> {
      const res = await serviceRequest<ArrCommandResult>(config, 'radarr', '/api/v3/command', {
        method: 'POST',
        headers: headers(),
        body: { name: 'MissingMoviesSearch' },
      });
      return res.data;
    },
  };
}

// ---------------------------------------------------------------------------
// Sonarr Client
// ---------------------------------------------------------------------------

export function createSonarrClient(config: ServerConnectionConfig) {
  const headers = () => arrHeaders(config.apiKeys.sonarrKey);

  return {
    async ping(): Promise<string> {
      const res = await serviceRequest<{ status?: string } | string>(config, 'sonarr', '/ping', {
        headers: headers(),
      });
      if (typeof res.data === 'string') return res.data;
      return res.data?.status ?? 'OK';
    },

    async getSystemStatus(): Promise<ArrSystemStatus> {
      const res = await serviceRequest<ArrSystemStatus>(
        config,
        'sonarr',
        '/api/v3/system/status',
        { headers: headers() },
      );
      return res.data;
    },

    async getSeries(): Promise<SonarrSeries[]> {
      const res = await serviceRequest<SonarrSeries[]>(config, 'sonarr', '/api/v3/series', {
        headers: headers(),
      });
      return Array.isArray(res.data) ? res.data : [];
    },

    async getSeriesByTvdbId(tvdbId: number): Promise<SonarrSeries | null> {
      const res = await serviceRequest<SonarrSeries[]>(
        config,
        'sonarr',
        `/api/v3/series${toQueryString({ tvdbId })}`,
        { headers: headers() },
      );
      return Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null;
    },

    async getQueue(pageSize = 50): Promise<SonarrQueueResponse> {
      const qs = toQueryString({
        page: 1,
        pageSize,
        includeUnknownSeriesItems: true,
        includeSeries: true,
      });
      const res = await serviceRequest<SonarrQueueResponse>(
        config,
        'sonarr',
        `/api/v3/queue${qs}`,
        { headers: headers() },
      );
      return res.data;
    },

    async getRootFolders(): Promise<ArrRootFolder[]> {
      const res = await serviceRequest<ArrRootFolder[]>(config, 'sonarr', '/api/v3/rootfolder', {
        headers: headers(),
      });
      return Array.isArray(res.data) ? res.data : [];
    },

    async searchSeries(seriesId: number): Promise<ArrCommandResult> {
      const res = await serviceRequest<ArrCommandResult>(config, 'sonarr', '/api/v3/command', {
        method: 'POST',
        headers: headers(),
        body: { name: 'SeriesSearch', seriesId },
      });
      return res.data;
    },

    async searchMissing(): Promise<ArrCommandResult> {
      const res = await serviceRequest<ArrCommandResult>(config, 'sonarr', '/api/v3/command', {
        method: 'POST',
        headers: headers(),
        body: { name: 'MissingEpisodeSearch' },
      });
      return res.data;
    },
  };
}

// ---------------------------------------------------------------------------
// qBittorrent Client (supports both v5 /stop,/start and v4 /pause,/resume)
// ---------------------------------------------------------------------------

export function createQbtClient(config: ServerConnectionConfig) {
  const postForm = async (
    path: string,
    params: Record<string, string>,
    skipThrowOnError = false,
  ) => {
    const body = new URLSearchParams(params);
    return serviceRequest<string>(config, 'qbt', path, {
      method: 'POST',
      body,
      responseType: 'text',
      skipThrowOnError,
    });
  };

  const withFallback = async (
    v5Path: string,
    v4Path: string,
    params: Record<string, string>,
  ): Promise<void> => {
    const res = await postForm(v5Path, params, true);
    if (res.ok) return;
    if (res.status === 404 || res.status === 405) {
      await postForm(v4Path, params, false);
      return;
    }
    throw new HttpError(res.status, res.statusText, res.url, res.rawText);
  };

  return {
    async login(username?: string, password?: string): Promise<boolean> {
      const u = username ?? config.apiKeys.qbtUsername;
      const p = password ?? config.apiKeys.qbtPassword;
      if (!u && !p) return false;
      const res = await postForm('/api/v2/auth/login', { username: u, password: p });
      return res.ok && res.rawText.trim().toLowerCase().startsWith('ok');
    },

    async getAppVersion(): Promise<string> {
      const res = await serviceRequest<string>(config, 'qbt', '/api/v2/app/version', {
        responseType: 'text',
      });
      return res.rawText.trim();
    },

    async getTransferInfo(): Promise<QbtTransferInfo> {
      const res = await serviceRequest<QbtTransferInfo>(
        config,
        'qbt',
        '/api/v2/transfer/info',
      );
      return res.data;
    },

    async getTorrents(
      params: { filter?: string; category?: string; sort?: string; reverse?: boolean } = {},
    ): Promise<QbtTorrent[]> {
      const qs = toQueryString({
        filter: params.filter,
        category: params.category,
        sort: params.sort ?? 'added_on',
        reverse: params.reverse ?? true,
      });
      const res = await serviceRequest<QbtTorrent[]>(
        config,
        'qbt',
        `/api/v2/torrents/info${qs}`,
      );
      return Array.isArray(res.data) ? res.data : [];
    },

    /** qBittorrent v5 calls pause "stop"; tries /stop first and falls back to /pause on v4. */
    async pauseTorrents(hashes: string | string[]): Promise<void> {
      await withFallback('/api/v2/torrents/stop', '/api/v2/torrents/pause', {
        hashes: normalizeHashes(hashes),
      });
    },

    /** qBittorrent v5 calls resume "start"; tries /start first and falls back to /resume on v4. */
    async resumeTorrents(hashes: string | string[]): Promise<void> {
      await withFallback('/api/v2/torrents/start', '/api/v2/torrents/resume', {
        hashes: normalizeHashes(hashes),
      });
    },

    async topPriority(hashes: string | string[]): Promise<void> {
      await postForm('/api/v2/torrents/topPrio', { hashes: normalizeHashes(hashes) });
    },

    async bottomPriority(hashes: string | string[]): Promise<void> {
      await postForm('/api/v2/torrents/bottomPrio', { hashes: normalizeHashes(hashes) });
    },

    async increasePriority(hashes: string | string[]): Promise<void> {
      await postForm('/api/v2/torrents/increasePrio', { hashes: normalizeHashes(hashes) });
    },

    async decreasePriority(hashes: string | string[]): Promise<void> {
      await postForm('/api/v2/torrents/decreasePrio', { hashes: normalizeHashes(hashes) });
    },

    async deleteTorrents(hashes: string | string[], deleteFiles = false): Promise<void> {
      await postForm('/api/v2/torrents/delete', {
        hashes: normalizeHashes(hashes),
        deleteFiles: deleteFiles ? 'true' : 'false',
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Jellyfin Client
// ---------------------------------------------------------------------------

export function createJellyfinClient(config: ServerConnectionConfig) {
  const headers = () => jellyfinHeaders(config.apiKeys.jellyfinToken);

  return {
    async getPublicSystemInfo(): Promise<JellyfinPublicSystemInfo> {
      const res = await serviceRequest<JellyfinPublicSystemInfo>(
        config,
        'jellyfin',
        '/System/Info/Public',
      );
      return res.data;
    },

    async getItemCounts(): Promise<JellyfinItemCounts> {
      const res = await serviceRequest<JellyfinItemCounts>(config, 'jellyfin', '/Items/Counts', {
        headers: headers(),
      });
      return res.data;
    },

    async getRecentItems(limit = 12): Promise<JellyfinItem[]> {
      const qs = toQueryString({
        Recursive: true,
        IncludeItemTypes: 'Movie,Series,Episode',
        SortBy: 'DateCreated',
        SortOrder: 'Descending',
        Fields: 'Overview,ProductionYear,DateCreated,PrimaryImageAspectRatio',
        Limit: limit,
      });
      const res = await serviceRequest<{ Items?: JellyfinItem[] }>(
        config,
        'jellyfin',
        `/Items${qs}`,
        { headers: headers() },
      );
      return Array.isArray(res.data?.Items) ? res.data.Items : [];
    },

    async getSessions(): Promise<JellyfinSession[]> {
      const res = await serviceRequest<JellyfinSession[]>(config, 'jellyfin', '/Sessions', {
        headers: headers(),
      });
      return Array.isArray(res.data) ? res.data : [];
    },

    getImageUrl(itemId: string, type: 'Primary' | 'Backdrop' | 'Thumb' = 'Primary', maxWidth = 360): string {
      const base = getServiceBaseUrl(config, 'jellyfin').replace(/\/+$/, '');
      const qs = toQueryString({ maxWidth, quality: 85 });
      return `${base}/Items/${itemId}/Images/${type}${qs}`;
    },
  };
}

// ---------------------------------------------------------------------------
// Google Drive / Rclone Telemetry Client (:8097/gdrive-status)
// ---------------------------------------------------------------------------

function pickFirst(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (key in obj && obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return obj[key];
    }
  }
  return undefined;
}

function parsePercent(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const match = value.match(/([\d.]+)/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
}

function normalizeGdriveStatus(raw: unknown): GdriveStatus {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const mountRaw = pickFirst(obj, ['mounted', 'mount_ok', 'mountOk', 'mount_status', 'mountStatus', 'mount', 'status']);
  let mounted = false;
  let mountStatus = 'Unknown';

  if (typeof mountRaw === 'boolean') {
    mounted = mountRaw;
    mountStatus = mountRaw ? 'OK' : 'Down';
  } else if (typeof mountRaw === 'string') {
    const lower = mountRaw.trim().toLowerCase();
    mounted =
      lower === 'ok' ||
      lower === 'mounted' ||
      lower === 'up' ||
      lower === 'healthy' ||
      lower === 'active' ||
      lower === 'true' ||
      lower === 'online';
    mountStatus = mountRaw.trim();
  }

  const usedRaw = pickFirst(obj, ['drive_used', 'driveUsed', 'used', 'quota_used', 'quotaUsed']);
  const freeRaw = pickFirst(obj, ['drive_free', 'driveFree', 'free', 'available', 'quota_free', 'quotaFree']);
  const totalRaw = pickFirst(obj, ['drive_total', 'driveTotal', 'total', 'quota_total', 'quotaTotal']);
  const usedPctRaw = pickFirst(obj, ['drive_used_percent', 'driveUsedPercent', 'used_percent', 'usedPercent']);
  const vfsPctRaw = pickFirst(obj, ['vfs_cache_percent', 'vfsCachePercent', 'cachePct', 'cache_pct', 'cache_percent', 'cachePercent', 'vfs_percent', 'vfsPercent']);
  const vfsUsedRaw = pickFirst(obj, ['vfs_cache_used', 'vfsCacheUsed', 'cache_used', 'cacheUsed']);
  const vfsSizeRaw = pickFirst(obj, ['vfs_cache_size', 'vfsCacheSize', 'cache_size', 'cacheSize']);
  const vfsPathRaw = pickFirst(obj, ['vfs_cache_path', 'vfsCachePath', 'cache_path']);
  const trashRaw = pickFirst(obj, ['drive_trash', 'driveTrash', 'driveTrashed', 'drive_trashed', 'trash', 'trash_size', 'trashSize', 'trashed']);
  const serviceActiveRaw = pickFirst(obj, ['serviceActive', 'service_active']);
  const tokenAgeDaysRaw = pickFirst(obj, ['tokenAgeDays', 'token_age_days']);
  const tokenLabelRaw = pickFirst(obj, ['tokenLabel', 'token_label']);
  const uptimeRaw = pickFirst(obj, ['uptime', 'mount_uptime']);
  const checkedAtRaw = pickFirst(obj, ['checked_at', 'checkedAt', 'timestamp', 'updated_at', 'updatedAt']);

  return {
    mounted,
    mountStatus,
    driveUsed: usedRaw !== undefined ? String(usedRaw) : '—',
    driveFree: freeRaw !== undefined ? String(freeRaw) : '—',
    driveTotal: totalRaw !== undefined ? String(totalRaw) : undefined,
    driveUsedPercent: parsePercent(usedPctRaw),
    vfsCachePercent: parsePercent(vfsPctRaw),
    vfsCacheUsed: vfsUsedRaw !== undefined ? String(vfsUsedRaw) : undefined,
    vfsCacheSize: vfsSizeRaw !== undefined ? String(vfsSizeRaw) : undefined,
    vfsCachePath: vfsPathRaw !== undefined ? String(vfsPathRaw) : undefined,
    driveTrash: trashRaw !== undefined ? String(trashRaw) : '—',
    serviceActive: typeof serviceActiveRaw === 'boolean' ? serviceActiveRaw : undefined,
    tokenAgeDays: typeof tokenAgeDaysRaw === 'number' && Number.isFinite(tokenAgeDaysRaw) ? tokenAgeDaysRaw : undefined,
    tokenLabel: tokenLabelRaw !== undefined ? String(tokenLabelRaw) : undefined,
    uptime: uptimeRaw !== undefined ? String(uptimeRaw) : undefined,
    checkedAt: checkedAtRaw !== undefined ? String(checkedAtRaw) : new Date().toISOString(),
    raw: obj,
  };
}

export function createGdriveClient(config: ServerConnectionConfig) {
  return {
    async getStatus(): Promise<GdriveStatus> {
      const res = await serviceRequest<Record<string, unknown>>(config, 'gdrive', '/gdrive-status');
      return normalizeGdriveStatus(res.data);
    },
  };
}

// ---------------------------------------------------------------------------
// Combined Request + Auto-Search Helper
// ---------------------------------------------------------------------------

export async function requestWithAutoSearch(
  config: ServerConnectionConfig,
  payload: SeerrRequestPayload,
  autoSearch?: boolean,
): Promise<RequestWithAutoSearchResult> {
  const seerr = createSeerrClient(config);
  const request = await seerr.requestMedia(payload);
  const shouldSearch = autoSearch ?? config.autoSearchOnRequest;

  if (!shouldSearch) {
    return {
      request,
      autoSearchTriggered: false,
      autoSearchMessage: 'Requested in Seerr (auto-search disabled).',
    };
  }

  try {
    if (payload.mediaType === 'movie') {
      if (!config.apiKeys.radarrKey) {
        return {
          request,
          autoSearchTriggered: false,
          autoSearchMessage: 'Requested in Seerr. Add Radarr API key in Settings for auto-search.',
        };
      }
      const radarr = createRadarrClient(config);
      const movie = await radarr.getMovieByTmdbId(payload.mediaId);
      if (movie) {
        await radarr.searchMovie(movie.id);
        return {
          request,
          autoSearchTriggered: true,
          autoSearchMessage: `Triggered Radarr search for "${movie.title}".`,
        };
      }
      await radarr.searchMissing();
      return {
        request,
        autoSearchTriggered: true,
        autoSearchMessage: 'Movie pending sync in Radarr; triggered MissingMoviesSearch.',
      };
    }

    if (!config.apiKeys.sonarrKey) {
      return {
        request,
        autoSearchTriggered: false,
        autoSearchMessage: 'Requested in Seerr. Add Sonarr API key in Settings for auto-search.',
      };
    }
    const sonarr = createSonarrClient(config);
    const tvdbId = request.media?.tvdbId;
    if (tvdbId) {
      const series = await sonarr.getSeriesByTvdbId(tvdbId);
      if (series) {
        await sonarr.searchSeries(series.id);
        return {
          request,
          autoSearchTriggered: true,
          autoSearchMessage: `Triggered Sonarr search for "${series.title}".`,
        };
      }
    }
    await sonarr.searchMissing();
    return {
      request,
      autoSearchTriggered: true,
      autoSearchMessage: 'Series pending sync in Sonarr; triggered MissingEpisodeSearch.',
    };
  } catch (err) {
    return {
      request,
      autoSearchTriggered: false,
      autoSearchMessage: `Requested in Seerr, but auto-search failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

// ---------------------------------------------------------------------------
// Connection Health Checks (all 6 services)
// ---------------------------------------------------------------------------

export async function testService(
  config: ServerConnectionConfig,
  service: ServiceName,
): Promise<ServiceHealth> {
  const started = performance.now();
  const targetUrl = resolveServiceTarget(config, service, '').directUrl.replace(/\/$/, '');
  const checkedAt = new Date().toISOString();

  try {
    switch (service) {
      case 'seerr': {
        const res = await serviceRequest<SeerrStatus>(config, 'seerr', '/api/v1/status', {
          timeoutMs: 8000,
        });
        const latencyMs = Math.round(performance.now() - started);
        let authenticated: boolean | undefined;
        if (config.apiKeys.seerrKey) {
          const authRes = await serviceRequest(config, 'seerr', '/api/v1/request?take=1', {
            headers: arrHeaders(config.apiKeys.seerrKey),
            timeoutMs: 8000,
            skipThrowOnError: true,
          });
          authenticated = authRes.ok;
        }
        return {
          service,
          label: SERVICE_LABELS[service],
          ok: res.ok,
          statusCode: res.status,
          latencyMs,
          version: res.data?.version,
          targetUrl,
          authRequired: !config.apiKeys.seerrKey,
          authenticated,
          message: authenticated === false ? 'Reachable, API key rejected' : `Online (v${res.data?.version ?? '?'})`,
          checkedAt,
        };
      }

      case 'radarr': {
        const ping = await serviceRequest(config, 'radarr', '/ping', { timeoutMs: 8000 });
        const latencyMs = Math.round(performance.now() - started);
        let version: string | undefined;
        let authenticated: boolean | undefined;
        if (config.apiKeys.radarrKey) {
          const sys = await serviceRequest<ArrSystemStatus>(
            config,
            'radarr',
            '/api/v3/system/status',
            {
              headers: arrHeaders(config.apiKeys.radarrKey),
              timeoutMs: 8000,
              skipThrowOnError: true,
            },
          );
          authenticated = sys.ok;
          version = sys.data?.version;
        }
        return {
          service,
          label: SERVICE_LABELS[service],
          ok: ping.ok,
          statusCode: ping.status,
          latencyMs,
          version,
          targetUrl,
          authRequired: !config.apiKeys.radarrKey,
          authenticated,
          message:
            authenticated === false
              ? 'Reachable, API key rejected'
              : version
                ? `Online (v${version})`
                : 'Reachable (add API key for data)',
          checkedAt,
        };
      }

      case 'sonarr': {
        const ping = await serviceRequest(config, 'sonarr', '/ping', { timeoutMs: 8000 });
        const latencyMs = Math.round(performance.now() - started);
        let version: string | undefined;
        let authenticated: boolean | undefined;
        if (config.apiKeys.sonarrKey) {
          const sys = await serviceRequest<ArrSystemStatus>(
            config,
            'sonarr',
            '/api/v3/system/status',
            {
              headers: arrHeaders(config.apiKeys.sonarrKey),
              timeoutMs: 8000,
              skipThrowOnError: true,
            },
          );
          authenticated = sys.ok;
          version = sys.data?.version;
        }
        return {
          service,
          label: SERVICE_LABELS[service],
          ok: ping.ok,
          statusCode: ping.status,
          latencyMs,
          version,
          targetUrl,
          authRequired: !config.apiKeys.sonarrKey,
          authenticated,
          message:
            authenticated === false
              ? 'Reachable, API key rejected'
              : version
                ? `Online (v${version})`
                : 'Reachable (add API key for data)',
          checkedAt,
        };
      }

      case 'qbt': {
        const res = await serviceRequest<string>(config, 'qbt', '/api/v2/app/version', {
          responseType: 'text',
          timeoutMs: 8000,
          skipThrowOnError: true,
        });
        const latencyMs = Math.round(performance.now() - started);
        if (res.ok) {
          return {
            service,
            label: SERVICE_LABELS[service],
            ok: true,
            statusCode: res.status,
            latencyMs,
            version: res.rawText.trim(),
            targetUrl,
            authenticated: true,
            message: `Online (${res.rawText.trim()})`,
            checkedAt,
          };
        }
        if (res.status === 403 || res.status === 401) {
          return {
            service,
            label: SERVICE_LABELS[service],
            ok: true,
            statusCode: res.status,
            latencyMs,
            targetUrl,
            authRequired: true,
            authenticated: false,
            message: 'Reachable (sign in required)',
            checkedAt,
          };
        }
        return {
          service,
          label: SERVICE_LABELS[service],
          ok: false,
          statusCode: res.status,
          latencyMs,
          targetUrl,
          message: `HTTP ${res.status}`,
          checkedAt,
        };
      }

      case 'jellyfin': {
        const res = await serviceRequest<JellyfinPublicSystemInfo>(
          config,
          'jellyfin',
          '/System/Info/Public',
          { timeoutMs: 8000 },
        );
        const latencyMs = Math.round(performance.now() - started);
        let authenticated: boolean | undefined;
        if (config.apiKeys.jellyfinToken) {
          const authRes = await serviceRequest(config, 'jellyfin', '/Items/Counts', {
            headers: jellyfinHeaders(config.apiKeys.jellyfinToken),
            timeoutMs: 8000,
            skipThrowOnError: true,
          });
          authenticated = authRes.ok;
        }
        return {
          service,
          label: SERVICE_LABELS[service],
          ok: res.ok,
          statusCode: res.status,
          latencyMs,
          version: res.data?.Version,
          targetUrl,
          authRequired: !config.apiKeys.jellyfinToken,
          authenticated,
          message:
            authenticated === false
              ? 'Reachable, token rejected'
              : `Online (${res.data?.ServerName ?? 'Jellyfin'} v${res.data?.Version ?? '?'})`,
          checkedAt,
        };
      }

      case 'gdrive': {
        const res = await serviceRequest<Record<string, unknown>>(
          config,
          'gdrive',
          '/gdrive-status',
          { timeoutMs: 8000 },
        );
        const latencyMs = Math.round(performance.now() - started);
        const parsed = normalizeGdriveStatus(res.data);
        return {
          service,
          label: SERVICE_LABELS[service],
          ok: res.ok,
          statusCode: res.status,
          latencyMs,
          targetUrl,
          message: `Mount ${parsed.mountStatus} • Free ${parsed.driveFree}`,
          checkedAt,
        };
      }
    }
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    const statusCode = err instanceof HttpError ? err.status : undefined;
    return {
      service,
      label: SERVICE_LABELS[service],
      ok: false,
      statusCode,
      latencyMs,
      targetUrl,
      message: err instanceof Error ? err.message : String(err),
      checkedAt,
    };
  }
}

export async function testAllServices(config: ServerConnectionConfig): Promise<ServiceHealth[]> {
  const services: ServiceName[] = ['seerr', 'radarr', 'sonarr', 'qbt', 'jellyfin', 'gdrive'];
  return Promise.all(services.map((service) => testService(config, service)));
}

// ---------------------------------------------------------------------------
// Unified Client Factory
// ---------------------------------------------------------------------------

export function createJellyControlClients(config: ServerConnectionConfig) {
  return {
    config,
    seerr: createSeerrClient(config),
    radarr: createRadarrClient(config),
    sonarr: createSonarrClient(config),
    qbt: createQbtClient(config),
    jellyfin: createJellyfinClient(config),
    gdrive: createGdriveClient(config),
    requestWithAutoSearch: (payload: SeerrRequestPayload, autoSearch?: boolean) =>
      requestWithAutoSearch(config, payload, autoSearch),
    testService: (service: ServiceName) => testService(config, service),
    testAllServices: () => testAllServices(config),
  };
}

export type JellyControlClients = ReturnType<typeof createJellyControlClients>;
