import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronsUp,
  Film,
  ListVideo,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Trash2,
  Tv2,
  Wifi,
} from 'lucide-react';
import { getTmdbPosterUrl, type JellyControlClients } from '../lib/clients';
import type {
  QbtTorrent,
  QbtTransferInfo,
  RadarrQueueRecord,
  SeerrRequest,
  ServerConnectionConfig,
  SonarrQueueRecord,
} from '../types/api';
import { EmptyState, MediaStatusBadge, ToneBadge } from '../components/StatusPill';
import { useToast } from '../components/Toast';
import {
  cn,
  formatBytes,
  formatError,
  formatEta,
  formatRelativeTime,
  formatSpeed,
  getQbtStateLabel,
  getSeerrRequestStatusLabel,
  isQbtDownloading,
  isQbtErrored,
  isQbtPaused,
  isQbtSeeding,
} from '../components/format';

type QueueSubTab = 'torrents' | 'arr' | 'requests';
type TorrentFilter = 'all' | 'downloading' | 'seeding' | 'paused' | 'error';

interface QueuePageProps {
  config: ServerConnectionConfig;
  clients: JellyControlClients;
  onQueueCountChange?: (count: number) => void;
  onOpenSettings: () => void;
}

export const QueuePage: React.FC<QueuePageProps> = ({
  config,
  clients,
  onQueueCountChange,
  onOpenSettings,
}) => {
  const toast = useToast();
  const [subTab, setSubTab] = useState<QueueSubTab>('torrents');
  const [torrentFilter, setTorrentFilter] = useState<TorrentFilter>('all');
  const [torrentQuery, setTorrentQuery] = useState('');

  const [torrents, setTorrents] = useState<QbtTorrent[]>([]);
  const [transfer, setTransfer] = useState<QbtTransferInfo | null>(null);
  const [radarrQueue, setRadarrQueue] = useState<RadarrQueueRecord[]>([]);
  const [sonarrQueue, setSonarrQueue] = useState<SonarrQueueRecord[]>([]);
  const [requests, setRequests] = useState<SeerrRequest[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<'qbt' | 'radarr' | 'sonarr' | 'seerr', string>>>({});
  const [busyHash, setBusyHash] = useState<string | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<number | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<QbtTorrent | null>(null);
  const [deleteFiles, setDeleteFiles] = useState(false);

  const loadAll = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const nextErrors: Partial<Record<'qbt' | 'radarr' | 'sonarr' | 'seerr', string>> = {};
      let activeCount = 0;

      const tasks: Array<Promise<void>> = [
        (async () => {
          try {
            const [info, list] = await Promise.all([
              clients.qbt.getTransferInfo(),
              clients.qbt.getTorrents({ sort: 'added_on', reverse: true }),
            ]);
            setTransfer(info);
            setTorrents(list);
            activeCount += list.filter((t) => isQbtDownloading(t.state) && !isQbtPaused(t.state)).length;
          } catch (err) {
            // Try logging in automatically if credentials were provided
            if (config.apiKeys.qbtUsername || config.apiKeys.qbtPassword) {
              try {
                const ok = await clients.qbt.login();
                if (ok) {
                  const [info, list] = await Promise.all([
                    clients.qbt.getTransferInfo(),
                    clients.qbt.getTorrents({ sort: 'added_on', reverse: true }),
                  ]);
                  setTransfer(info);
                  setTorrents(list);
                  activeCount += list.filter(
                    (t) => isQbtDownloading(t.state) && !isQbtPaused(t.state),
                  ).length;
                  return;
                }
              } catch {
                // Fall through to report error below.
              }
            }
            nextErrors.qbt = formatError(err);
          }
        })(),
        (async () => {
          if (!config.apiKeys.radarrKey) return;
          try {
            const res = await clients.radarr.getQueue(50);
            const recs = res.records ?? [];
            setRadarrQueue(recs);
            activeCount += recs.length;
          } catch (err) {
            nextErrors.radarr = formatError(err);
          }
        })(),
        (async () => {
          if (!config.apiKeys.sonarrKey) return;
          try {
            const res = await clients.sonarr.getQueue(50);
            const recs = res.records ?? [];
            setSonarrQueue(recs);
            activeCount += recs.length;
          } catch (err) {
            nextErrors.sonarr = formatError(err);
          }
        })(),
        (async () => {
          if (!config.apiKeys.seerrKey) return;
          try {
            const res = await clients.seerr.getRequests({ take: 40, filter: 'all', sort: 'added' });
            setRequests(res.results ?? []);
          } catch (err) {
            nextErrors.seerr = formatError(err);
          }
        })(),
      ];

      await Promise.allSettled(tasks);
      setErrors(nextErrors);
      onQueueCountChange?.(activeCount);
      setLoading(false);
      setRefreshing(false);
    },
    [clients, config.apiKeys, onQueueCountChange],
  );

  useEffect(() => {
    void loadAll(false);
    const interval = window.setInterval(() => {
      void loadAll(true);
    }, 6000);
    return () => window.clearInterval(interval);
  }, [loadAll]);

  const totalDlSpeed =
    transfer?.dl_info_speed ?? torrents.reduce((acc, t) => acc + (t.dlspeed || 0), 0);
  const totalUpSpeed =
    transfer?.up_info_speed ?? torrents.reduce((acc, t) => acc + (t.upspeed || 0), 0);

  const filteredTorrents = useMemo(() => {
    const q = torrentQuery.trim().toLowerCase();
    return torrents.filter((t) => {
      if (q && !t.name.toLowerCase().includes(q) && !(t.category ?? '').toLowerCase().includes(q)) {
        return false;
      }
      switch (torrentFilter) {
        case 'downloading':
          return isQbtDownloading(t.state) && !isQbtPaused(t.state);
        case 'seeding':
          return isQbtSeeding(t.state);
        case 'paused':
          return isQbtPaused(t.state);
        case 'error':
          return isQbtErrored(t.state);
        default:
          return true;
      }
    });
  }, [torrents, torrentFilter, torrentQuery]);

  const arrCombined = useMemo(() => {
    const movies = radarrQueue.map((r) => ({ source: 'radarr' as const, record: r }));
    const shows = sonarrQueue.map((r) => ({ source: 'sonarr' as const, record: r }));
    return [...movies, ...shows];
  }, [radarrQueue, sonarrQueue]);

  const warningCount = useMemo(() => {
    return arrCombined.filter(
      (entry) =>
        entry.record.trackedDownloadStatus === 'warning' ||
        entry.record.trackedDownloadStatus === 'error' ||
        (entry.record.statusMessages && entry.record.statusMessages.length > 0) ||
        Boolean(entry.record.errorMessage),
    ).length;
  }, [arrCombined]);

  const runTorrentAction = async (
    torrent: QbtTorrent,
    action: 'pause' | 'resume' | 'top',
  ) => {
    setBusyHash(torrent.hash);
    try {
      if (action === 'pause') {
        await clients.qbt.pauseTorrents(torrent.hash);
        toast.push('Torrent paused', { message: torrent.name, tone: 'info' });
      } else if (action === 'resume') {
        await clients.qbt.resumeTorrents(torrent.hash);
        toast.push('Torrent resumed', { message: torrent.name, tone: 'success' });
      } else {
        await clients.qbt.topPriority(torrent.hash);
        toast.push('Moved to top priority', { message: torrent.name, tone: 'success' });
      }
      await loadAll(true);
    } catch (err) {
      toast.push(`Action failed`, { message: formatError(err), tone: 'error' });
    } finally {
      setBusyHash(null);
    }
  };

  const handleBulkAction = async (action: 'pause' | 'resume') => {
    setRefreshing(true);
    try {
      if (action === 'pause') {
        await clients.qbt.pauseTorrents('all');
        toast.push('All torrents paused', { tone: 'info' });
      } else {
        await clients.qbt.resumeTorrents('all');
        toast.push('All torrents resumed', { tone: 'success' });
      }
      await loadAll(true);
    } catch (err) {
      toast.push('Bulk action failed', { message: formatError(err), tone: 'error' });
    } finally {
      setRefreshing(false);
    }
  };

  const confirmDeleteTorrent = async () => {
    if (!deleteTarget) return;
    setBusyHash(deleteTarget.hash);
    try {
      await clients.qbt.deleteTorrents(deleteTarget.hash, deleteFiles);
      toast.push(deleteFiles ? 'Torrent & files deleted' : 'Torrent removed', {
        message: deleteTarget.name,
        tone: 'warning',
      });
      setDeleteTarget(null);
      setDeleteFiles(false);
      await loadAll(true);
    } catch (err) {
      toast.push('Delete failed', { message: formatError(err), tone: 'error' });
    } finally {
      setBusyHash(null);
    }
  };

  const handleApproveRequest = async (req: SeerrRequest) => {
    setBusyRequestId(req.id);
    try {
      await clients.seerr.approveRequest(req.id);
      toast.push('Request approved', { tone: 'success' });
      await loadAll(true);
    } catch (err) {
      toast.push('Approve failed', { message: formatError(err), tone: 'error' });
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleDeleteRequest = async (req: SeerrRequest) => {
    setBusyRequestId(req.id);
    try {
      await clients.seerr.deleteRequest(req.id);
      toast.push('Request removed', { tone: 'info' });
      setRequests((prev) => prev.filter((r) => r.id !== req.id));
    } catch (err) {
      toast.push('Remove failed', { message: formatError(err), tone: 'error' });
    } finally {
      setBusyRequestId(null);
    }
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Requests &amp; Queue</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Live qBittorrent transfers, Radarr/Sonarr warnings, and Seerr requests (auto-refresh 6s).
          </p>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => void loadAll(true)}
          className="self-start sm:self-auto jc-btn-secondary py-2 text-xs"
        >
          <RefreshCw className={cn('w-3.5 h-3.5', refreshing && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {/* Total Speed Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-surface-900 via-surface-850 to-surface-900 border border-slate-800/90 p-4 sm:p-5 shadow-xl shadow-black/25">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-center">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
              <ArrowDownToLine className="w-5 h-5 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Download
              </div>
              <div className="text-lg sm:text-xl font-bold text-white font-mono truncate">
                {formatSpeed(totalDlSpeed)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ArrowUpFromLine className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Upload
              </div>
              <div className="text-lg sm:text-xl font-bold text-white font-mono truncate">
                {formatSpeed(totalUpSpeed)}
              </div>
            </div>
          </div>

          <div className="col-span-2 lg:col-span-2 flex flex-wrap items-center justify-between lg:justify-end gap-2.5 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-800/80">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Wifi className="w-3.5 h-3.5 text-violet-400" />
              <span>
                {transfer
                  ? `${transfer.connection_status} • ${transfer.dht_nodes} DHT`
                  : `${torrents.length} torrents`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleBulkAction('resume')}
                disabled={Boolean(errors.qbt) || torrents.length === 0}
                className="jc-btn-secondary py-1.5 px-3 text-xs"
              >
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                Start All
              </button>
              <button
                type="button"
                onClick={() => void handleBulkAction('pause')}
                disabled={Boolean(errors.qbt) || torrents.length === 0}
                className="jc-btn-secondary py-1.5 px-3 text-xs"
              >
                <Pause className="w-3.5 h-3.5 text-amber-400" />
                Pause All
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap sm:flex-nowrap">
        <button
          type="button"
          onClick={() => setSubTab('torrents')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-medium border whitespace-nowrap transition',
            subTab === 'torrents'
              ? 'bg-violet-600/25 text-white border-violet-500/45'
              : 'bg-surface-900/75 text-slate-400 border-slate-800 hover:text-slate-100',
          )}
        >
          Torrents
          <span className="text-[10px] sm:text-[11px] font-mono opacity-80">({torrents.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('arr')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-medium border whitespace-nowrap transition',
            subTab === 'arr'
              ? 'bg-violet-600/25 text-white border-violet-500/45'
              : 'bg-surface-900/75 text-slate-400 border-slate-800 hover:text-slate-100',
          )}
        >
          <span className="sm:hidden">Arr Queue</span>
          <span className="hidden sm:inline">Radarr / Sonarr Queue</span>
          <span className="text-[10px] sm:text-[11px] font-mono opacity-80">({arrCombined.length})</span>
          {warningCount > 0 && (
            <span className="rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] px-1.5 py-0.5 font-semibold">
              {warningCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('requests')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-medium border whitespace-nowrap transition',
            subTab === 'requests'
              ? 'bg-violet-600/25 text-white border-violet-500/45'
              : 'bg-surface-900/75 text-slate-400 border-slate-800 hover:text-slate-100',
          )}
        >
          <span className="sm:hidden">Requests</span>
          <span className="hidden sm:inline">Seerr Requests</span>
          <span className="text-[10px] sm:text-[11px] font-mono opacity-80">({requests.length})</span>
        </button>
      </div>

      {/* Torrents Tab */}
      {subTab === 'torrents' && (
        <div className="space-y-3">
          {errors.qbt && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-amber-100">qBittorrent unreachable: </span>
                  <span className="text-amber-200/85">{errors.qbt}</span>
                </div>
              </div>
              <button type="button" onClick={onOpenSettings} className="jc-btn-secondary py-1.5 text-xs shrink-0">
                Check Settings
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={torrentQuery}
                onChange={(e) => setTorrentQuery(e.target.value)}
                placeholder="Filter torrents by name or category…"
                className="jc-input pl-10 py-2 rounded-xl"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(['all', 'downloading', 'seeding', 'paused', 'error'] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setTorrentFilter(filter)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium border capitalize whitespace-nowrap transition',
                    torrentFilter === filter
                      ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40'
                      : 'bg-surface-900/70 text-slate-400 border-slate-800 hover:text-slate-200',
                  )}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="glass-card rounded-2xl p-4 h-24 animate-pulse" />
              ))}
            </div>
          ) : filteredTorrents.length === 0 ? (
            <EmptyState
              icon={<ListVideo className="w-6 h-6" />}
              title="No torrents matching filter"
              description={
                torrents.length === 0
                  ? 'qBittorrent currently has no active torrents.'
                  : 'Try clearing your search or switching to All.'
              }
            />
          ) : (
            <div className="space-y-2.5">
              {filteredTorrents.map((t) => {
                const pct = Math.min(100, Math.max(0, (t.progress || 0) * 100));
                const paused = isQbtPaused(t.state);
                const stateMeta = getQbtStateLabel(t.state);
                const isBusy = busyHash === t.hash;

                return (
                  <div
                    key={t.hash}
                    className="glass-card rounded-2xl p-4 hover:border-slate-700 transition space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <ToneBadge tone={stateMeta.tone}>{stateMeta.label}</ToneBadge>
                          {t.category && <ToneBadge tone="violet">{t.category}</ToneBadge>}
                          {t.priority > 0 && (
                            <span className="text-[11px] font-mono text-slate-400">
                              #{t.priority}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-100 break-words leading-snug">
                          {t.name}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {paused ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void runTorrentAction(t, 'resume')}
                            title="Resume / Start"
                            className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 transition disabled:opacity-50"
                          >
                            {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void runTorrentAction(t, 'pause')}
                            title="Pause / Stop"
                            className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 transition disabled:opacity-50"
                          >
                            {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pause className="w-4 h-4" />}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void runTorrentAction(t, 'top')}
                          title="Bump to Top Priority"
                          className="p-2 rounded-xl bg-surface-800 border border-slate-700/80 text-slate-200 hover:border-violet-500/50 hover:text-violet-200 transition disabled:opacity-50"
                        >
                          <ChevronsUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setDeleteFiles(false);
                            setDeleteTarget(t);
                          }}
                          title="Delete Torrent"
                          className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 hover:bg-rose-500/20 transition disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="h-2 rounded-full bg-surface-950 overflow-hidden border border-slate-800/80">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all duration-500',
                            stateMeta.tone === 'emerald' && 'bg-gradient-to-r from-emerald-500 to-teal-400',
                            stateMeta.tone === 'cyan' && 'bg-gradient-to-r from-violet-500 to-cyan-400',
                            stateMeta.tone === 'amber' && 'bg-amber-500/80',
                            stateMeta.tone === 'rose' && 'bg-rose-500',
                            stateMeta.tone === 'slate' && 'bg-slate-500',
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] font-mono text-slate-400">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <span className="text-slate-200 font-semibold">{pct.toFixed(1)}%</span>
                          <span>{formatBytes(t.total_size || t.size)}</span>
                          <span className="text-cyan-300">↓ {formatSpeed(t.dlspeed)}</span>
                          <span className="text-emerald-300">↑ {formatSpeed(t.upspeed)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <span>ETA {formatEta(t.eta)}</span>
                          <span>Ratio {Number(t.ratio || 0).toFixed(2)}</span>
                          <span>
                            {t.num_seeds}S / {t.num_leechs}P
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Radarr / Sonarr Queue Tab */}
      {subTab === 'arr' && (
        <div className="space-y-3">
          {(!config.apiKeys.radarrKey || !config.apiKeys.sonarrKey) && (
            <div className="rounded-2xl border border-slate-700/80 bg-surface-900/70 p-3.5 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>
                Add both Radarr &amp; Sonarr API keys in Settings to monitor all queue items and warnings.
              </span>
              <button type="button" onClick={onOpenSettings} className="jc-btn-secondary py-1.5 text-xs">
                Settings
              </button>
            </div>
          )}

          {(errors.radarr || errors.sonarr) && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200 space-y-1">
              {errors.radarr && <p>Radarr queue error: {errors.radarr}</p>}
              {errors.sonarr && <p>Sonarr queue error: {errors.sonarr}</p>}
            </div>
          )}

          {arrCombined.length === 0 ? (
            <EmptyState
              icon={<Check className="w-6 h-6 text-emerald-400" />}
              title="Radarr & Sonarr queues are clear"
              description="No active imports or stalled warnings reported by Radarr or Sonarr."
            />
          ) : (
            <div className="space-y-2.5">
              {arrCombined.map(({ source, record }) => {
                const size = record.size ?? 0;
                const left = record.sizeleft ?? 0;
                const pct = size > 0 ? Math.min(100, Math.max(0, ((size - left) / size) * 100)) : 0;
                const hasWarning =
                  record.trackedDownloadStatus === 'warning' ||
                  record.trackedDownloadStatus === 'error' ||
                  Boolean(record.errorMessage) ||
                  (record.statusMessages && record.statusMessages.length > 0);

                return (
                  <div
                    key={`${source}-${record.id}`}
                    className={cn(
                      'glass-card rounded-2xl p-4 space-y-2.5 border',
                      hasWarning ? 'border-amber-500/45 bg-amber-950/15' : 'border-slate-800/80',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <ToneBadge tone={source === 'radarr' ? 'violet' : 'cyan'}>
                          {source === 'radarr' ? (
                            <>
                              <Film className="w-3 h-3" /> Radarr
                            </>
                          ) : (
                            <>
                              <Tv2 className="w-3 h-3" /> Sonarr
                            </>
                          )}
                        </ToneBadge>
                        <ToneBadge tone={hasWarning ? 'amber' : 'slate'}>
                          {record.trackedDownloadState || record.status || 'Queued'}
                        </ToneBadge>
                        {record.protocol && (
                          <span className="text-[11px] uppercase font-mono text-slate-400">
                            {record.protocol}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono text-slate-400">
                        {record.timeleft ? `ETA ${record.timeleft}` : `${pct.toFixed(0)}%`}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-slate-100 break-words">
                      {record.title}
                    </h3>

                    <div className="h-1.5 rounded-full bg-surface-950 overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          hasWarning ? 'bg-amber-400' : 'bg-gradient-to-r from-violet-500 to-cyan-400',
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {hasWarning && (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-2.5 text-xs text-amber-200 space-y-1">
                        {record.errorMessage && (
                          <p className="font-medium flex items-start gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{record.errorMessage}</span>
                          </p>
                        )}
                        {record.statusMessages?.map((sm, idx) => (
                          <div key={idx} className="space-y-0.5">
                            {sm.title && <p className="font-semibold">{sm.title}</p>}
                            {sm.messages?.map((m, mi) => (
                              <p key={mi} className="opacity-90">
                                • {m}
                              </p>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Seerr Requests Tab */}
      {subTab === 'requests' && (
        <div className="space-y-3">
          {!config.apiKeys.seerrKey ? (
            <EmptyState
              icon={<ListVideo className="w-6 h-6" />}
              title="Seerr API key not configured"
              description="Add your Seerr API key in Settings to view and manage active requests."
              action={
                <button type="button" onClick={onOpenSettings} className="jc-btn-primary">
                  Open Settings
                </button>
              }
            />
          ) : errors.seerr ? (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-950/30 p-4 text-sm text-rose-200">
              {errors.seerr}
            </div>
          ) : requests.length === 0 ? (
            <EmptyState
              icon={<ListVideo className="w-6 h-6" />}
              title="No requests yet"
              description="Movies and TV shows requested via JellyControl or Seerr will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {requests.map((req) => {
                const statusBadge = getSeerrRequestStatusLabel(req.status);
                const poster = getTmdbPosterUrl(req.media?.posterPath, 'w185');
                const title =
                  req.media?.title ||
                  req.media?.name ||
                  `TMDB #${req.media?.tmdbId ?? req.id}`;
                const busy = busyRequestId === req.id;

                return (
                  <div
                    key={req.id}
                    className="glass-card rounded-2xl p-3 flex gap-3 items-center"
                  >
                    <div className="w-12 h-[72px] rounded-xl overflow-hidden bg-surface-950 border border-slate-800 shrink-0 flex items-center justify-center text-slate-600">
                      {poster ? (
                        <img src={poster} alt={title} className="w-full h-full object-cover" />
                      ) : req.type === 'tv' ? (
                        <Tv2 className="w-5 h-5" />
                      ) : (
                        <Film className="w-5 h-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <MediaStatusBadge kind={statusBadge.kind} label={statusBadge.label} />
                        <span className="text-[10px] uppercase font-bold text-slate-500">
                          {req.type}
                          {req.is4k ? ' • 4K' : ''}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-100 truncate">{title}</h3>
                      <p className="text-[11px] text-slate-400 truncate">
                        {req.requestedBy?.displayName || req.requestedBy?.username || 'User'} •{' '}
                        {formatRelativeTime(req.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-col gap-1.5 shrink-0">
                      {req.status === 1 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleApproveRequest(req)}
                          className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 transition"
                          title="Approve request"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteRequest(req)}
                        className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 hover:bg-rose-500/20 transition"
                        title="Delete request"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Delete Torrent Confirm Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-surface-900 border border-slate-700/80 p-5 space-y-4 shadow-2xl animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white">Remove torrent?</h3>
                <p className="text-xs text-slate-400 mt-1 break-words">{deleteTarget.name}</p>
              </div>
            </div>

            <label className="flex items-center gap-2.5 rounded-xl bg-surface-950/80 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteFiles}
                onChange={(e) => setDeleteFiles(e.target.checked)}
                className="h-4 w-4 accent-rose-500"
              />
              Also delete downloaded files from disk
            </label>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="jc-btn-secondary flex-1"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyHash === deleteTarget.hash}
                onClick={() => void confirmDeleteTorrent()}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 text-sm font-semibold text-white transition"
              >
                {busyHash === deleteTarget.hash && <Loader2 className="w-4 h-4 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
