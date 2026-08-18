import { useEffect, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import type { FarmMediaType, FarmReferenceMediaItem } from "../../types/farmReference";
import { resolveFarmReferenceMediaSignedUrls } from "./farmMediaRepository";
import { PhotoLightbox } from "../../components/PhotoLightbox";

const MEDIA_TYPE_LABELS: Record<FarmMediaType, string> = {
  access: "Acceso / ruta",
  destination: "Destino / ingreso",
};

function formatMediaDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

interface FarmMediaGallerySectionProps {
  mediaType: FarmMediaType;
  items: FarmReferenceMediaItem[];
  signedUrls: Map<string, string>;
  onOpen: (item: FarmReferenceMediaItem) => void;
  onDeactivate?: (id: string) => void;
  deactivatingId?: string | null;
}

function FarmMediaGallerySection({
  mediaType,
  items,
  signedUrls,
  onOpen,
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
          {items.map((item) => {
            const url = signedUrls.get(item.storagePath);
            return (
              <div key={item.id} className="w-28 shrink-0">
                <button
                  type="button"
                  onClick={() => url && onOpen(item)}
                  disabled={!url}
                  className="block h-28 w-28 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-wait"
                >
                  {url ? (
                    <img
                      src={url}
                      alt={item.caption ?? MEDIA_TYPE_LABELS[mediaType]}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center">
                      <RefreshCw className="h-4 w-4 animate-spin text-slate-600" aria-hidden="true" />
                    </span>
                  )}
                </button>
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
          })}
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
export function FarmMediaGallery({ items, isLoading, onDeactivate, deactivatingId }: FarmMediaGalleryProps) {
  const [signedUrls, setSignedUrls] = useState<Map<string, string>>(new Map());
  const [lightboxItem, setLightboxItem] = useState<FarmReferenceMediaItem | null>(null);

  useEffect(() => {
    if (items.length === 0) {
      setSignedUrls(new Map());
      return;
    }
    let cancelled = false;
    resolveFarmReferenceMediaSignedUrls(items.map((item) => item.storagePath))
      .then((urls) => {
        if (!cancelled) setSignedUrls(urls);
      })
      .catch(() => {
        if (!cancelled) setSignedUrls(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [items]);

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
  const lightboxUrl = lightboxItem ? (signedUrls.get(lightboxItem.storagePath) ?? null) : null;

  return (
    <div className="space-y-4">
      <FarmMediaGallerySection
        mediaType="access"
        items={accessItems}
        signedUrls={signedUrls}
        onOpen={setLightboxItem}
        onDeactivate={onDeactivate}
        deactivatingId={deactivatingId}
      />
      <FarmMediaGallerySection
        mediaType="destination"
        items={destinationItems}
        signedUrls={signedUrls}
        onOpen={setLightboxItem}
        onDeactivate={onDeactivate}
        deactivatingId={deactivatingId}
      />
      <PhotoLightbox
        imageUrl={lightboxUrl}
        caption={lightboxItem?.caption}
        onClose={() => setLightboxItem(null)}
      />
    </div>
  );
}
