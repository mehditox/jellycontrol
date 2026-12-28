import React from 'react';
import {
  Compass,
  HardDrive,
  Library,
  ListVideo,
  RefreshCw,
  Settings,
  Tv,
  Wifi,
} from 'lucide-react';
import type { ConnectionMode, ServiceHealth } from '../types/api';
import { cn } from './format';

export type NavTab = 'discover' | 'queue' | 'library' | 'system' | 'settings';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  mode: ConnectionMode;
  mediaHost: string;
  healthList: ServiceHealth[];
  queueCount?: number;
  onGlobalRefresh?: () => void;
  refreshing?: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'discover', label: 'Discover', shortLabel: 'Discover', icon: Compass },
  { id: 'queue', label: 'Requests & Queue', shortLabel: 'Queue', icon: ListVideo },
  { id: 'library', label: 'Library', shortLabel: 'Library', icon: Library },
  { id: 'system', label: 'System & Drive', shortLabel: 'System', icon: HardDrive },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  mode,
  mediaHost,
  healthList,
  queueCount,
  onGlobalRefresh,
  refreshing,
  children,
}) => {
  const onlineCount = healthList.filter((h) => h.ok).length;
  const totalChecked = healthList.length;

  const modeBadgeLabel =
    mode === 'tailscale' ? 'Tailscale' : mode === 'lan' ? 'LAN' : 'Custom';

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 glass-panel border-r border-slate-800/80 z-30">
        <div className="px-5 pt-6 pb-5 border-b border-slate-800/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 via-purple-600 to-blue-600 flex items-center justify-center shadow-lg shadow-violet-900/40 shrink-0">
              <Tv className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold tracking-tight text-white truncate">
                JellyControl
              </h1>
              <p className="text-[11px] text-slate-400 truncate">Homelab Media Hub</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            className="mt-4 w-full flex items-center justify-between gap-2 rounded-xl bg-surface-950/80 border border-slate-800/90 px-3 py-2 text-left hover:border-violet-500/50 transition group"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Wifi
                className={cn(
                  'w-3.5 h-3.5 shrink-0',
                  mode === 'tailscale'
                    ? 'text-violet-400'
                    : mode === 'lan'
                      ? 'text-emerald-400'
                      : 'text-cyan-400',
                )}
              />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-200 leading-tight">
                  {modeBadgeLabel}
                </div>
                <div className="text-[10px] font-mono text-slate-500 truncate">
                  {mediaHost}
                </div>
              </div>
            </div>
            <span className="text-[10px] text-slate-500 group-hover:text-violet-300 transition">
              Switch
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition relative',
                  active
                    ? 'bg-gradient-to-r from-violet-600/25 to-blue-600/15 text-white border border-violet-500/30 shadow-inner'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent',
                )}
              >
                <Icon
                  className={cn(
                    'w-[18px] h-[18px] shrink-0',
                    active ? 'text-violet-400' : 'text-slate-400',
                  )}
                />
                <span className="truncate flex-1 text-left">{item.label}</span>
                {item.id === 'queue' && typeof queueCount === 'number' && queueCount > 0 && (
                  <span className="rounded-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[10px] font-semibold px-2 py-0.5">
                    {queueCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/70 space-y-3">
          <button
            type="button"
            onClick={() => onSelectTab('system')}
            className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 transition"
          >
            <span>Services</span>
            <span className="font-mono text-[11px]">
              {totalChecked > 0 ? `${onlineCount}/${totalChecked} online` : 'Not checked'}
            </span>
          </button>
          <div className="flex items-center gap-1.5">
            {(['seerr', 'radarr', 'sonarr', 'qbt', 'jellyfin', 'gdrive'] as const).map(
              (svc) => {
                const health = healthList.find((h) => h.service === svc);
                return (
                  <button
                    key={svc}
                    type="button"
                    onClick={() => onSelectTab('system')}
                    title={health ? `${health.label}: ${health.message}` : `${svc}: unchecked`}
                    className={cn(
                      'flex-1 h-2 rounded-full transition',
                      !health && 'bg-slate-700/80',
                      health?.ok && 'bg-emerald-400/90 shadow-[0_0_8px_rgba(52,211,153,0.45)]',
                      health && !health.ok && 'bg-rose-500/85',
                    )}
                  />
                );
              },
            )}
          </div>
          {onGlobalRefresh && (
            <button
              type="button"
              onClick={onGlobalRefresh}
              disabled={refreshing}
              className="w-full jc-btn-secondary py-1.5 text-xs"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', refreshing && 'animate-spin')} />
              {refreshing ? 'Checking…' : 'Check Services'}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 glass-panel border-b border-slate-800/80 safe-top">
        <div className="px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-blue-600 flex items-center justify-center shadow-md shadow-violet-900/40 shrink-0">
              <Tv className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white leading-none truncate">
                JellyControl
              </div>
              <div className="text-[10px] font-mono text-slate-400 leading-tight mt-0.5 truncate">
                {modeBadgeLabel} • {mediaHost}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {totalChecked > 0 && (
              <button
                type="button"
                onClick={() => onSelectTab('system')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold border',
                  onlineCount === totalChecked
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : onlineCount > 0
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/35',
                )}
              >
                <span
                  className={cn(
                    'w-1.5 h-1.5 rounded-full',
                    onlineCount === totalChecked
                      ? 'bg-emerald-400'
                      : onlineCount > 0
                        ? 'bg-amber-400'
                        : 'bg-rose-400',
                  )}
                />
                {onlineCount}/{totalChecked}
              </button>
            )}
            {onGlobalRefresh && (
              <button
                type="button"
                onClick={onGlobalRefresh}
                disabled={refreshing}
                aria-label="Check services"
                className="p-2 rounded-xl bg-surface-800/90 border border-slate-700/70 text-slate-300 active:scale-95 transition"
              >
                <RefreshCw className={cn('w-4 h-4', refreshing && 'animate-spin')} />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-8 min-w-0">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-panel border-t border-slate-800/80 safe-bottom"
        aria-label="Primary navigation"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-0.5 rounded-xl mx-0.5 my-1 transition',
                  active ? 'text-violet-300 bg-violet-500/15' : 'text-slate-400 active:text-slate-200',
                )}
              >
                <div className="relative">
                  <Icon className={cn('w-5 h-5', active && 'text-violet-400')} />
                  {item.id === 'queue' && typeof queueCount === 'number' && queueCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-cyan-500 text-slate-950 text-[9px] font-bold flex items-center justify-center">
                      {queueCount > 99 ? '99+' : queueCount}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium leading-none mt-0.5">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
