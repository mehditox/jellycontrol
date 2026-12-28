import React, { useState } from 'react';
import { Check, Clock, Download, Film, Loader2, Plus, Star, Tv2 } from 'lucide-react';
import type { SeerrMediaResult } from '../types/api';
import { getTmdbPosterUrl } from '../lib/clients';
import { cn, getMediaTitle, getMediaType, getMediaYear, getSeerrMediaBadge } from './format';
import { MediaStatusBadge } from './StatusPill';

interface PosterCardProps {
  item: SeerrMediaResult;
  requesting?: boolean;
  onQuickRequest: (item: SeerrMediaResult) => void;
  onOpenDetails: (item: SeerrMediaResult) => void;
}

export const PosterCard: React.FC<PosterCardProps> = ({
  item,
  requesting,
  onQuickRequest,
  onOpenDetails,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const title = getMediaTitle(item);
  const year = getMediaYear(item);
  const mediaType = getMediaType(item);
  const badge = getSeerrMediaBadge(item);
  const posterUrl = getTmdbPosterUrl(item.posterPath, 'w342');
  const canRequest = badge.kind === 'not_requested' || badge.kind === 'partial';

  return (
    <article className="glass-card rounded-2xl overflow-hidden flex flex-col group hover:border-violet-500/40 transition-all duration-200 hover:-translate-y-0.5 shadow-lg shadow-black/25">
      <button
        type="button"
        onClick={() => onOpenDetails(item)}
        className="relative aspect-[2/3] w-full bg-surface-950 overflow-hidden text-left focus:outline-none"
      >
        {posterUrl && !imgFailed ? (
          <img
            src={posterUrl}
            alt={title}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-600 bg-gradient-to-br from-surface-850 to-surface-950 p-3">
            {mediaType === 'tv' ? (
              <Tv2 className="w-9 h-9 opacity-60" />
            ) : (
              <Film className="w-9 h-9 opacity-60" />
            )}
            <span className="text-[11px] text-center text-slate-500 line-clamp-2">{title}</span>
          </div>
        )}

        {/* Top gradient for legible pills */}
        <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/75 via-black/30 to-transparent pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-surface-950 via-surface-950/60 to-transparent pointer-events-none" />

        <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1.5">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md border',
              mediaType === 'tv'
                ? 'bg-blue-950/75 text-blue-200 border-blue-400/30'
                : 'bg-violet-950/75 text-violet-200 border-violet-400/30',
            )}
          >
            {mediaType === 'tv' ? 'TV' : 'Movie'}
          </span>

          {typeof item.voteAverage === 'number' && item.voteAverage > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded-md bg-black/70 backdrop-blur-md border border-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
              {item.voteAverage.toFixed(1)}
            </span>
          )}
        </div>

        <div className="absolute bottom-2 left-2 right-2">
          <MediaStatusBadge kind={badge.kind} label={badge.label} />
        </div>
      </button>

      <div className="p-3 flex flex-col flex-1 gap-2">
        <button
          type="button"
          onClick={() => onOpenDetails(item)}
          className="text-left focus:outline-none"
        >
          <h3 className="text-sm font-semibold text-slate-100 leading-snug line-clamp-1 group-hover:text-violet-200 transition">
            {title}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">{year || 'Unknown year'}</p>
        </button>

        <div className="mt-auto pt-1">
          {canRequest ? (
            <button
              type="button"
              disabled={requesting}
              onClick={() => onQuickRequest(item)}
              className="w-full jc-btn-primary py-1.5 px-3 text-xs rounded-xl"
            >
              {requesting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Requesting…
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  {badge.kind === 'partial' ? 'Request More' : 'Request'}
                </>
              )}
            </button>
          ) : badge.kind === 'available' ? (
            <button
              type="button"
              onClick={() => onOpenDetails(item)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 py-1.5 px-3 text-xs font-medium text-emerald-300"
            >
              <Check className="w-3.5 h-3.5" />
              In Library
            </button>
          ) : badge.kind === 'downloading' ? (
            <button
              type="button"
              onClick={() => onOpenDetails(item)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 py-1.5 px-3 text-xs font-medium text-cyan-300"
            >
              <Download className="w-3.5 h-3.5" />
              Downloading
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenDetails(item)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 py-1.5 px-3 text-xs font-medium text-amber-300"
            >
              <Clock className="w-3.5 h-3.5" />
              Requested
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
