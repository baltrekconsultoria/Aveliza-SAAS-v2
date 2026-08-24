import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CheckCircle, X } from "lucide-react";
import {
  CreationSuccessContext,
  type CreationSuccessInput,
} from "./CreationSuccessContext";

const DEFAULT_DURATION_MS = 3500;

interface ActiveCreationSuccess extends CreationSuccessInput {
  id: number;
}

// Single global slot, mounted once at the app root so it outlives any modal
// that triggered it. A new confirmation replaces whatever is currently shown
// (and restarts the timer) instead of stacking - simplest way to satisfy
// "never overlap 3-4 cards" for fast successive creations.
export function CreationSuccessProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ActiveCreationSuccess | null>(null);
  const sequenceRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setActive(null);
  }, []);

  const showSuccess = useCallback((input: CreationSuccessInput) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const id = ++sequenceRef.current;
    const durationMs = input.durationMs ?? DEFAULT_DURATION_MS;
    setActive({ ...input, id });
    timerRef.current = setTimeout(() => {
      setActive((current) => (current?.id === id ? null : current));
      timerRef.current = null;
    }, durationMs);
  }, []);

  const value = useMemo(() => ({ showSuccess }), [showSuccess]);

  return (
    <CreationSuccessContext.Provider value={value}>
      {children}
      {active &&
        createPortal(
          <div
            className="pointer-events-none fixed inset-0 z-[300] flex items-center justify-center p-4"
            aria-hidden={false}
          >
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-auto w-full max-w-sm rounded-2xl border border-emerald-400/60 bg-white p-5 shadow-2xl animate-fadeIn"
            >
              <div className="flex items-start gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100"
                  aria-hidden="true"
                >
                  <CheckCircle className="h-6 w-6 text-emerald-600" />
                </span>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="break-words text-sm font-bold text-[#1a1c1e]">
                    {active.title}
                  </p>
                  {active.message && (
                    <p className="mt-1 break-words text-sm text-[#54565b]">
                      {active.message}
                    </p>
                  )}
                  {active.actionLabel && active.onAction && (
                    <button
                      type="button"
                      onClick={() => {
                        active.onAction?.();
                        dismiss();
                      }}
                      className="mt-3 min-h-9 rounded-lg border border-emerald-500/40 px-3 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    >
                      {active.actionLabel}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={dismiss}
                  aria-label="Cerrar confirmación"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </CreationSuccessContext.Provider>
  );
}
