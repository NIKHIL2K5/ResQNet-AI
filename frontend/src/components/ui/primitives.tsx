import React, { useEffect, useId, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import gsap from 'gsap';
import { UploadCloud, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../../lib/api';

export function cn(...inputs: Array<string | undefined | null | false>) {
  return twMerge(clsx(inputs));
}

export function Card({
  children,
  interactive = false,
  className,
}: {
  children: React.ReactNode;
  interactive?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'resq-surface rounded-2xl',
        interactive && 'resq-surface-interactive',
        className
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
      <div>
        <h3 className="text-sm font-semibold tracking-wide text-[#12304A]">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost';
  size?: 'sm' | 'md';
}) {
  const variants = {
    primary:
      'bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm',
    secondary:
      'bg-white hover:bg-[#F8FAFC] text-[#12304A] border border-[#E2E8F0] shadow-sm',
    danger:
      'bg-[#DC2626] hover:bg-[#B91C1C] text-white shadow-sm',
    success:
      'bg-[#0D9488] hover:bg-[#0F766E] text-white shadow-sm',
    ghost: 'hover:bg-[#F1F5F9] text-[#64748B] hover:text-[#12304A]',
  };
  const sizes = {
    sm: 'min-h-[36px] px-3 py-1.5 text-xs',
    md: 'min-h-[42px] px-4 py-2 text-sm',
  };

  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
    >
      {children}
    </button>
  );
}

export function StatusBadge({ status }: { status?: string | null }) {
  const label = typeof status === 'string' && status.length > 0 ? status : 'UNKNOWN';
  const upper = label.toUpperCase();
  let style = 'bg-slate-100 text-[#64748B] border-[#E2E8F0]';

  if (['CRITICAL', 'BLOCKED', 'FLOODED', 'FAILED', 'REJECTED', 'OUT_OF_SERVICE'].includes(upper)) {
    style = 'bg-red-50 text-[#DC2626] border-red-200';
  } else if (
    [
      'HIGH',
      'AWAITING_APPROVAL',
      'PENDING',
      'PENDING_APPROVAL',
      'RESTRICTED',
      'WARN',
      'FALLBACK_DETERMINISTIC',
      'AI_UNAVAILABLE',
      'MODIFICATION_REQUESTED',
      'PARTIAL_ALLOCATION',
      'LOW_STOCK',
    ].includes(upper)
  ) {
    style = 'bg-amber-50 text-amber-700 border-amber-200';
  } else if (
    ['DELIVERED', 'APPROVED', 'COMPLETED', 'AVAILABLE', 'VERIFIED_OPEN', 'OPTIMAL', 'LIVE', 'CLOSED'].includes(upper)
  ) {
    style = 'bg-teal-50 text-[#0D9488] border-teal-200';
  } else if (['CONFIRMED', 'ACTIVE_RESPONSE', 'IN_TRANSIT', 'DISPATCHED', 'RUNNING', 'ASSIGNED'].includes(upper)) {
    style = 'bg-blue-50 text-[#2563EB] border-blue-200';
  } else if (upper === 'SIMULATED') {
    style = 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
        style
      )}
    >
      {label.replace(/_/g, ' ')}
    </span>
  );
}

export function SimulatedBadge({ isSimulated }: { isSimulated?: boolean }) {
  if (!isSimulated) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-700">
      Simulated
    </span>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  variant = 'primary',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: 'primary' | 'danger' | 'success';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCancelRef = useRef(onCancel);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!open || !panelRef.current) return;
    const panel = panelRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = () => Array.from(panel.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ));
    (panel.querySelector<HTMLElement>('[data-dialog-initial-focus]') ?? focusable()[0])?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancelRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusable();
      if (items.length === 0) {
        event.preventDefault();
        panel.focus();
      } else if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items[items.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === items[items.length - 1]) {
        event.preventDefault();
        items[0].focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const ctx = gsap.context(() => {
      gsap.fromTo(
        panelRef.current,
        { opacity: 0, y: 16, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.25, ease: 'power3.out' }
      );
    }, panelRef);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      ctx.revert();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#12304A]/40 p-4 backdrop-blur-sm">
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        tabIndex={-1}
        className="resq-surface w-full max-w-md rounded-2xl p-6 shadow-2xl"
      >
        <h4 id={titleId} className="text-base font-semibold text-[#12304A]">{title}</h4>
        <p id={messageId} className="mt-2 text-sm leading-relaxed text-[#64748B]">{message}</p>
        <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row sm:gap-3">
          <Button type="button" data-dialog-initial-focus onClick={onCancel} variant="secondary">
            Cancel
          </Button>
          <Button type="button" onClick={onConfirm} variant={variant}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Cloud-only Cloudinary uploader: reads browser File as DataURI and uploads directly via backend Cloudinary endpoint.
 * Zero local disk image persistence.
 */
// Backend accepts data URIs up to 8,000,000 chars (~5.9 MB binary after base64 overhead).
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function CloudinaryImageUploader({
  folder = 'incidents',
  onUploaded,
}: {
  folder?: 'incidents' | 'warehouses' | 'vehicles' | 'deliveries';
  onUploaded: (result: { url: string; publicId: string }) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset so selecting the same file again re-triggers onChange.
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (JPG, PNG, WebP or GIF).');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(`Image is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum size is 5 MB.`);
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const dataUri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read image file'));
        reader.readAsDataURL(file);
      });
      const res = await apiFetch<{ url: string; publicId: string }>('/media/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUri, folder }),
      });
      setUploadedUrl(res.url);
      onUploaded(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cloudinary upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3">
      <label className="flex cursor-pointer items-center gap-2 text-xs text-[#12304A]">
        {uploading ? (
          <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
        ) : (
          <UploadCloud className="h-4 w-4 text-[#2563EB]" />
        )}
        <span>{uploading ? 'Uploading directly to Cloudinary...' : 'Attach Photo (Cloudinary Cloud Storage)'}</span>
        <input type="file" accept="image/*" className="hidden" onChange={handleFile} disabled={uploading} />
      </label>
      {uploadedUrl && (
        <div className="mt-2 flex items-center gap-2 text-xs text-[#0D9488]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <a href={uploadedUrl} target="_blank" rel="noreferrer" className="underline">
            Uploaded to Cloudinary
          </a>
        </div>
      )}
      {error && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-[#DC2626]">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
