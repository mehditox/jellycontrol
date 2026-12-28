import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from './format';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  title: string;
  message?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  push: (title: string, options?: { message?: string; tone?: ToastTone; durationMs?: number }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextId = 1;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (
      title: string,
      options?: { message?: string; tone?: ToastTone; durationMs?: number },
    ) => {
      const id = nextId++;
      const tone = options?.tone ?? 'info';
      const durationMs = options?.durationMs ?? 4200;
      setToasts((prev) => [...prev.slice(-3), { id, title, message: options?.message, tone }]);
      window.setTimeout(() => dismiss(id), durationMs);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div
        className="fixed z-50 left-4 right-4 bottom-24 lg:left-auto lg:right-6 lg:bottom-6 lg:w-96 flex flex-col gap-2.5 pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const Icon =
            toast.tone === 'success'
              ? CheckCircle2
              : toast.tone === 'error'
                ? XCircle
                : toast.tone === 'warning'
                  ? AlertTriangle
                  : Info;
          return (
            <div
              key={toast.id}
              className={cn(
                'pointer-events-auto animate-fade-up rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl flex items-start gap-3',
                toast.tone === 'success' && 'bg-emerald-950/90 border-emerald-500/40 text-emerald-50',
                toast.tone === 'error' && 'bg-rose-950/90 border-rose-500/40 text-rose-50',
                toast.tone === 'warning' && 'bg-amber-950/90 border-amber-500/40 text-amber-50',
                toast.tone === 'info' && 'bg-surface-850/95 border-slate-700/80 text-slate-100',
              )}
            >
              <Icon
                className={cn(
                  'w-5 h-5 shrink-0 mt-0.5',
                  toast.tone === 'success' && 'text-emerald-400',
                  toast.tone === 'error' && 'text-rose-400',
                  toast.tone === 'warning' && 'text-amber-400',
                  toast.tone === 'info' && 'text-violet-400',
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug">{toast.title}</p>
                {toast.message && (
                  <p className="text-xs opacity-85 mt-0.5 break-words">{toast.message}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="p-0.5 rounded-lg opacity-60 hover:opacity-100 transition"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
