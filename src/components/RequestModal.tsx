import React, { useState } from 'react';
import { Film, Loader2, Plus, Sparkles, Star, Tv2, X } from 'lucide-react';
import type { SeerrMediaResult } from '../types/api';
import { getTmdbPosterUrl } from '../lib/clients';
import { getMediaTitle, getMediaType, getMediaYear, getSeerrMediaBadge } from './format';
import { MediaStatusBadge } from './StatusPill';

interface RequestModalProps {
  item: SeerrMediaResult;
  defaultAutoSearch: boolean;
  requesting: boolean;
  onClose: () => void;
  onConfirmRequest: (
    item: SeerrMediaResult,
    options: { is4k: boolean; autoSearch: boolean },
  ) => void;
}

export const RequestModal: React.FC<RequestModalProps> = ({
  item,
  defaultAutoSearch,
  requesting,
  onClose,
  onConfirmRequest,
}) => {
  const [autoSearch, setAutoSearch] = useState(defaultAutoSearch);
  const [is4k, setIs4k] = useState(false);

  const title = getMediaTitle(item);
  const year = getMediaYear(item);
  const mediaType = getMediaType(item);
  const badge = getSeerrMediaBadge(item);
  const posterUrl = getTmdbPosterUrl(item.posterPath, 'w500');
  const backdropUrl = getTmdbPosterUrl(item.backdropPath, 'w500');
  const canRequest = badge.kind === 'not_requested' || badge.kind === 'partial';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-surface-900 border border-slate-700/80 overflow-hidden shadow-2xl animate-fade-up max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-36 sm:h-44 bg-surface-950 shrink-0">
          {backdropUrl ? (
            <img
              src={backdropUrl}
              alt=""
              className="w-full h-full object-cover opacity-55"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-violet-900/40 via-surface-900 to-blue-900/40" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-surface-900 via-surface-900/40 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="absolute top-3 right-3 p-2 rounded-full bg-black/55 text-slate-200 hover:bg-black/80 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pb-6 -mt-14 relative flex-1 overflow-y-auto space-y-4">
          <div className="flex gap-4 items-end">
            <div className="w-24 sm:w-28 aspect-[2/3] rounded-2xl overflow-hidden border border-slate-700/80 shadow-xl bg-surface-950 shrink-0">
              {posterUrl ? (
                <img src={posterUrl} alt={title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-600">
                  {mediaType === 'tv' ? <Tv2 className="w-8 h-8" /> : <Film className="w-8 h-8" />}
                </div>
              )}
            </div>
            <div className="min-w-0 pb-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <MediaStatusBadge kind={badge.kind} label={badge.label} />
                <span className="text-[11px] uppercase font-bold tracking-wider text-slate-400">
                  {mediaType === 'tv' ? 'TV Series' : 'Movie'}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-white leading-tight">{title}</h2>
              <div className="flex items-center gap-3 text-xs text-slate-400">
                {year && <span>{year}</span>}
                {typeof item.voteAverage === 'number' && item.voteAverage > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {item.voteAverage.toFixed(1)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            {item.overview || 'No overview available for this title.'}
          </p>

          {canRequest && (
            <div className="rounded-2xl bg-surface-950/75 border border-slate-800/90 p-3.5 space-y-3">
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-slate-100 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                    Auto-trigger {mediaType === 'tv' ? 'Sonarr' : 'Radarr'} search
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Starts searching immediately after Seerr approves so items don&apos;t sit stuck on Requested.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={autoSearch}
                  onChange={(e) => setAutoSearch(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-violet-500 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 pt-2.5 border-t border-slate-800/80 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-slate-100">Request 4K quality</div>
                  <p className="text-xs text-slate-400">Uses your 4K profile if configured in Seerr.</p>
                </div>
                <input
                  type="checkbox"
                  checked={is4k}
                  onChange={(e) => setIs4k(e.target.checked)}
                  className="h-4 w-4 accent-violet-500 rounded cursor-pointer"
                />
              </label>
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button type="button" onClick={onClose} className="jc-btn-secondary flex-1">
              Close
            </button>
            {canRequest && (
              <button
                type="button"
                disabled={requesting}
                onClick={() => onConfirmRequest(item, { is4k, autoSearch })}
                className="jc-btn-primary flex-[2]"
              >
                {requesting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Requesting…
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    {mediaType === 'tv' ? 'Request All Seasons' : 'Request Movie'}
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
