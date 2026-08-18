import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Trash2 } from "lucide-react";
import type { FarmMediaType, FarmReferenceMediaItem } from "../../types/farmReference";
import { resolveFarmReferenceMediaSignedUrls } from "./farmMediaRepository";
import { PhotoLightbox } from "../../components/PhotoLightbox";

const MEDIA_TYPE_LABELS: Record<FarmMediaType, string> = {
  access: "Acceso / ruta",
  destination: "Destino / ingreso",
};

type SignedUrlState =
  | { status: "loading" }
  | { status: "success"; url: string }
  | { status: "error" };

function formatMediaDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

interface FarmMediaThumbnailProps {
  item: FarmReferenceMediaItem;
  urlState: SignedUrlState | undefined;
  onOpen: (item: FarmReferenceMediaItem, url: string) => void;
  onRetry: () => void;
  onDeactivate?: (id: string) => void;
  deactivatingId?: string | null;
}

// Explicit loading -> success | error, distinguishing "still resolving the
// signed URL" from "resolved, but the <img> itself hasn't finished loading
// yet" from "failed" - never a bare spinner with no way out (the original
// bug: the old version treated "no URL yet" and "will never have a URL" as
// the same state, so a denied/failed signed URL just spun forever).
function FarmMediaThumbnail({ item, urlState, onOpen, onRetry, onDeactivate, deactivatingId }: FarmMediaThumbnailProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const resolvedUrl = urlState?.status === "success" ? urlState.url : null;

  useEffect(() => {
    setImageFailed(false);
  }, [resolvedUrl]);

  const isLoading = !urlState || urlState.status === "loading";
  const hasFailed = urlState?.status === "error" || imageFailed;

  return (
    <div>
      <div className="relative h-28 w-28 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
        {resolvedUrl && !imageFailed && (
          <button
            type="button"
            onClick={() => onOpen(item, resolvedUrl)}
            className="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            <img
              src={resolvedUrl}
              alt={item.caption ?? MEDIA_TYPE_LABELS[item.mediaType]}
              className="h-full w-full object-cover"
              onError={() => setImageFailed(true)}
            />
          </button>
        )}
        {isLoading && (
          <span className="absolute inset-0 flex items-center justify-center">
            <RefreshCw className="h-4 w-4 animate-spin text-slate-600" aria-hidden="true" />
          </span>
        )}
        {hasFailed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-slate-950 p-2 text-center">
            <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <p className="text-[9px] leading-tight text-slate-400">No se pudo cargar</p>
            <button
              type="button"
              onClick={onRetry}
              className="text-[9px] font-bold text-[#e17cbd] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              Reintentar
            </button>
          </div>
        )}
      </div>
      <p className="mt-1 truncate text-[10px] text-slate-500">{formatMediaDate(item.createdAt)}</p>
      {item.caption && <p className="truncate text-[10px] text-slate-400">{item.caption}</p>}
      {onDeactivate && (
        <button
          type="button"
          onClick={() => onDeactivate(item.id)}
          disabled={deactivatingId === item.id}
          className="mt-1 flex items-center gap-1 text-[10px] font-bold text-red-400 hover:underline disabled:opacity-60"
        >
          <Trash2 className="h-3 w-3" aria-hidden="true" />
          Desactivar
        </button>
      )}
    </div>
  );
}

interface FarmMediaGallerySectionProps {
  mediaType: FarmMediaType;
  items: FarmReferenceMediaItem[];
  urlStates: Map<string, SignedUrlState>;
  onOpen: (item: FarmReferenceMediaItem, url: string) => void;
  onRetry: (storagePath: string) => void;
  onDeactivate?: (id: string) => void;
  deactivatingId?: string | null;
}

