import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Film,
  FolderOpen,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Tv2,
} from 'lucide-react';
import { getArrPosterUrl, type JellyControlClients } from '../lib/clients';
import type { RadarrMovie, ServerConnectionConfig, SonarrSeries } from '../types/api';
import { EmptyState, ToneBadge } from '../components/StatusPill';
import { useToast } from '../components/Toast';
import { cn, folderBasename, formatBytes, formatError } from '../components/format';

type LibraryKind = 'movies' | 'shows';
type LibraryFilter = 'all' | 'downloaded' | 'missing' | 'monitored';

interface LibraryPageProps {
  config: ServerConnectionConfig;
  clients: JellyControlClients;
  onOpenSettings: () => void;
}

export const LibraryPage: React.FC<LibraryPageProps> = ({
  config,
  clients,
  onOpenSettings,
}) => {
  const toast = useToast();
  const [kind, setKind] = useState<LibraryKind>('movies');
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [rootFilter, setRootFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [movies, setMovies] = useState<RadarrMovie[]>([]);
  const [series, setSeries] = useState<SonarrSeries[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchingIds, setSearchingIds] = useState<Set<string>>(new Set());
  const [globalSearching, setGlobalSearching] = useState(false);

  const hasKey = kind === 'movies' ? Boolean(config.apiKeys.radarrKey) : Boolean(config.apiKeys.sonarrKey);

  const loadLibrary = useCallback(async () => {
    if (!hasKey) {
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (kind === 'movies') {
        const list = await clients.radarr.getMovies();
        setMovies(list);
      } else {
        const list = await clients.sonarr.getSeries();
        setSeries(list);
      }
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, [clients, hasKey, kind]);

  useEffect(() => {
    setRootFilter('all');
    void loadLibrary();
  }, [loadLibrary]);

  const rootFolders = useMemo(() => {
    const set = new Set<string>();
    const list = kind === 'movies' ? movies : series;
    for (const item of list) {
      if (item.rootFolderPath) set.add(item.rootFolderPath);
    }
    return Array.from(set).sort();
  }, [kind, movies, series]);

  const filteredMovies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movies
      .filter((m) => {
        if (q && !m.title.toLowerCase().includes(q) && !String(m.year).includes(q)) return false;
        if (rootFilter !== 'all' && m.rootFolderPath !== rootFilter) return false;
        if (filter === 'downloaded') return m.hasFile;
        if (filter === 'missing') return !m.hasFile;
        if (filter === 'monitored') return m.monitored;
        return true;
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [movies, search, rootFilter, filter]);

  const filteredSeries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return series
      .filter((s) => {
        if (q && !s.title.toLowerCase().includes(q) && !String(s.year).includes(q)) return false;
        if (rootFilter !== 'all' && s.rootFolderPath !== rootFilter) return false;
        const pct = s.statistics?.percentOfEpisodes ?? 0;
        const epFiles = s.statistics?.episodeFileCount ?? 0;
        const epTotal = s.statistics?.episodeCount ?? 0;
        const isComplete = epTotal > 0 ? epFiles >= epTotal : pct >= 100;
        if (filter === 'downloaded') return isComplete && epFiles > 0;
        if (filter === 'missing') return !isComplete;
        if (filter === 'monitored') return s.monitored;
        return true;
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [series, search, rootFilter, filter]);

  const stats = useMemo(() => {
    if (kind === 'movies') {
      const downloaded = movies.filter((m) => m.hasFile).length;
      const missing = movies.length - downloaded;
      const monitored = movies.filter((m) => m.monitored).length;
      return { total: movies.length, downloaded, missing, monitored };
    }
    const downloaded = series.filter((s) => {
      const files = s.statistics?.episodeFileCount ?? 0;
      const total = s.statistics?.episodeCount ?? 0;
      return total > 0 && files >= total;
    }).length;
    const missing = series.length - downloaded;
    const monitored = series.filter((s) => s.monitored).length;
    return { total: series.length, downloaded, missing, monitored };
  }, [kind, movies, series]);

  const handleSearchItem = async (itemKind: LibraryKind, id: number, title: string) => {
    const key = `${itemKind}-${id}`;
    setSearchingIds((prev) => new Set(prev).add(key));
    try {
      if (itemKind === 'movies') {
        await clients.radarr.searchMovie(id);
        toast.push(`Radarr search started`, { message: title, tone: 'success' });
      } else {
        await clients.sonarr.searchSeries(id);
        toast.push(`Sonarr search started`, { message: title, tone: 'success' });
      }
    } catch (err) {
      toast.push(`Search failed`, { message: formatError(err), tone: 'error' });
    } finally {
      setSearchingIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const handleSearchAllMissing = async () => {
    setGlobalSearching(true);
    try {
      if (kind === 'movies') {
        await clients.radarr.searchMissing();
        toast.push('Triggered MissingMoviesSearch in Radarr', { tone: 'success' });
      } else {
        await clients.sonarr.searchMissing();
        toast.push('Triggered MissingEpisodeSearch in Sonarr', { tone: 'success' });
      }
    } catch (err) {
      toast.push('Search all missing failed', { message: formatError(err), tone: 'error' });
    } finally {
      setGlobalSearching(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Library</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Track Radarr movies and Sonarr series, root folders, and trigger missing searches.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            disabled={!hasKey || globalSearching}
            onClick={() => void handleSearchAllMissing()}
            className="jc-btn-primary py-2 text-xs"
          >
            {globalSearching ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            Search All Missing
          </button>
          <button
            type="button"
            disabled={!hasKey || loading}
            onClick={() => void loadLibrary()}
            className="jc-btn-secondary py-2 px-3 text-xs"
            aria-label="Refresh library"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          </button>
        </div>
      </div>

      {/* Movies / Shows Switcher + Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
        <div className="md:col-span-5 flex p-1 rounded-2xl bg-surface-900 border border-slate-800/90">
          <button
            type="button"
            onClick={() => setKind('movies')}
            className={cn(
              'flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition',
              kind === 'movies'
                ? 'bg-violet-600/30 text-white border border-violet-500/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent',
            )}
          >
            <Film className="w-4 h-4" />
            Movies (Radarr)
          </button>
          <button
            type="button"
            onClick={() => setKind('shows')}
            className={cn(
              'flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition',
              kind === 'shows'
                ? 'bg-cyan-600/25 text-white border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent',
            )}
          >
            <Tv2 className="w-4 h-4" />
            Shows (Sonarr)
          </button>
        </div>

        <div className="md:col-span-7 grid grid-cols-3 gap-2.5">
          <div className="glass-card rounded-2xl px-3.5 py-2.5 flex flex-col justify-center">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Downloaded
            </span>
            <span className="text-lg font-bold text-emerald-300 font-mono">{stats.downloaded}</span>
          </div>
          <div className="glass-card rounded-2xl px-3.5 py-2.5 flex flex-col justify-center">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Missing
            </span>
            <span className="text-lg font-bold text-amber-300 font-mono">{stats.missing}</span>
          </div>
          <div className="glass-card rounded-2xl px-3.5 py-2.5 flex flex-col justify-center">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Monitored
            </span>
            <span className="text-lg font-bold text-violet-300 font-mono">{stats.monitored}</span>
          </div>
        </div>
      </div>

      {/* Missing API Key */}
      {!hasKey ? (
        <EmptyState
          icon={<KeyRound className="w-6 h-6 text-violet-400" />}
          title={`Connect ${kind === 'movies' ? 'Radarr' : 'Sonarr'} API key`}
          description={`Add your ${kind === 'movies' ? 'Radarr' : 'Sonarr'} API key in Settings to browse your library, check root folders, and trigger missing searches.`}
          action={
            <button type="button" onClick={onOpenSettings} className="jc-btn-primary">
              Open Settings
            </button>
          }
        />
      ) : (
        <>
          {/* Filter Bar */}
          <div className="flex flex-col lg:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Filter ${kind === 'movies' ? 'movies' : 'TV shows'}…`}
                className="jc-input pl-10 py-2 rounded-xl"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(['all', 'downloaded', 'missing', 'monitored'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={cn(
                    'rounded-xl px-3 py-2 text-xs font-medium border capitalize whitespace-nowrap transition shrink-0',
                    filter === f
                      ? 'bg-violet-600/25 text-white border-violet-500/45'
                      : 'bg-surface-900/75 text-slate-400 border-slate-800 hover:text-slate-200',
                  )}
                >
                  {f}
                </button>
              ))}

              {rootFolders.length > 0 && (
                <select
                  value={rootFilter}
                  onChange={(e) => setRootFilter(e.target.value)}
                  className="rounded-xl bg-surface-900/90 border border-slate-800 px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-violet-500/60"
                  aria-label="Filter by root folder"
                >
                  <option value="all">All roots ({rootFolders.length})</option>
                  {rootFolders.map((rf) => (
                    <option key={rf} value={rf}>
                      {rf}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-950/35 p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="text-sm text-rose-200 break-words">{error}</div>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="glass-card rounded-2xl p-3.5 h-28 animate-pulse" />
              ))}
            </div>
          ) : kind === 'movies' ? (
            filteredMovies.length === 0 ? (
              <EmptyState
                icon={<Film className="w-6 h-6" />}
                title="No movies match this filter"
                description="Try switching filters or clearing your search."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredMovies.map((movie) => {
                  const poster = getArrPosterUrl(movie.images);
                  const isSearching = searchingIds.has(`movies-${movie.id}`);
                  return (
                    <div
                      key={movie.id}
                      className="glass-card rounded-2xl p-3 flex gap-3 hover:border-slate-700 transition"
                    >
                      <div className="w-16 h-24 rounded-xl overflow-hidden bg-surface-950 border border-slate-800 shrink-0 flex items-center justify-center text-slate-600">
                        {poster ? (
                          <img src={poster} alt={movie.title} loading="lazy" className="w-full h-full object-cover" />
                        ) : (
                          <Film className="w-6 h-6" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-slate-100 line-clamp-1">
                              {movie.title}
                            </h3>
                            <span className="text-xs text-slate-500 shrink-0">{movie.year}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            {movie.hasFile ? (
                              <ToneBadge tone="emerald">
                                <CheckCircle2 className="w-3 h-3" />
                                Downloaded
                              </ToneBadge>
                            ) : (
                              <ToneBadge tone="amber">Missing</ToneBadge>
                            )}
                            <ToneBadge tone={movie.monitored ? 'violet' : 'slate'}>
                              {movie.monitored ? (
                                <Eye className="w-3 h-3" />
                              ) : (
                                <EyeOff className="w-3 h-3" />
                              )}
                              {movie.monitored ? 'Monitored' : 'Unmonitored'}
                            </ToneBadge>
                            {movie.sizeOnDisk ? (
                              <span className="text-[11px] font-mono text-slate-400">
                                {formatBytes(movie.sizeOnDisk)}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span
                            title={movie.rootFolderPath}
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 truncate max-w-[55%]"
                          >
                            <FolderOpen className="w-3 h-3 shrink-0 text-slate-500" />
                            <span className="truncate">{folderBasename(movie.rootFolderPath)}</span>
                          </span>

                          <button
                            type="button"
                            disabled={isSearching}
                            onClick={() => void handleSearchItem('movies', movie.id, movie.title)}
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition shrink-0',
                              movie.hasFile
                                ? 'bg-surface-800 border-slate-700 text-slate-300 hover:text-white'
                                : 'bg-violet-600/25 border-violet-500/40 text-violet-200 hover:bg-violet-600/35',
                            )}
                          >
                            {isSearching ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Search className="w-3 h-3" />
                            )}
                            {movie.hasFile ? 'Re-search' : 'Search Missing'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredSeries.length === 0 ? (
            <EmptyState
              icon={<Tv2 className="w-6 h-6" />}
              title="No TV shows match this filter"
              description="Try switching filters or clearing your search."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredSeries.map((show) => {
                const poster = getArrPosterUrl(show.images);
                const files = show.statistics?.episodeFileCount ?? 0;
                const total = show.statistics?.episodeCount ?? 0;
                const pct =
                  show.statistics?.percentOfEpisodes ??
                  (total > 0 ? (files / total) * 100 : 0);
                const isComplete = total > 0 && files >= total;
                const isSearching = searchingIds.has(`shows-${show.id}`);

                return (
                  <div
                    key={show.id}
                    className="glass-card rounded-2xl p-3 flex gap-3 hover:border-slate-700 transition"
                  >
                    <div className="w-16 h-24 rounded-xl overflow-hidden bg-surface-950 border border-slate-800 shrink-0 flex items-center justify-center text-slate-600">
                      {poster ? (
                        <img src={poster} alt={show.title} loading="lazy" className="w-full h-full object-cover" />
                      ) : (
                        <Tv2 className="w-6 h-6" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-100 line-clamp-1">
                            {show.title}
                          </h3>
                          <span className="text-xs text-slate-500 shrink-0">{show.year}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {isComplete ? (
                            <ToneBadge tone="emerald">Complete</ToneBadge>
                          ) : (
                            <ToneBadge tone="amber">
                              {files}/{total || '?'} eps
                            </ToneBadge>
                          )}
                          <ToneBadge tone={show.monitored ? 'violet' : 'slate'}>
                            {show.monitored ? 'Monitored' : 'Paused'}
                          </ToneBadge>
                        </div>
                        <div className="h-1.5 rounded-full bg-surface-950 overflow-hidden mt-2">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              isComplete ? 'bg-emerald-400' : 'bg-gradient-to-r from-violet-500 to-cyan-400',
                            )}
                            style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span
                          title={show.rootFolderPath}
                          className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 truncate max-w-[55%]"
                        >
                          <FolderOpen className="w-3 h-3 shrink-0 text-slate-500" />
                          <span className="truncate">{folderBasename(show.rootFolderPath)}</span>
                        </span>

                        <button
                          type="button"
                          disabled={isSearching}
                          onClick={() => void handleSearchItem('shows', show.id, show.title)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition shrink-0',
                            isComplete
                              ? 'bg-surface-800 border-slate-700 text-slate-300 hover:text-white'
                              : 'bg-cyan-600/20 border-cyan-500/40 text-cyan-200 hover:bg-cyan-600/30',
                          )}
                        >
                          {isSearching ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Search className="w-3 h-3" />
                          )}
                          Search Missing
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
