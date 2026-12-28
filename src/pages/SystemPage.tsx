import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Database,
  Film,
  HardDrive,
  Loader2,
  PlayCircle,
  RefreshCw,
  Server,
  Trash2,
  Tv2,
  XCircle,
} from 'lucide-react';
import type { JellyControlClients } from '../lib/clients';
import { SERVICE_LABELS } from '../lib/storage';
import type {
  GdriveStatus,
  JellyfinItem,
  JellyfinItemCounts,
  JellyfinPublicSystemInfo,
  JellyfinSession,
  ServerConnectionConfig,
  ServiceHealth,
  ServiceName,
} from '../types/api';
import { ToneBadge } from '../components/StatusPill';
import { useToast } from '../components/Toast';
import { cn, formatError, formatRelativeTime } from '../components/format';

const ALL_SERVICES: ServiceName[] = ['seerr', 'radarr', 'sonarr', 'qbt', 'jellyfin', 'gdrive'];

interface SystemPageProps {
  config: ServerConnectionConfig;
  clients: JellyControlClients;
  healthList: ServiceHealth[];
  onTestService: (service: ServiceName) => Promise<void>;
  onTestAll: () => Promise<void>;
  testingAll: boolean;
  testingService: ServiceName | null;
  onOpenSettings: () => void;
}