function FarmMediaGallerySection({
  mediaType,
  items,
  urlStates,
  onOpen,
  onRetry,
  onDeactivate,
  deactivatingId,
}: FarmMediaGallerySectionProps) {
  return (
    <div>
      <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
        {MEDIA_TYPE_LABELS[mediaType]}
      </h4>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">Sin fotografías en esta categoría.</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-3">
          {items.map((item) => (
            <div key={item.id} className="w-28 shrink-0">
              <FarmMediaThumbnail
                item={item}
                urlState={urlStates.get(item.storagePath)}
                onOpen={onOpen}
                onRetry={() => onRetry(item.storagePath)}
                onDeactivate={onDeactivate}
                deactivatingId={deactivatingId}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface FarmMediaGalleryProps {
  items: FarmReferenceMediaItem[];
  isLoading?: boolean;
  onDeactivate?: (id: string) => void;
  deactivatingId?: string | null;
}

// Read-only presentation shared by the admin catalog (with onDeactivate),
// Mi Carga (Driver) and Programación T1's Route detail (both read-only).
// Only mounted once its parent section is actually expanded (see
// MyRouteDetailModal) - resolving signed URLs never happens before that.
export function FarmMediaGallery({ items, isLoading, onDeactivate, deactivatingId }: FarmMediaGalleryProps) {
  const [urlStates, setUrlStates] = useState<Map<string, SignedUrlState>>(new Map());
  const [lightbox, setLightbox] = useState<{ item: FarmReferenceMediaItem; url: string } | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    if (items.length === 0) {
      setUrlStates(new Map());
      return;
    }
    let cancelled = false;
    setUrlStates((current) => {
      const next = new Map<string, SignedUrlState>(current);
      for (const item of items) {
        if (!next.has(item.storagePath) || next.get(item.storagePath)?.status === "error") {
          next.set(item.storagePath, { status: "loading" });
        }
      }
      return next;
    });
    resolveFarmReferenceMediaSignedUrls(items.map((item) => item.storagePath))
      .then((resolved) => {
        if (cancelled) return;
        setUrlStates((current) => {
          const next = new Map<string, SignedUrlState>(current);
          for (const item of items) {
            const url = resolved.get(item.storagePath);
            next.set(item.storagePath, url ? { status: "success", url } : { status: "error" });
          }
          return next;
        });
      })
      .catch(() => {
        if (cancelled) return;
        setUrlStates((current) => {
          const next = new Map<string, SignedUrlState>(current);
          for (const item of items) next.set(item.storagePath, { status: "error" });
          return next;
        });
      });
    return () => {
      cancelled = true;
    };
    // items by reference would refire on every parent render; storagePaths
    // (stable per fetched media list) plus retryNonce is what should
    // actually trigger a new resolution.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.map((item) => item.storagePath).join(","), retryNonce]);

  const handleRetry = (storagePath: string) => {
    setUrlStates((current) => {
      const next = new Map<string, SignedUrlState>(current);
      next.set(storagePath, { status: "loading" });
      return next;
    });
    setRetryNonce((current) => current + 1);
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
        <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
        Cargando fotografías de referencia…
      </div>
    );
  }

  if (items.length === 0) {
    return <p className="text-xs text-slate-500">Esta granja aún no tiene fotografías de referencia.</p>;
  }

  const accessItems = items.filter((item) => item.mediaType === "access");
  const destinationItems = items.filter((item) => item.mediaType === "destination");

  return (
    <div className="space-y-4">
      <FarmMediaGallerySection
        mediaType="access"
        items={accessItems}
        urlStates={urlStates}
        onOpen={(item, url) => setLightbox({ item, url })}
        onRetry={handleRetry}
        onDeactivate={onDeactivate}
        deactivatingId={deactivatingId}
      />
      <FarmMediaGallerySection
        mediaType="destination"
        items={destinationItems}
        urlStates={urlStates}
        onOpen={(item, url) => setLightbox({ item, url })}
        onRetry={handleRetry}
        onDeactivate={onDeactivate}
        deactivatingId={deactivatingId}
      />
      <PhotoLightbox
        imageUrl={lightbox?.url ?? null}
        caption={lightbox?.item.caption}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
