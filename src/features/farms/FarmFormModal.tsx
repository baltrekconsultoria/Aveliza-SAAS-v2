import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FarmMap } from "../../components/FarmMap";
import type { FarmMaster } from "../../types/farms";
import type { SupplierMaster } from "../../types/suppliers";
import type { FarmMediaType, FarmReferenceMediaItem } from "../../types/farmReference";
import { FarmMediaGallery } from "./FarmMediaGallery";
import { FarmMediaUploadForm } from "./FarmMediaUploadForm";
import { deactivateFarmReferenceMedia, listFarmReferenceMedia, uploadFarmReferenceMedia } from "./farmMediaRepository";

export type FarmFormMode = "create" | "edit";

interface FarmFormModalProps {
  open: boolean;
  mode: FarmFormMode;
  supplier: SupplierMaster | null;
  farm: FarmMaster | null;
  name: string;
  zone: string;
  latitude: string;
  longitude: string;
  estimatedOutboundMinutes: string;
  estimatedReturnMinutes: string;
  outboundDistanceKm: string;
  returnDistanceKm: string;
  error: string | null;
  isSaving: boolean;
  onNameChange: (value: string) => void;
  onZoneChange: (value: string) => void;
  onLatitudeChange: (value: string) => void;
  onLongitudeChange: (value: string) => void;
  onEstimatedOutboundMinutesChange: (value: string) => void;
  onEstimatedReturnMinutesChange: (value: string) => void;
  onOutboundDistanceKmChange: (value: string) => void;
  onReturnDistanceKmChange: (value: string) => void;
  onMapLocationChange: (latitude: number, longitude: number) => void;
  onSave: () => void;
  onCancel: () => void;
}

const INPUT_CLASS =
  "min-w-0 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100";
const SECTION_TITLE_CLASS =
  "text-xs font-bold uppercase tracking-wider text-slate-400";

function parseFloatOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseIntOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) ? parsed : null;
}

function formatMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} min`;
}

export function FarmFormModal({
  open,
  mode,
  supplier,
  farm,
  name,
  zone,
  latitude,
  longitude,
  estimatedOutboundMinutes,
  estimatedReturnMinutes,
  outboundDistanceKm,
  returnDistanceKm,
  error,
  isSaving,
  onNameChange,
  onZoneChange,
  onLatitudeChange,
  onLongitudeChange,
  onEstimatedOutboundMinutesChange,
  onEstimatedReturnMinutesChange,
  onOutboundDistanceKmChange,
  onReturnDistanceKmChange,
  onMapLocationChange,
  onSave,
  onCancel,
}: FarmFormModalProps) {
  const isEditing = mode === "edit";
  const farmId = farm?.supabaseId ?? null;

  const [mediaItems, setMediaItems] = useState<FarmReferenceMediaItem[]>([]);
  const [isMediaLoading, setIsMediaLoading] = useState(false);
  const [deactivatingId, setDeactivatingId] = useState<string | null>(null);

  const reloadMedia = useCallback(async (id: string) => {
    setIsMediaLoading(true);
    try {
      setMediaItems(await listFarmReferenceMedia(id));
    } catch {
      setMediaItems([]);
    } finally {
      setIsMediaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !isEditing || !farmId) {
      setMediaItems([]);
      return;
    }
    void reloadMedia(farmId);
  }, [open, isEditing, farmId, reloadMedia]);

  const handleUploadMedia = useCallback(
    async (input: { mediaType: FarmMediaType; file: File; caption: string }) => {
      if (!farmId) return;
      await uploadFarmReferenceMedia({
        farmId,
        mediaType: input.mediaType,
        file: input.file,
        caption: input.caption || null,
      });
      await reloadMedia(farmId);
    },
    [farmId, reloadMedia],
  );

  const handleDeactivateMedia = useCallback(
    async (id: string) => {
      if (!farmId) return;
      setDeactivatingId(id);
      try {
        await deactivateFarmReferenceMedia(id);
        await reloadMedia(farmId);
      } finally {
        setDeactivatingId(null);
      }
    },
    [farmId, reloadMedia],
  );

  if (!open || !supplier || (mode === "edit" && !farm)) return null;
  const parsedLatitude = parseFloatOrNull(latitude);
  const parsedLongitude = parseFloatOrNull(longitude);
  const parsedOutboundMinutes = parseIntOrNull(estimatedOutboundMinutes);
  const parsedReturnMinutes = parseIntOrNull(estimatedReturnMinutes);
  const parsedOutboundKm = parseFloatOrNull(outboundDistanceKm);
  const parsedReturnKm = parseFloatOrNull(returnDistanceKm);
  const hasAnyTravelReference =
    parsedOutboundMinutes !== null ||
    parsedReturnMinutes !== null ||
    parsedOutboundKm !== null ||
    parsedReturnKm !== null;
  const totalMinutes =
    parsedOutboundMinutes !== null && parsedReturnMinutes !== null
      ? parsedOutboundMinutes + parsedReturnMinutes
      : null;
  const totalKm =
    parsedOutboundKm !== null && parsedReturnKm !== null
      ? parsedOutboundKm + parsedReturnKm
      : null;

  return createPortal(
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/70 p-4">
      <div className="flex min-h-full items-start justify-center sm:items-center">
        <div className="max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="farm-form-title">
        <div>
          <h2 id="farm-form-title" className="text-xl font-bold text-slate-100">
            {isEditing ? "Editar granja" : "Nueva granja"}
          </h2>
          <p className="truncate text-xs text-slate-400">Proveedor: {supplier.nombre}</p>
          <p className="font-mono text-xs text-[#e772bb]">{supplier.id_proveedor}</p>
        </div>
        {isEditing && farm && (
          <p className="text-sm text-slate-300">
            Código: <span className="font-mono text-[#e772bb]">{farm.id_granja}</span>
          </p>
        )}
        <label htmlFor="farm-name" className="sr-only">Nombre de la granja</label>
        <input
          id="farm-name"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          placeholder="Nombre"
          className={INPUT_CLASS}
        />
        <label htmlFor="farm-zone" className="sr-only">Zona de la granja</label>
        <input
          id="farm-zone"
          value={zone}
          onChange={(event) => onZoneChange(event.target.value)}
          placeholder="Zona"
          className={INPUT_CLASS}
        />

        <div className="space-y-3 border-t border-slate-800 pt-4">
          <h3 className={SECTION_TITLE_CLASS}>Ubicación</h3>
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="sr-only">Latitud</span>
              <input
                type="text"
                inputMode="decimal"
                value={latitude}
                onChange={(event) => onLatitudeChange(event.target.value)}
                placeholder="Latitud"
                className={INPUT_CLASS}
              />
            </label>
            <label>
              <span className="sr-only">Longitud</span>
              <input
                type="text"
                inputMode="decimal"
                value={longitude}
                onChange={(event) => onLongitudeChange(event.target.value)}
                placeholder="Longitud"
                className={INPUT_CLASS}
              />
            </label>
          </div>
          <FarmMap
            latitude={parsedLatitude}
            longitude={parsedLongitude}
            onLocationChange={onMapLocationChange}
          />
          <p className="text-xs text-slate-500">
            {parsedLatitude === null || parsedLongitude === null
              ? "Seleccione la ubicación exacta en el mapa."
              : "Haga click en el mapa o arrastre el marcador para ajustar la ubicación."}
          </p>
        </div>

        <div className="space-y-3 border-t border-slate-800 pt-4">
          <h3 className={SECTION_TITLE_CLASS}>Referencia de viaje</h3>
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="mb-1 block text-[11px] text-slate-500">Tiempo estimado de ida (min)</span>
              <input
                type="number"
                min={0}
                step={1}
                value={estimatedOutboundMinutes}
                onChange={(event) => onEstimatedOutboundMinutesChange(event.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <label>
              <span className="mb-1 block text-[11px] text-slate-500">Km de ida</span>
              <input
                type="number"
                min={0}
                step={0.1}
                value={outboundDistanceKm}
                onChange={(event) => onOutboundDistanceKmChange(event.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <label>
              <span className="mb-1 block text-[11px] text-slate-500">Tiempo estimado de vuelta (min)</span>
              <input
                type="number"
                min={0}
                step={1}
                value={estimatedReturnMinutes}
                onChange={(event) => onEstimatedReturnMinutesChange(event.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <label>
              <span className="mb-1 block text-[11px] text-slate-500">Km de vuelta</span>
              <input
                type="number"
                min={0}
                step={0.1}
                value={returnDistanceKm}
                onChange={(event) => onReturnDistanceKmChange(event.target.value)}
                className={INPUT_CLASS}
              />
            </label>
          </div>
          {hasAnyTravelReference && (totalMinutes !== null || totalKm !== null) && (
            <p className="text-xs text-slate-400">
              Total estimado:{" "}
              <span className="font-semibold text-slate-200">
                {totalMinutes !== null ? formatMinutes(totalMinutes) : "—"}
                {" · "}
                {totalKm !== null ? `${totalKm.toFixed(1)} km` : "—"}
              </span>
            </p>
          )}
        </div>

        {isEditing && farmId && (
          <div className="space-y-3 border-t border-slate-800 pt-4">
            <h3 className={SECTION_TITLE_CLASS}>Fotografías de referencia</h3>
            <FarmMediaGallery
              items={mediaItems}
              isLoading={isMediaLoading}
              onDeactivate={handleDeactivateMedia}
              deactivatingId={deactivatingId}
            />
            <FarmMediaUploadForm onSubmit={handleUploadMedia} />
          </div>
        )}

        {error && <p className="text-sm text-rose-300">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={isSaving} className="min-h-11 rounded-lg px-3 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50">Cancelar</button>
          <button type="button" onClick={onSave} disabled={isSaving || (!isEditing && !supplier.activo)} className="min-h-11 rounded-lg bg-[#971d75] px-3 text-sm text-white disabled:opacity-50">
            {isEditing ? "Guardar cambios" : "Crear granja"}
          </button>
        </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
