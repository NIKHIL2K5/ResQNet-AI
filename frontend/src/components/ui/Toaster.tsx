import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useToastStore } from '../../lib/toast';

const TONE_STYLES = {
  error: { box: 'border-red-200 bg-red-50 text-[#991B1B]', icon: AlertTriangle, iconColor: 'text-[#DC2626]' },
  success: { box: 'border-teal-200 bg-teal-50 text-[#115E59]', icon: CheckCircle2, iconColor: 'text-[#0D9488]' },
  info: { box: 'border-blue-200 bg-blue-50 text-[#1E3A8A]', icon: Info, iconColor: 'text-[#2563EB]' },
} as const;

export function Toaster() {
  const { toasts, dismiss } = useToastStore();
  if (toasts.length === 0) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-4 top-4 z-[100] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-4 sm:w-96"
      role="region"
      aria-live="polite"
      aria-label="Notifications"
    >
      {toasts.map((t) => {
        const style = TONE_STYLES[t.tone];
        const Icon = style.icon;
        return (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full items-start gap-2 rounded-xl border px-3.5 py-3 text-xs shadow-lg ${style.box}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconColor}`} />
            <span className="flex-1 leading-relaxed">{t.message}</span>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 opacity-60 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
