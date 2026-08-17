import { useEffect } from "react";
import { createPortal } from "react-dom";
import { CheckCircle, X } from "lucide-react";

export interface ToastProps {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
  durationMs?: number;
}

// Minimal, reusable success toast. Fixed-positioned (top-center) so it stays
// visible regardless of the caller page's or any open modal's scroll
// position - unlike an inline confirmation banner in normal document flow,
// which can end up off-screen. Auto-dismisses after durationMs but can also
// be closed manually; never blocks the rest of the screen (no backdrop).
export function Toast({
  message,
  actionLabel,
  onAction,
  onDismiss,
  durationMs = 5000,
}: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(timer);
  }, [onDismiss, durationMs, message]);

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[200] flex justify-center px-3 sm:top-6 sm:px-6">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border border-emerald-500/30 bg-slate-900 p-4 shadow-2xl"
      >
        <CheckCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400"
          aria-hidden="true"
        />
        <p className="flex-1 text-sm font-semibold text-slate-100">
          {message}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="min-h-9 rounded-lg border border-emerald-400/40 px-3 text-xs font-bold text-emerald-300 hover:bg-emerald-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              {actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Cerrar"
            className="flex min-h-9 min-w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
