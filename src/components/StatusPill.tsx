import React from 'react';
import { cn, type MediaBadgeKind } from './format';

export const MediaStatusBadge: React.FC<{
  kind: MediaBadgeKind | 'error';
  label: string;
  className?: string;
}> = ({ kind, label, className }) => {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide border whitespace-nowrap',
        kind === 'available' && 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
        kind === 'partial' && 'bg-teal-500/15 text-teal-300 border-teal-500/35',
        kind === 'downloading' && 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
        kind === 'requested' && 'bg-amber-500/15 text-amber-300 border-amber-500/35',
        kind === 'error' && 'bg-rose-500/15 text-rose-300 border-rose-500/35',
        kind === 'not_requested' && 'bg-slate-800/90 text-slate-300 border-slate-700/80',
        className,
      )}
    >
      <span
        className={cn(
          'w-1.5 h-1.5 rounded-full',
          kind === 'available' && 'bg-emerald-400',
          kind === 'partial' && 'bg-teal-400',
          kind === 'downloading' && 'bg-cyan-400 animate-pulse',
          kind === 'requested' && 'bg-amber-400',
          kind === 'error' && 'bg-rose-400',
          kind === 'not_requested' && 'bg-slate-500',
        )}
      />
      {label}
    </span>
  );
};

export const ToneBadge: React.FC<{
  tone: 'cyan' | 'emerald' | 'amber' | 'rose' | 'violet' | 'slate';
  children: React.ReactNode;
  className?: string;
}> = ({ tone, children, className }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border whitespace-nowrap',
      tone === 'cyan' && 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
      tone === 'emerald' && 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      tone === 'amber' && 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      tone === 'rose' && 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      tone === 'violet' && 'bg-violet-500/15 text-violet-300 border-violet-500/30',
      tone === 'slate' && 'bg-slate-800/80 text-slate-300 border-slate-700/70',
      className,
    )}
  >
    {children}
  </span>
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="glass-card rounded-2xl p-8 text-center flex flex-col items-center justify-center gap-3">
    <div className="w-12 h-12 rounded-2xl bg-slate-800/90 border border-slate-700/70 flex items-center justify-center text-slate-400">
      {icon}
    </div>
    <div>
      <h3 className="text-base font-semibold text-slate-100">{title}</h3>
      <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">{description}</p>
    </div>
    {action && <div className="mt-1">{action}</div>}
  </div>
);

export const SkeletonCards: React.FC<{ count?: number }> = ({ count = 10 }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3.5 sm:gap-4">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="glass-card rounded-2xl overflow-hidden animate-pulse">
        <div className="aspect-[2/3] bg-slate-800/70" />
        <div className="p-3 space-y-2">
          <div className="h-3.5 bg-slate-800 rounded w-4/5" />
          <div className="h-3 bg-slate-800/80 rounded w-2/5" />
          <div className="h-8 bg-slate-800/70 rounded-xl w-full mt-2" />
        </div>
      </div>
    ))}
  </div>
);
