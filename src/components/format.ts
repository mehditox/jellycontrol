import { SeerrMediaStatus, type SeerrMediaResult } from '../types/api';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function formatBytes(bytes: number | undefined | null, decimals = 1): string {
  if (bytes === undefined || bytes === null || !Number.isFinite(bytes) || bytes < 0) {
    return '—';
  }
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  const value = bytes / Math.pow(k, i);
  return `${value.toFixed(i === 0 ? 0 : decimals)} ${sizes[i]}`;
}

export function formatSpeed(bytesPerSec: number | undefined | null): string {
  if (bytesPerSec === undefined || bytesPerSec === null || !Number.isFinite(bytesPerSec)) {
    return '0 B/s';
  }
  return `${formatBytes(Math.max(0, bytesPerSec))}/s`;
}

export function formatEta(seconds: number | undefined | null): string {
  if (seconds === undefined || seconds === null || seconds < 0 || seconds >= 8640000) {
    return '∞';
  }
  if (seconds === 0) return 'Done';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h >= 24) {
    const d = Math.floor(h / 24);
    const remH = h % 24;
    return `${d}d ${remH}h`;
  }
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatRelativeTime(iso: string | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString();
}

export type MediaBadgeKind =
  | 'available'
  | 'partial'
  | 'downloading'
  | 'requested'
  | 'not_requested';

export function getSeerrMediaBadge(item: SeerrMediaResult): {
  kind: MediaBadgeKind;
  label: string;
} {
  const status = item.mediaInfo?.status;
  switch (status) {
    case SeerrMediaStatus.AVAILABLE:
      return { kind: 'available', label: 'Available' };
    case SeerrMediaStatus.PARTIALLY_AVAILABLE:
      return { kind: 'partial', label: 'Partial' };
    case SeerrMediaStatus.PROCESSING:
      return { kind: 'downloading', label: 'Downloading' };
    case SeerrMediaStatus.PENDING:
      return { kind: 'requested', label: 'Requested' };
    default:
      return { kind: 'not_requested', label: 'Not Requested' };
  }
}

export function getSeerrRequestStatusLabel(status: number): {
  kind: MediaBadgeKind | 'error';
  label: string;
} {
  // Seerr request status: 1=PENDING, 2=APPROVED, 3=DECLINED, 4=FAILED, 5=COMPLETED
  switch (status) {
    case 5:
      return { kind: 'available', label: 'Completed' };
    case 2:
      return { kind: 'downloading', label: 'Approved' };
    case 1:
      return { kind: 'requested', label: 'Pending' };
    case 3:
      return { kind: 'error', label: 'Declined' };
    case 4:
      return { kind: 'error', label: 'Failed' };
    default:
      return { kind: 'not_requested', label: `Status ${status}` };
  }
}

export function getMediaTitle(item: SeerrMediaResult): string {
  return item.title || item.name || item.originalTitle || item.originalName || 'Untitled';
}

export function getMediaYear(item: SeerrMediaResult): string {
  const raw = item.releaseDate || item.firstAirDate;
  if (!raw) return '';
  return raw.slice(0, 4);
}

export function getMediaType(item: SeerrMediaResult): 'movie' | 'tv' {
  if (item.mediaType === 'tv') return 'tv';
  if (item.mediaType === 'movie') return 'movie';
  return item.firstAirDate && !item.releaseDate ? 'tv' : 'movie';
}

export function isQbtPaused(state: string): boolean {
  const s = state.toLowerCase();
  return s.includes('paused') || s.includes('stopped');
}

export function isQbtDownloading(state: string): boolean {
  const s = state.toLowerCase();
  return (
    s === 'downloading' ||
    s === 'forceddl' ||
    s === 'metadl' ||
    s === 'stalleddl' ||
    s === 'allocating' ||
    s === 'queueddl' ||
    s === 'checkingdl'
  );
}

export function isQbtSeeding(state: string): boolean {
  const s = state.toLowerCase();
  return s === 'uploading' || s === 'forcedup' || s === 'stalledup' || s === 'queuedup' || s === 'checkingup';
}

export function isQbtErrored(state: string): boolean {
  const s = state.toLowerCase();
  return s.includes('error') || s.includes('missingfiles');
}

export function getQbtStateLabel(state: string): { label: string; tone: 'cyan' | 'emerald' | 'amber' | 'rose' | 'slate' } {
  const s = state.toLowerCase();
  if (s.includes('error') || s.includes('missingfiles')) return { label: 'Error', tone: 'rose' };
  if (s === 'downloading' || s === 'forceddl') return { label: 'Downloading', tone: 'cyan' };
  if (s === 'metadl') return { label: 'Metadata', tone: 'cyan' };
  if (s === 'stalleddl') return { label: 'Stalled DL', tone: 'amber' };
  if (s === 'queueddl' || s === 'allocating') return { label: 'Queued', tone: 'slate' };
  if (s.includes('paused') || s.includes('stopped')) return { label: 'Paused', tone: 'amber' };
  if (s === 'uploading' || s === 'forcedup') return { label: 'Seeding', tone: 'emerald' };
  if (s === 'stalledup' || s === 'queuedup') return { label: 'Complete', tone: 'emerald' };
  if (s.includes('checking')) return { label: 'Checking', tone: 'slate' };
  if (s === 'moving') return { label: 'Moving', tone: 'cyan' };
  return { label: state || 'Unknown', tone: 'slate' };
}

export function formatError(err: unknown): string {
  if (err instanceof Error) {
    if (err.message.toLowerCase().includes('failed to fetch')) {
      return 'Network unreachable (check Tailscale/LAN host, port, or CORS/proxy).';
    }
    return err.message;
  }
  return String(err);
}

export function folderBasename(fullPath: string | undefined): string {
  if (!fullPath) return 'Unknown root';
  const cleaned = fullPath.replace(/[/\\]+$/, '');
  const parts = cleaned.split(/[/\\]/);
  return parts[parts.length - 1] || fullPath;
}