export const SystemPage: React.FC<SystemPageProps> = ({
  config,
  clients,
  healthList,
  onTestService,
  onTestAll,
  testingAll,
  testingService,
  onOpenSettings,
}) => {
  const toast = useToast();
  const [gdrive, setGdrive] = useState<GdriveStatus | null>(null);
  const [gdriveError, setGdriveError] = useState<string | null>(null);
  const [gdriveLoading, setGdriveLoading] = useState(true);
  const [showRaw, setShowRaw] = useState(false);

  const [jfInfo, setJfInfo] = useState<JellyfinPublicSystemInfo | null>(null);
  const [jfCounts, setJfCounts] = useState<JellyfinItemCounts | null>(null);
  const [jfRecent, setJfRecent] = useState<JellyfinItem[]>([]);
  const [jfSessions, setJfSessions] = useState<JellyfinSession[]>([]);
  const [jfError, setJfError] = useState<string | null>(null);
  const [jfLoading, setJfLoading] = useState(true);

  const loadGdrive = useCallback(async () => {
    setGdriveLoading(true);
    setGdriveError(null);
    try {
      const data = await clients.gdrive.getStatus();
      setGdrive(data);
    } catch (err) {
      setGdrive(null);
      setGdriveError(formatError(err));
    } finally {
      setGdriveLoading(false);
    }
  }, [clients]);

  const loadJellyfin = useCallback(async () => {
    setJfLoading(true);
    setJfError(null);
    try {
      const info = await clients.jellyfin.getPublicSystemInfo();
      setJfInfo(info);

      if (config.apiKeys.jellyfinToken) {
        const [counts, recent, sessions] = await Promise.allSettled([
          clients.jellyfin.getItemCounts(),
          clients.jellyfin.getRecentItems(10),
          clients.jellyfin.getSessions(),
        ]);
        if (counts.status === 'fulfilled') setJfCounts(counts.value);
        if (recent.status === 'fulfilled') setJfRecent(recent.value);
        if (sessions.status === 'fulfilled') {
          setJfSessions(sessions.value.filter((s) => Boolean(s.NowPlayingItem)));
        }
      } else {
        setJfCounts(null);
        setJfRecent([]);
        setJfSessions([]);
      }
    } catch (err) {
      setJfError(formatError(err));
    } finally {
      setJfLoading(false);
    }
  }, [clients, config.apiKeys.jellyfinToken]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadGdrive(), loadJellyfin(), onTestAll()]);
  }, [loadGdrive, loadJellyfin, onTestAll]);

  useEffect(() => {
    void loadGdrive();
    void loadJellyfin();
  }, [loadGdrive, loadJellyfin]);

  const vfsPct = Math.min(100, Math.max(0, gdrive?.vfsCachePercent ?? 0));
  const usedPct = Math.min(100, Math.max(0, gdrive?.driveUsedPercent ?? 0));

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">System &amp; Google Drive</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Live rclone mount telemetry, Jellyfin library stats, and connectivity checks across all 6 services.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void refreshAll();
            toast.push('Refreshing telemetry & service checks', { tone: 'info', durationMs: 2500 });
          }}
          disabled={gdriveLoading || jfLoading || testingAll}
          className="self-start sm:self-auto jc-btn-primary py-2 text-xs"
        >
          <RefreshCw
            className={cn(
              'w-3.5 h-3.5',
              (gdriveLoading || jfLoading || testingAll) && 'animate-spin',
            )}
          />
          Refresh All
        </button>
      </div>

      {/* Google Drive Telemetry Hero Card */}
      <section className="rounded-3xl bg-gradient-to-br from-surface-900 via-surface-850 to-surface-900 border border-slate-800/90 p-5 sm:p-6 shadow-xl shadow-black/25 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0',
                gdrive?.mounted
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                  : gdriveError
                    ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                    : 'bg-slate-800 border-slate-700 text-slate-400',
              )}
            >
              <HardDrive className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white flex flex-wrap items-center gap-2">
                Google Drive / Rclone Mount
                {gdrive && (
                  <ToneBadge tone={gdrive.mounted ? 'emerald' : 'rose'}>
                    {gdrive.mounted ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <XCircle className="w-3 h-3" />
                    )}
                    Mount {gdrive.mountStatus}
                  </ToneBadge>
                )}
                {gdrive?.tokenLabel && (
                  <ToneBadge tone="slate">Token {gdrive.tokenLabel}</ToneBadge>
                )}
              </h3>
              <p className="text-xs font-mono text-slate-400 mt-0.5">
                {config.protocol}://{config.hosts.pveHost}:{config.ports.gdriveTelemetry}/gdrive-status
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadGdrive()}
            disabled={gdriveLoading}
            className="jc-btn-secondary py-1.5 text-xs"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', gdriveLoading && 'animate-spin')} />
            Poll
          </button>
        </div>

        {gdriveError && !gdriveLoading && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-950/30 p-3.5 text-xs text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>Telemetry endpoint unreachable: {gdriveError}</span>
            <button type="button" onClick={onOpenSettings} className="jc-btn-secondary py-1 text-xs shrink-0">
              Edit PVE Host
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-surface-950/75 border border-slate-800/80 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Drive Used
            </div>
            <div className="text-xl font-bold text-white font-mono mt-1">
              {gdriveLoading ? '…' : gdrive?.driveUsed ?? '—'}
            </div>
            {gdrive?.driveTotal && (
              <div className="text-[11px] text-slate-500 mt-0.5">of {gdrive.driveTotal}</div>
            )}
          </div>

          <div className="rounded-2xl bg-surface-950/75 border border-slate-800/80 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Drive Free
            </div>
            <div className="text-xl font-bold text-emerald-300 font-mono mt-1">
              {gdriveLoading ? '…' : gdrive?.driveFree ?? '—'}
            </div>
            {typeof gdrive?.driveUsedPercent === 'number' && (
              <div className="mt-2 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-emerald-400"
                  style={{ width: `${usedPct}%` }}
                />
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-surface-950/75 border border-slate-800/80 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              VFS Cache
            </div>
            <div className="text-xl font-bold text-cyan-300 font-mono mt-1">
              {gdriveLoading
                ? '…'
                : typeof gdrive?.vfsCachePercent === 'number'
                  ? `${gdrive.vfsCachePercent.toFixed(1)}%`
                  : gdrive?.vfsCacheUsed ?? '—'}
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={cn(
                  'h-full transition-all',
                  vfsPct >= 85
                    ? 'bg-rose-500'
                    : vfsPct >= 65
                      ? 'bg-amber-400'
                      : 'bg-cyan-400',
                )}
                style={{ width: `${vfsPct}%` }}
              />
            </div>
            {(gdrive?.vfsCacheUsed || gdrive?.vfsCacheSize) && (
              <div className="text-[11px] text-slate-500 mt-1 font-mono">
                {gdrive.vfsCacheUsed && gdrive.vfsCacheSize
                  ? `${gdrive.vfsCacheUsed} / ${gdrive.vfsCacheSize}`
                  : gdrive.vfsCacheUsed
                    ? `${gdrive.vfsCacheUsed} cached`
                    : gdrive.vfsCacheSize}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-surface-950/75 border border-slate-800/80 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
              <Trash2 className="w-3 h-3" />
              Drive Trash
            </div>
            <div className="text-xl font-bold text-amber-300 font-mono mt-1">
              {gdriveLoading ? '…' : gdrive?.driveTrash ?? '—'}
            </div>
            {gdrive?.uptime && (
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                Uptime: {gdrive.uptime}
              </div>
            )}
          </div>
        </div>

        {gdrive && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowRaw((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition"
            >
              {showRaw ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {showRaw ? 'Hide raw JSON payload' : 'Inspect raw JSON payload'}
            </button>
            {showRaw && (
              <pre className="mt-2 rounded-2xl bg-surface-950 border border-slate-800 p-3 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-56">
                {JSON.stringify(gdrive.raw, null, 2)}
              </pre>
            )}
          </div>
        )}
      </section>

      {/* Service Health Pills (All 6 Services) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-violet-400" />
            <h3 className="text-base font-bold text-white">Service Connectivity (6/6)</h3>
          </div>
          <button
            type="button"
            disabled={testingAll}
            onClick={() => void onTestAll()}
            className="jc-btn-secondary py-1.5 text-xs"
          >
            {testingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Activity className="w-3.5 h-3.5" />
            )}
            Test All
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {ALL_SERVICES.map((svc) => {
            const health = healthList.find((h) => h.service === svc);
            const isTesting = testingAll || testingService === svc;
            return (
              <button
                key={svc}
                type="button"
                onClick={() => void onTestService(svc)}
                className={cn(
                  'glass-card rounded-2xl p-4 text-left flex items-center justify-between gap-3 border hover:border-violet-500/40 transition',
                  health?.ok && 'border-emerald-500/25',
                  health && !health.ok && 'border-rose-500/30',
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'w-2.5 h-2.5 rounded-full shrink-0',
                        isTesting && 'bg-violet-400 animate-pulse',
                        !isTesting && !health && 'bg-slate-600',
                        !isTesting && health?.ok && 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.55)]',
                        !isTesting && health && !health.ok && 'bg-rose-500',
                      )}
                    />
                    <span className="text-sm font-semibold text-white truncate">
                      {SERVICE_LABELS[svc]}
                    </span>
                    {health?.version && (
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-800/80 px-1.5 py-0.5 rounded">
                        v{health.version.replace(/^v/i, '')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    {isTesting
                      ? 'Testing connection…'
                      : health
                        ? health.message
                        : 'Tap to test connection'}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  {health && !isTesting ? (
                    <span
                      className={cn(
                        'text-[11px] font-mono font-semibold',
                        health.ok ? 'text-emerald-300' : 'text-rose-300',
                      )}
                    >
                      {health.latencyMs}ms
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500">Test</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Jellyfin Stats & Recent */}
      <section className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clapperboard className="w-5 h-5 text-violet-400" />
            <div>
              <h3 className="text-base font-bold text-white">
                {jfInfo?.ServerName ? `Jellyfin • ${jfInfo.ServerName}` : 'Jellyfin'}
              </h3>
              <p className="text-xs text-slate-400">
                {jfInfo?.Version
                  ? `Version ${jfInfo.Version} • ${config.hosts.mediaHost}:${config.ports.jellyfin}`
                  : `${config.hosts.mediaHost}:${config.ports.jellyfin}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={jfLoading}
            onClick={() => void loadJellyfin()}
            className="jc-btn-secondary py-1.5 text-xs"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', jfLoading && 'animate-spin')} />
            Refresh
          </button>
        </div>

        {jfError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
            Jellyfin unreachable: {jfError}
          </div>
        )}

        {!config.apiKeys.jellyfinToken && !jfError && (
          <div className="rounded-xl border border-slate-700/80 bg-surface-950/70 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <span>
              Public status connected. Add a Jellyfin API token in Settings to see item counts, active streams, and recently added media.
            </span>
            <button type="button" onClick={onOpenSettings} className="jc-btn-secondary py-1.5 text-xs">
              Add Token
            </button>
          </div>
        )}

        {jfCounts && (
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-surface-950/70 border border-slate-800 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5 text-violet-400" />
                Movies
              </div>
              <div className="text-2xl font-bold text-white font-mono mt-1">
                {jfCounts.MovieCount ?? 0}
              </div>
            </div>
            <div className="rounded-2xl bg-surface-950/70 border border-slate-800 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
                <Tv2 className="w-3.5 h-3.5 text-cyan-400" />
                Series
              </div>
              <div className="text-2xl font-bold text-white font-mono mt-1">
                {jfCounts.SeriesCount ?? 0}
              </div>
            </div>
            <div className="rounded-2xl bg-surface-950/70 border border-slate-800 p-3.5">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-emerald-400" />
                Episodes
              </div>
              <div className="text-2xl font-bold text-white font-mono mt-1">
                {jfCounts.EpisodeCount ?? 0}
              </div>
            </div>
          </div>
        )}

        {jfSessions.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <PlayCircle className="w-3.5 h-3.5 text-emerald-400" />
              Active Streams ({jfSessions.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {jfSessions.map((s) => (
                <div
                  key={s.Id}
                  className="rounded-xl bg-surface-950/70 border border-emerald-500/25 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {s.NowPlayingItem?.Name || 'Playing'}
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {s.UserName ?? 'User'} • {s.DeviceName ?? s.Client ?? 'Client'}
                    </p>
                  </div>
                  <ToneBadge tone={s.PlayState?.IsPaused ? 'amber' : 'emerald'}>
                    {s.PlayState?.IsPaused ? 'Paused' : s.PlayState?.PlayMethod || 'Playing'}
                  </ToneBadge>
                </div>
              ))}
            </div>
          </div>
        )}

        {jfRecent.length > 0 && (
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Recently Added
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {jfRecent.map((item) => (
                <div
                  key={item.Id}
                  className="rounded-xl bg-surface-950/75 border border-slate-800/80 overflow-hidden"
                >
                  <div className="aspect-[2/3] bg-surface-900 flex items-center justify-center overflow-hidden">
                    <img
                      src={clients.jellyfin.getImageUrl(item.Id, 'Primary', 280)}
                      alt={item.Name}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-2">
                    <p className="text-xs font-semibold text-slate-100 line-clamp-1">
                      {item.SeriesName ? `${item.SeriesName} — ${item.Name}` : item.Name}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {item.Type} • {formatRelativeTime(item.DateCreated)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
