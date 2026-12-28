export type ConnectionMode = 'tailscale' | 'lan' | 'custom';

export type ServiceName =
  | 'seerr'
  | 'radarr'
  | 'sonarr'
  | 'qbt'
  | 'jellyfin'
  | 'gdrive';

export type RuntimePlatform = 'electron' | 'capacitor' | 'browser-dev' | 'browser';

export interface ServerHosts {
  /** Media stack VM/host running Seerr, Radarr, Sonarr, qBittorrent, Jellyfin */
  mediaHost: string;
  /** Proxmox / telemetry host running :8097/gdrive-status */
  pveHost: string;
}

export interface ServerPorts {
  seerr: number;
  radarr: number;
  sonarr: number;
  qbt: number;
  jellyfin: number;
  gdriveTelemetry: number;
}

export interface ServerApiKeys {
  seerrKey: string;
  radarrKey: string;
  sonarrKey: string;
  jellyfinToken: string;
  qbtUsername: string;
  qbtPassword: string;
}

export interface ServerConnectionConfig {
  mode: ConnectionMode;
  protocol: 'http' | 'https';
  hosts: ServerHosts;
  /** Per-mode saved hosts so switching Tailscale <-> LAN preserves each environment's IPs */
  presets?: Record<Exclude<ConnectionMode, 'custom'>, ServerHosts>;
  ports: ServerPorts;
  apiKeys: ServerApiKeys;
  /** Automatically trigger Radarr/Sonarr search right after requesting via Seerr */
  autoSearchOnRequest: boolean;
  /** Route requests through Vite /proxy/* middleware when running in browser dev mode */
  useDevProxy: boolean;
}

