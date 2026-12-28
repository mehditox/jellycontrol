import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Compass,
  Film,
  Flame,
  KeyRound,
  RefreshCw,
  Search,
  Sparkles,
  Tv2,
  X,
} from 'lucide-react';
import type { JellyControlClients } from '../lib/clients';
import type { SeerrMediaResult, ServerConnectionConfig } from '../types/api';
import { SeerrMediaStatus } from '../types/api';
import { PosterCard } from '../components/PosterCard';
import { RequestModal } from '../components/RequestModal';
import { EmptyState, SkeletonCards } from '../components/StatusPill';
import { useToast } from '../components/Toast';
import { cn, formatError, getMediaTitle, getMediaType } from '../components/format';

type FeedTab = 'trending' | 'movies' | 'tv';

interface DiscoverPageProps {
  config: ServerConnectionConfig;
  clients: JellyControlClients;
  onToggleAutoSearch: (next: boolean) => void;
  onOpenSettings: () => void;
}

export const DiscoverPage: React.FC<DiscoverPageProps> = ({
  config,
  clients,
  onToggleAutoSearch,
  onOpenSettings,
}) => {
  const toast = useToast();
  const [feed, setFeed] = useState<FeedTab>('trending');
  const [query, setQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [items, setItems] = useState<SeerrMediaResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestingIds, setRequestingIds] = useState<Set<number>>(new Set());
  const [selectedItem, setSelectedItem] = useState<SeerrMediaResult | null>(null);

  const hasSeerrKey = Boolean(config.apiKeys.seerrKey);

  const fetchFeed = useCallback(
    async (searchText: string, activeFeed: FeedTab) => {
      setLoading(true);
      setError(null);
      try {
        const res = searchText.trim()
          ? await clients.seerr.search(searchText.trim(), 1)
          : activeFeed === 'movies'
            ? await clients.seerr.discoverMovies(1)
            : activeFeed === 'tv'
              ? await clients.seerr.discoverTv(1)
              : await clients.seerr.trending(1);

        const filtered = (res.results ?? []).filter(
          (entry) => entry.mediaType !== 'person',
        );
        setItems(filtered);
      } catch (err) {
        setItems([]);
        setError(formatError(err));
      } finally {
        setLoading(false);
      }
    },
    [clients],
  );

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActiveQuery(query.trim());
    }, 380);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!hasSeerrKey) {
      setLoading(false);
      setItems([]);
      setError(null);
      return;
    }
    void fetchFeed(activeQuery, feed);
  }, [activeQuery, feed, fetchFeed, hasSeerrKey]);

  const handleRequest = async (
    item: SeerrMediaResult,
    options?: { is4k?: boolean; autoSearch?: boolean },
  ) => {
    const mediaType = getMediaType(item);
    const title = getMediaTitle(item);
    const autoSearch = options?.autoSearch ?? config.autoSearchOnRequest;

    setRequestingIds((prev) => new Set(prev).add(item.id));
    try {
      const result = await clients.requestWithAutoSearch(
        {
          mediaType,
          mediaId: item.id,
          is4k: options?.is4k ?? false,
          seasons: mediaType === 'tv' ? 'all' : undefined,
        },
        autoSearch,
      );

      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                mediaInfo: {
                  ...entry.mediaInfo,
                  status: result.autoSearchTriggered
                    ? SeerrMediaStatus.PROCESSING
                    : SeerrMediaStatus.PENDING,
                },
              }
            : entry,
        ),
      );
      setSelectedItem(null);

      toast.push(`Requested "${title}"`, {
        message: result.autoSearchMessage,
        tone: result.autoSearchTriggered ? 'success' : 'info',
        durationMs: 5200,
      });
    } catch (err) {
      toast.push(`Failed to request "${title}"`, {
        message: formatError(err),
        tone: 'error',
      });
    } finally {
      setRequestingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Discover &amp; Request</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Search Seerr and 1-tap request directly into Radarr / Sonarr.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onToggleAutoSearch(!config.autoSearchOnRequest)}
          className={cn(
            'self-start sm:self-auto inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition',
            config.autoSearchOnRequest
              ? 'bg-violet-500/20 text-violet-200 border-violet-500/45 shadow-sm shadow-violet-900/30'
              : 'bg-surface-850 text-slate-400 border-slate-700/80 hover:text-slate-200',
          )}
          title="Automatically trigger Radarr/Sonarr search after requesting via Seerr"
        >
          <Sparkles
            className={cn(
              'w-3.5 h-3.5',
              config.autoSearchOnRequest ? 'text-violet-300' : 'text-slate-500',
            )}
          />
          Auto-Search: {config.autoSearchOnRequest ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Search & Feed Bar */}
      <div className="flex flex-col md:flex-row gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveQuery(query.trim());
          }}
          className="relative flex-1"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies, TV shows, anime…"
            className="jc-input pl-10 pr-10 py-3 rounded-2xl bg-surface-900/90"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setActiveQuery('');
              }}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </form>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap sm:flex-nowrap">
          {(
            [
              { id: 'trending', label: 'Trending', icon: Flame },
              { id: 'movies', label: 'Movies', icon: Film },
              { id: 'tv', label: 'TV Shows', icon: Tv2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = feed === tab.id && !activeQuery;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveQuery('');
                  setFeed(tab.id);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium border whitespace-nowrap transition shrink-0',
                  active
                    ? 'bg-violet-600/25 text-white border-violet-500/45'
                    : 'bg-surface-900/75 text-slate-400 border-slate-800 hover:text-slate-100 hover:border-slate-700',
                )}
              >
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {tab.label}
              </button>
            );
          })}

          <button
            type="button"
            disabled={loading || !hasSeerrKey}
            onClick={() => void fetchFeed(activeQuery, feed)}
            className="jc-btn-secondary py-2 sm:py-2.5 px-2.5 sm:px-3 rounded-xl shrink-0 ml-auto sm:ml-0"
            aria-label="Refresh discover feed"
          >
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </button>
        </div>
      </div>

      {/* Missing API Key Banner */}
      {!hasSeerrKey && (
        <EmptyState
          icon={<KeyRound className="w-6 h-6 text-violet-400" />}
          title="Connect Seerr API key to discover & request"
          description={`Enter your Seerr API key in Settings to browse trending titles on ${config.hosts.mediaHost}:${config.ports.seerr} and send 1-tap requests. Keys are saved locally on this device only.`}
          action={
            <button type="button" onClick={onOpenSettings} className="jc-btn-primary">
              Open Settings
            </button>
          }
        />
      )}

      {/* Error State */}
      {hasSeerrKey && error && !loading && (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-950/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-rose-100">Unable to reach Seerr</p>
              <p className="text-xs text-rose-200/80 mt-0.5 break-words">{error}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchFeed(activeQuery, feed)}
              className="jc-btn-secondary py-1.5 text-xs"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="jc-btn-primary py-1.5 text-xs"
            >
              Check Host
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {hasSeerrKey && loading && <SkeletonCards count={12} />}

      {/* Results Grid */}
      {hasSeerrKey && !loading && !error && items.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              {activeQuery
                ? `Search results for "${activeQuery}" (${items.length})`
                : feed === 'movies'
                  ? 'Popular Movies'
                  : feed === 'tv'
                    ? 'Popular TV Shows'
                    : 'Trending Now'}
            </span>
            {(!config.apiKeys.radarrKey || !config.apiKeys.sonarrKey) &&
              config.autoSearchOnRequest && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-amber-300/90 hover:text-amber-200 underline underline-offset-2"
                >
                  Add Radarr/Sonarr keys for auto-search
                </button>
              )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3.5 sm:gap-4">
            {items.map((item) => (
              <PosterCard
                key={`${getMediaType(item)}-${item.id}`}
                item={item}
                requesting={requestingIds.has(item.id)}
                onQuickRequest={(entry) => void handleRequest(entry)}
                onOpenDetails={(entry) => setSelectedItem(entry)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Empty Search */}
      {hasSeerrKey && !loading && !error && items.length === 0 && (
        <EmptyState
          icon={<Compass className="w-6 h-6" />}
          title="No titles found"
          description={
            activeQuery
              ? `No movies or TV shows matched "${activeQuery}". Try another keyword.`
              : 'Seerr returned an empty discover feed.'
          }
        />
      )}

      {selectedItem && (
        <RequestModal
          item={selectedItem}
          defaultAutoSearch={config.autoSearchOnRequest}
          requesting={requestingIds.has(selectedItem.id)}
          onClose={() => setSelectedItem(null)}
          onConfirmRequest={(item, opts) => void handleRequest(item, opts)}
        />
      )}
    </div>
  );
};
