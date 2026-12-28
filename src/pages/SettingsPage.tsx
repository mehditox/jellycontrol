import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Loader2,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  Sparkles,
  Wifi,
  XCircle,
} from 'lucide-react';
import {
  applyModePreset,
  DEFAULT_CONFIG,
  HOST_PRESETS,
  SERVICE_LABELS,
} from '../lib/storage';
import { detectRuntime } from '../lib/transport';
import { testService } from '../lib/clients';
import type {
  ConnectionMode,
  ServerConnectionConfig,
  ServiceHealth,
  ServiceName,
} from '../types/api';
import { useToast } from '../components/Toast';
import { cn } from '../components/format';

const ALL_SERVICES: ServiceName[] = ['seerr', 'radarr', 'sonarr', 'qbt', 'jellyfin', 'gdrive'];

interface SettingsPageProps {
  config: ServerConnectionConfig;
  healthList: ServiceHealth[];
  onSaveConfig: (next: ServerConnectionConfig) => void;
  onUpdateHealth: (health: ServiceHealth) => void;
  onTestAll: (overrideConfig?: ServerConnectionConfig) => Promise<void>;
  testingAll: boolean;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  config,
  healthList,
  onSaveConfig,
  onUpdateHealth,
  onTestAll,
  testingAll,
}) => {
  const toast = useToast();
  const runtime = detectRuntime();
  const [draft, setDraft] = useState<ServerConnectionConfig>(config);
  const [revealKeys, setRevealKeys] = useState(false);
  const [testingSvc, setTestingSvc] = useState<ServiceName | null>(null);
  const [localHealth, setLocalHealth] = useState<Record<string, ServiceHealth>>({});

  useEffect(() => {
    setDraft(config);
  }, [config]);

  useEffect(() => {
    const map: Record<string, ServiceHealth> = {};
    for (const h of healthList) map[h.service] = h;
    setLocalHealth(map);
  }, [healthList]);

  const handleModeSwitch = (mode: ConnectionMode) => {
    setDraft((prev) => applyModePreset(prev, mode));
  };

  const handleSave = () => {
    onSaveConfig(draft);
    toast.push('Settings saved locally', {
      message: `${draft.mode.toUpperCase()} • ${draft.hosts.mediaHost}`,
      tone: 'success',
    });
  };

  const handleReset = () => {
    setDraft(DEFAULT_CONFIG);
    onSaveConfig(DEFAULT_CONFIG);
    toast.push('Reset to default settings', { tone: 'info' });
  };

  const handleTestSingle = async (service: ServiceName) => {
    setTestingSvc(service);
    try {
      const res = await testService(draft, service);
      setLocalHealth((prev) => ({ ...prev, [service]: res }));
      onUpdateHealth(res);
      toast.push(`${res.label}: ${res.ok ? 'Online' : 'Offline'}`, {
        message: res.message,
        tone: res.ok ? 'success' : 'error',
        durationMs: 3200,
      });
    } finally {
      setTestingSvc(null);
    }
  };

  const handleTestAllDraft = async () => {
    onSaveConfig(draft);
    await onTestAll(draft);
  };

  const dirty = JSON.stringify(draft) !== JSON.stringify(config);

  return (
    <div className="space-y-6 max-w-4xl animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Settings</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Switch between Tailscale, LAN, or Custom hosts and manage API keys stored locally in this device&apos;s browser storage.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSave}
            disabled={!dirty}
            className="jc-btn-primary py-2 text-xs whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            Save Changes
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="jc-btn-secondary py-2 text-xs whitespace-nowrap shrink-0"
            title="Reset to defaults"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            Reset
          </button>
        </div>
      </div>

      {/* Mode Preset Cards */}
      <section className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Wifi className="w-4 h-4 text-violet-400" />
            Connection Profile
          </h3>
          <span className="text-[11px] font-mono text-slate-400 bg-surface-950 border border-slate-800 px-2.5 py-1 rounded-full">
            Runtime: {runtime}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'tailscale',
                title: 'Tailscale',
                sub: draft.presets?.tailscale?.mediaHost
                  ? `${draft.presets.tailscale.mediaHost} • Remote`
                  : 'Remote VPN host',
                icon: ShieldCheck,
                accent: 'violet',
              },
              {
                id: 'lan',
                title: 'Home LAN',
                sub: draft.presets?.lan?.mediaHost
                  ? `${draft.presets.lan.mediaHost} • Local`
                  : 'Local Wi-Fi / LAN host',
                icon: Home,
                accent: 'emerald',
              },
              {
                id: 'custom',
                title: 'Custom',
                sub: 'Set custom hosts & ports',
                icon: Server,
                accent: 'cyan',
              },
            ] as const
          ).map((preset) => {
            const Icon = preset.icon;
            const active = draft.mode === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleModeSwitch(preset.id)}
                className={cn(
                  'rounded-2xl p-4 text-left border transition space-y-1.5',
                  active
                    ? preset.accent === 'violet'
                      ? 'bg-violet-600/20 border-violet-500/50 text-white'
                      : preset.accent === 'emerald'
                        ? 'bg-emerald-600/15 border-emerald-500/45 text-white'
                        : 'bg-cyan-600/15 border-cyan-500/45 text-white'
                    : 'bg-surface-950/70 border-slate-800 text-slate-300 hover:border-slate-700',
                )}
              >
                <div className="flex items-center justify-between">
                  <Icon
                    className={cn(
                      'w-5 h-5',
                      preset.accent === 'violet' && 'text-violet-400',
                      preset.accent === 'emerald' && 'text-emerald-400',
                      preset.accent === 'cyan' && 'text-cyan-400',
                    )}
                  />
                  {active && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10">
                      Active
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold">{preset.title}</div>
                <div className="text-[11px] font-mono text-slate-400 truncate">{preset.sub}</div>
              </button>
            );
          })}
        </div>

        {/* Hosts & Protocol */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Protocol</label>
            <select
              value={draft.protocol}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  protocol: e.target.value === 'https' ? 'https' : 'http',
                }))
              }
              className="jc-input"
            >
              <option value="http">HTTP</option>
              <option value="https">HTTPS</option>
            </select>
          </div>
          <div className="sm:col-span-5 space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              Media Stack Host (Seerr / Arr / qBT / Jellyfin)
            </label>
            <input
              type="text"
              value={draft.hosts.mediaHost}
              onChange={(e) => {
                const mediaHost = e.target.value;
                setDraft((prev) => ({
                  ...prev,
                  hosts: { ...prev.hosts, mediaHost },
                  presets:
                    prev.mode !== 'custom' && prev.presets
                      ? {
                          ...prev.presets,
                          [prev.mode]: { ...prev.presets[prev.mode], mediaHost },
                        }
                      : prev.presets,
                }));
              }}
              placeholder="192.168.1.100 or your Tailscale IP"
              className="jc-input font-mono"
            />
          </div>
          <div className="sm:col-span-5 space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              Telemetry Host (PVE / GDrive :8097)
            </label>
            <input
              type="text"
              value={draft.hosts.pveHost}
              onChange={(e) => {
                const pveHost = e.target.value;
                setDraft((prev) => ({
                  ...prev,
                  hosts: { ...prev.hosts, pveHost },
                  presets:
                    prev.mode !== 'custom' && prev.presets
                      ? {
                          ...prev.presets,
                          [prev.mode]: { ...prev.presets[prev.mode], pveHost },
                        }
                      : prev.presets,
                }));
              }}
              placeholder="192.168.1.100 (optional)"
              className="jc-input font-mono"
            />
          </div>
        </div>

        {/* Ports */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
          {(
            [
              ['seerr', 'Seerr'],
              ['radarr', 'Radarr'],
              ['sonarr', 'Sonarr'],
              ['qbt', 'qBittorrent'],
              ['jellyfin', 'Jellyfin'],
              ['gdriveTelemetry', 'GDrive'],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="space-y-1">
              <label className="text-[11px] text-slate-400">{label} port</label>
              <input
                type="number"
                min={1}
                max={65535}
                value={draft.ports[key]}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    ports: { ...prev.ports, [key]: Number(e.target.value) || prev.ports[key] },
                  }))
                }
                className="jc-input py-2 px-2.5 text-xs font-mono"
              />
            </div>
          ))}
        </div>

        {/* Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
          <label className="flex items-start justify-between gap-3 rounded-2xl bg-surface-950/60 border border-slate-800 p-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-100 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                Auto-search on request
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Trigger Radarr/Sonarr search right after requesting via Seerr.
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.autoSearchOnRequest}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, autoSearchOnRequest: e.target.checked }))
              }
              className="mt-1 h-4 w-4 accent-violet-500"
            />
          </label>

          {runtime === 'browser-dev' && (
            <label className="flex items-start justify-between gap-3 rounded-2xl bg-surface-950/60 border border-slate-800 p-3 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-slate-100">Use Vite Dev Proxy</div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Routes browser dev traffic via <code className="text-violet-300">/proxy/*</code> to avoid CORS.
                </p>
              </div>
              <input
                type="checkbox"
                checked={draft.useDevProxy}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, useDevProxy: e.target.checked }))
                }
                className="mt-1 h-4 w-4 accent-violet-500"
              />
            </label>
          )}
        </div>
      </section>

      {/* API Keys & Auth */}
      <section className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-violet-400" />
              API Keys &amp; Credentials
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Stored strictly in localStorage on this device. Never hardcoded or sent elsewhere.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRevealKeys((r) => !r)}
            className="jc-btn-secondary py-1.5 text-xs"
          >
            {revealKeys ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {revealKeys ? 'Hide' : 'Reveal'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {(
            [
              ['seerrKey', 'Seerr API Key'],
              ['radarrKey', 'Radarr API Key'],
              ['sonarrKey', 'Sonarr API Key'],
              ['jellyfinToken', 'Jellyfin API Token'],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">{label}</label>
              <input
                type={revealKeys ? 'text' : 'password'}
                value={draft.apiKeys[key]}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    apiKeys: { ...prev.apiKeys, [key]: e.target.value },
                  }))
                }
                placeholder={`Paste ${label}`}
                autoComplete="off"
                className="jc-input font-mono text-xs"
              />
            </div>
          ))}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              qBittorrent Username (optional if LAN bypass)
            </label>
            <input
              type="text"
              value={draft.apiKeys.qbtUsername}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  apiKeys: { ...prev.apiKeys, qbtUsername: e.target.value },
                }))
              }
              placeholder="admin"
              autoComplete="off"
              className="jc-input font-mono text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">
              qBittorrent Password (optional)
            </label>
            <input
              type={revealKeys ? 'text' : 'password'}
              value={draft.apiKeys.qbtPassword}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  apiKeys: { ...prev.apiKeys, qbtPassword: e.target.value },
                }))
              }
              placeholder="••••••••"
              autoComplete="off"
              className="jc-input font-mono text-xs"
            />
          </div>
        </div>
      </section>

      {/* Per-Service Test Connections */}
      <section className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            Test Connections
          </h3>
          <button
            type="button"
            disabled={testingAll}
            onClick={() => void handleTestAllDraft()}
            className="jc-btn-secondary py-1.5 text-xs"
          >
            {testingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Activity className="w-3.5 h-3.5" />
            )}
            Save &amp; Test All
          </button>
        </div>

        <div className="divide-y divide-slate-800/80">
          {ALL_SERVICES.map((svc) => {
            const h = localHealth[svc];
            const busy = testingAll || testingSvc === svc;
            return (
              <div
                key={svc}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-100">
                      {SERVICE_LABELS[svc]}
                    </span>
                    {h && (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border',
                          h.ok
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            : 'bg-rose-500/15 text-rose-300 border-rose-500/35',
                        )}
                      >
                        {h.ok ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {h.ok ? `${h.latencyMs}ms` : 'Offline'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    {h ? h.message : 'Not tested yet'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleTestSingle(svc)}
                  className="self-start sm:self-auto jc-btn-secondary py-1.5 px-3 text-xs shrink-0"
                >
                  {busy && <Loader2 className="w-3 h-3 animate-spin" />}
                  Test Connection
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