export interface ElectronHttpRequest {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

export interface ElectronHttpResponse {
  status: number;
  statusText: string;
  ok: boolean;
  headers: Record<string, string>;
  body: string;
}

export interface JellyControlBridge {
  httpRequest: (request: ElectronHttpRequest) => Promise<ElectronHttpResponse>;
  platform?: string;
  version?: string;
}

declare global {
  interface Window {
    jellyControl?: JellyControlBridge;
  }
}

export interface HttpRequestOptions {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  responseType?: 'json' | 'text';
  credentials?: RequestCredentials;
  skipThrowOnError?: boolean;
  /** Origin key for optional in-memory cookie jar (used by qBittorrent on Electron/Capacitor) */
  cookieScope?: string;
}

export interface HttpResponse<T = unknown> {
  status: number;
  statusText: string;
  ok: boolean;
  headers: Record<string, string>;
  data: T;
  rawText: string;
  url: string;
  via: RuntimePlatform;
}

export interface ServiceHealth {
  service: ServiceName;
  label: string;
  ok: boolean;
  statusCode?: number;
  latencyMs: number;
  version?: string;
  targetUrl: string;
  authRequired?: boolean;
  authenticated?: boolean;
  message: string;
  checkedAt: string;
}

// ---------------------------------------------------------------------------
// Seerr (Overseerr / Jellyseerr)
// ---------------------------------------------------------------------------

export type SeerrMediaType = 'movie' | 'tv' | 'person';

/** Seerr MediaStatus enum: 1=UNKNOWN, 2=PENDING, 3=PROCESSING, 4=PARTIALLY_AVAILABLE, 5=AVAILABLE */
export enum SeerrMediaStatus {
  UNKNOWN = 1,
  PENDING = 2,
  PROCESSING = 3,
  PARTIALLY_AVAILABLE = 4,
  AVAILABLE = 5,
  DELETED = 6,
}

export interface SeerrMediaInfo {
  id?: number;
  tmdbId?: number;
  tvdbId?: number;
  status?: SeerrMediaStatus | number;
  status4k?: SeerrMediaStatus | number;
  requests?: SeerrRequest[];
  externalServiceId?: number;
  externalServiceSlug?: string;
}

export interface SeerrMediaResult {
  id: number;
  mediaType?: SeerrMediaType;
  title?: string;
  name?: string;
  originalTitle?: string;
  originalName?: string;
  overview?: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  releaseDate?: string;
  firstAirDate?: string;
  voteAverage?: number;
  voteCount?: number;
  popularity?: number;
  genreIds?: number[];
  mediaInfo?: SeerrMediaInfo;
}

export interface SeerrPagedResponse<T> {
  page: number;
  totalPages: number;
  totalResults: number;
  results: T[];
}

export interface SeerrRequest {
  id: number;
  status: number;
  createdAt: string;
  updatedAt: string;
  type: 'movie' | 'tv';
  is4k?: boolean;
  serverId?: number;
  profileId?: number;
  rootFolder?: string;
  media: {
    id: number;
    tmdbId: number;
    tvdbId?: number;
    status: number;
    mediaType?: 'movie' | 'tv';
    externalServiceId?: number;
    title?: string;
    name?: string;
    posterPath?: string | null;
    releaseDate?: string;
    firstAirDate?: string;
  };
  requestedBy?: {
    id: number;
    displayName?: string;
    username?: string;
    email?: string;
    avatar?: string;
  };
  seasons?: Array<{
    id: number;
    seasonNumber: number;
    status: number;
  }>;
}

export interface SeerrRequestPayload {
  mediaType: 'movie' | 'tv';
  mediaId: number;
  is4k?: boolean;
  seasons?: number[] | 'all';
  serverId?: number;
  profileId?: number;
  rootFolder?: string;
}

export interface SeerrStatus {
  version: string;
  commitTag?: string;
  updateAvailable?: boolean;
  commitsBehind?: number;
  restartRequired?: boolean;
}

export interface SeerrPagedRequestsResponse {
  pageInfo: {
    pages: number;
    pageSize: number;
    results: number;
    page: number;
  };
  results: SeerrRequest[];
}

export interface RequestWithAutoSearchResult {
  request: SeerrRequest;
  autoSearchTriggered: boolean;
  autoSearchMessage: string;
}

// ---------------------------------------------------------------------------
// Radarr
// ---------------------------------------------------------------------------

export interface ArrImage {
  coverType: string;
  url?: string;
  remoteUrl?: string;
}

export interface RadarrMovie {
  id: number;
  title: string;
  sortTitle?: string;
  year: number;
  tmdbId: number;
  imdbId?: string;
  overview?: string;
  monitored: boolean;
  hasFile: boolean;
  isAvailable?: boolean;
  status?: string;
  sizeOnDisk?: number;
  runtime?: number;
  rootFolderPath?: string;
  path?: string;
  qualityProfileId?: number;
  minimumAvailability?: string;
  added?: string;
  images?: ArrImage[];
  movieFile?: {
    id: number;
    relativePath?: string;
    size?: number;
    quality?: {
      quality?: {
        name?: string;
      };
    };
  };
}

export interface ArrQueueStatusMessage {
  title?: string;
  messages?: string[];
}

export interface RadarrQueueRecord {
  id: number;
  movieId?: number;
  title: string;
  status?: string;
  trackedDownloadStatus?: string;
  trackedDownloadState?: string;
  statusMessages?: ArrQueueStatusMessage[];
  errorMessage?: string;
  downloadId?: string;
  protocol?: string;
  downloadClient?: string;
  size?: number;
  sizeleft?: number;
  timeleft?: string;
  estimatedCompletionTime?: string;
  outputPath?: string;
  movie?: RadarrMovie;
}

export interface RadarrQueueResponse {
  page: number;
  pageSize: number;
  totalRecords: number;
  records: RadarrQueueRecord[];
}

// ---------------------------------------------------------------------------
// Sonarr
// ---------------------------------------------------------------------------

export interface SonarrStatistics {
  seasonCount?: number;
  episodeFileCount?: number;
  episodeCount?: number;
  totalEpisodeCount?: number;
  sizeOnDisk?: number;
  percentOfEpisodes?: number;
}

export interface SonarrSeries {
  id: number;
  title: string;
  sortTitle?: string;
  year: number;
  tvdbId: number;
  imdbId?: string;
  overview?: string;
  status?: string;
  seriesType?: string;
  monitored: boolean;
  rootFolderPath?: string;
  path?: string;
  qualityProfileId?: number;
  network?: string;
  runtime?: number;
  added?: string;
  images?: ArrImage[];
  statistics?: SonarrStatistics;
}

export interface SonarrQueueRecord {
  id: number;
  seriesId?: number;
  episodeId?: number;
  title: string;
  status?: string;
  trackedDownloadStatus?: string;
  trackedDownloadState?: string;
  statusMessages?: ArrQueueStatusMessage[];
  errorMessage?: string;
  downloadId?: string;
  protocol?: string;
  downloadClient?: string;
  size?: number;
  sizeleft?: number;
  timeleft?: string;
  estimatedCompletionTime?: string;
  outputPath?: string;
  series?: SonarrSeries;
}

export interface SonarrQueueResponse {
  page: number;
  pageSize: number;
  totalRecords: number;
  records: SonarrQueueRecord[];
}

export interface ArrRootFolder {
  id: number;
  path: string;
  accessible?: boolean;
  freeSpace?: number;
}

export interface ArrCommandResult {
  id: number;
  name: string;
  commandName?: string;
  status?: string;
  message?: string;
  queued?: string;
  started?: string;
}

export interface ArrSystemStatus {
  version: string;
  appName?: string;
  instanceName?: string;
  osName?: string;
  runtimeVersion?: string;
}

// ---------------------------------------------------------------------------
// qBittorrent
// ---------------------------------------------------------------------------

export interface QbtTorrent {
  hash: string;
  name: string;
  size: number;
  total_size?: number;
  progress: number;
  dlspeed: number;
  upspeed: number;
  priority: number;
  num_seeds: number;
  num_leechs: number;
  ratio: number;
  eta: number;
  state: string;
  category?: string;
  tags?: string;
  save_path?: string;
  content_path?: string;
  added_on?: number;
  completion_on?: number;
  amount_left?: number;
  downloaded?: number;
  uploaded?: number;
  tracker?: string;
}

export interface QbtTransferInfo {
  dl_info_speed: number;
  dl_info_data: number;
  up_info_speed: number;
  up_info_data: number;
  dl_rate_limit: number;
  up_rate_limit: number;
  dht_nodes: number;
  connection_status: string;
}

// ---------------------------------------------------------------------------
// Jellyfin
// ---------------------------------------------------------------------------

export interface JellyfinPublicSystemInfo {
  LocalAddress?: string;
  ServerName?: string;
  Version?: string;
  ProductName?: string;
  OperatingSystem?: string;
  Id?: string;
  StartupWizardCompleted?: boolean;
}

export interface JellyfinItemCounts {
  MovieCount?: number;
  SeriesCount?: number;
  EpisodeCount?: number;
  ArtistCount?: number;
  ProgramCount?: number;
  TrailerCount?: number;
  SongCount?: number;
  AlbumCount?: number;
  MusicVideoCount?: number;
  BoxSetCount?: number;
  BookCount?: number;
  ItemCount?: number;
}

export interface JellyfinItem {
  Id: string;
  Name: string;
  Type: string;
  ProductionYear?: number;
  Overview?: string;
  CommunityRating?: number;
  RunTimeTicks?: number;
  DateCreated?: string;
  SeriesName?: string;
  ParentIndexNumber?: number;
  IndexNumber?: number;
  ImageTags?: {
    Primary?: string;
    Backdrop?: string;
    Thumb?: string;
  };
  BackdropImageTags?: string[];
  UserData?: {
    PlaybackPositionTicks?: number;
    PlayedPercentage?: number;
    Played?: boolean;
  };
}

export interface JellyfinSession {
  Id: string;
  UserName?: string;
  Client?: string;
  DeviceName?: string;
  NowPlayingItem?: JellyfinItem;
  PlayState?: {
    IsPaused?: boolean;
    PositionTicks?: number;
    PlayMethod?: string;
  };
}

// ---------------------------------------------------------------------------
// Google Drive / Rclone Telemetry (:8097/gdrive-status)
// ---------------------------------------------------------------------------

export interface GdriveStatus {
  mounted: boolean;
  mountStatus: string;
  driveUsed: string;
  driveFree: string;
  driveTotal?: string;
  driveUsedPercent?: number;
  vfsCachePercent?: number;
  vfsCacheUsed?: string;
  vfsCacheSize?: string;
  vfsCachePath?: string;
  driveTrash?: string;
  serviceActive?: boolean;
  tokenAgeDays?: number;
  tokenLabel?: string;
  uptime?: string;
  checkedAt?: string;
  raw: Record<string, unknown>;
}
