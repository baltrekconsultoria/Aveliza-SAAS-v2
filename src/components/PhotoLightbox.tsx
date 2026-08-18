import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface PhotoLightboxProps {
  imageUrl: string | null;
  caption?: string | null;
  onClose: () => void;
}

// Minimal lightbox, no external library: full-bleed image over a portal,
// Escape or a click outside the image closes it.
export function PhotoLightbox({ imageUrl, caption, onClose }: PhotoLightboxProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!imageUrl) return;
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [imageUrl, onClose]);

  if (!imageUrl) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-slate-950/95 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Fotografía de referencia"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button
        ref={closeButtonRef}
        type="button"
        onClick={onClose}
        aria-label="Cerrar"
        className="absolute right-3 top-3 flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
      >
        <X className="h-6 w-6" aria-hidden="true" />
      </button>
      <img
        src={imageUrl}
        alt={caption ?? "Fotografía de referencia de granja"}
        className="max-h-[80vh] max-w-full rounded-xl object-contain"
      />
      {caption && <p className="mt-4 max-w-lg text-center text-sm text-slate-300">{caption}</p>}
    </div>,
    document.body,
  );
}
