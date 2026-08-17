import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Info } from "lucide-react";

interface InfoPopoverProps {
  label: string;
  children: ReactNode;
  align?: "left" | "right";
}

// Minimal, reusable info trigger: hover on desktop, click/tap on any device
// (including touch, which has no hover), Escape or an outside click closes
// it, and the trigger is a real keyboard-focusable button so the panel also
// opens on focus — no native `title` attribute (not reliably reachable by
// keyboard or touch).
export function InfoPopover({
  label,
  children,
  align = "right",
}: InfoPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <span
      ref={containerRef}
      className="relative inline-flex"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((current) => !current)}
        onFocus={() => setIsOpen(true)}
        className="flex h-5 w-5 items-center justify-center rounded-full text-slate-500 transition-colors hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {isOpen && (
        <div
          id={panelId}
          role="dialog"
          aria-label={label}
          className={`absolute top-full z-50 mt-2 max-h-56 w-64 overflow-y-auto rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs shadow-2xl ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {children}
        </div>
      )}
    </span>
  );
}
