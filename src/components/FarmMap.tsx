import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

// Leaflet's default marker icon URLs assume a specific asset pipeline that
// Vite doesn't replicate; without this, markers render as broken images.
// Cast is required: Leaflet's own type for this internal method omits it
// from the public Icon.Default typings, so there is no untyped alternative.
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })
  ._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

// No coordinates yet: center on Lima so the map still shows something useful
// for a Peru-based operation, without ever persisting this as a real value
// (see onLocationChange — it only fires on an explicit click/drag).
const LIMA_CENTER: [number, number] = [-12.0464, -77.0428];
const DEFAULT_ZOOM_WITH_MARKER = 15;
const DEFAULT_ZOOM_WITHOUT_MARKER = 11;

export interface FarmMapProps {
  latitude: number | null;
  longitude: number | null;
  readOnly?: boolean;
  onLocationChange?: (latitude: number, longitude: number) => void;
  heightClassName?: string;
  ariaLabel?: string;
  // Set to false while a parent accordion/tab keeps this mounted but
  // display:none's it, then back to true on reopen - Leaflet cannot measure
  // a hidden container, so invalidateSize() must re-run once it is visible
  // again (creation-time sizing below already handles the initial mount).
  isVisible?: boolean;
}

// Minimal Leaflet wrapper (no react-leaflet: its React 18 peer range would
// conflict with this project's React 19). Bidirectional sync: the marker
// follows latitude/longitude prop changes (typed inputs), and — unless
// readOnly — clicking the map or dragging the marker calls onLocationChange,
// which the caller uses to update its own latitude/longitude state.
export function FarmMap({
  latitude,
  longitude,
  readOnly = false,
  onLocationChange,
  heightClassName = "h-56",
  ariaLabel = "Mapa de ubicación de la granja",
  isVisible = true,
}: FarmMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onLocationChangeRef = useRef(onLocationChange);
  onLocationChangeRef.current = onLocationChange;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const hasInitialPosition = latitude !== null && longitude !== null;
    const map = L.map(containerRef.current, {
      center: hasInitialPosition ? [latitude, longitude] : LIMA_CENTER,
      zoom: hasInitialPosition
        ? DEFAULT_ZOOM_WITH_MARKER
        : DEFAULT_ZOOM_WITHOUT_MARKER,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    if (!readOnly) {
      map.on("click", (event: L.LeafletMouseEvent) => {
        onLocationChangeRef.current?.(event.latlng.lat, event.latlng.lng);
      });
    }
    mapRef.current = map;
    // Leaflet sizes itself from the container at creation time; if the
    // container was still animating/collapsed (e.g. inside a modal that
    // just opened), force one recalculation on the next frame.
    requestAnimationFrame(() => map.invalidateSize());
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Intentionally runs once: readOnly never changes for a mounted
    // instance in this app (a farm map is either always editable or always
    // read-only for its whole lifetime), and initial center/zoom should
    // never re-run just because latitude/longitude changed afterwards —
    // that is handled by the marker-sync effect below instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (latitude === null || longitude === null) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    const position: [number, number] = [latitude, longitude];
    if (markerRef.current) {
      markerRef.current.setLatLng(position);
    } else {
      const marker = L.marker(position, { draggable: !readOnly }).addTo(map);
      if (!readOnly) {
        marker.on("dragend", () => {
          const nextPosition = marker.getLatLng();
          onLocationChangeRef.current?.(nextPosition.lat, nextPosition.lng);
        });
      }
      markerRef.current = marker;
    }
    map.panTo(position);
  }, [latitude, longitude, readOnly]);

  useEffect(() => {
    if (!isVisible) return;
    const map = mapRef.current;
    if (!map) return;
    requestAnimationFrame(() => map.invalidateSize());
  }, [isVisible]);

  return (
    <div
      ref={containerRef}
      role={readOnly ? "img" : undefined}
      aria-label={readOnly ? ariaLabel : undefined}
      className={`w-full ${heightClassName} overflow-hidden rounded-xl border border-slate-700`}
    />
  );
}
