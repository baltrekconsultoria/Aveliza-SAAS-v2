import { useEffect, useRef, useState } from "react";
import { RefreshCw, Upload } from "lucide-react";
import type { FarmMediaType } from "../../types/farmReference";
import { FARM_REFERENCE_MEDIA_MAX_BYTES, isAllowedFarmMediaFile } from "./farmMediaRepository";

const INPUT_CLASS =
  "min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]";
const LABEL_CLASS = "text-[10px] font-bold uppercase tracking-wider text-slate-500";

interface FarmMediaUploadFormProps {
  onSubmit: (input: { mediaType: FarmMediaType; file: File; caption: string }) => Promise<void>;
}

export function FarmMediaUploadForm({ onSubmit }: FarmMediaUploadFormProps) {
  const [mediaType, setMediaType] = useState<FarmMediaType>("access");
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleFileChange = (selected: File | null) => {
    setError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    if (!isAllowedFarmMediaFile(selected)) {
      setFile(null);
      if (selected.size > FARM_REFERENCE_MEDIA_MAX_BYTES) {
        setError("La imagen supera el tamaño máximo permitido (10 MB).");
      } else {
        setError("Formato no permitido. Usa JPEG, PNG o WEBP.");
      }
      return;
    }
    setFile(selected);
  };

  const handleSubmit = async () => {
    if (!file) {
      setError("Selecciona una imagen antes de subir.");
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({ mediaType, file, caption: caption.trim() });
      setFile(null);
      setCaption("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "No fue posible subir la fotografía.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label>
          <span className={LABEL_CLASS}>Tipo</span>
          <select
            value={mediaType}
            onChange={(event) => setMediaType(event.target.value as FarmMediaType)}
            className={`mt-1 ${INPUT_CLASS}`}
          >
            <option value="access">Acceso / ruta</option>
            <option value="destination">Destino / ingreso</option>
          </select>
        </label>
        <label>
          <span className={LABEL_CLASS}>Foto</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)}
            className="mt-1 block w-full text-xs text-slate-300 file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-[#971d75] file:px-3 file:text-xs file:font-bold file:text-white"
          />
        </label>
      </div>
      <label className="mt-3 block">
        <span className={LABEL_CLASS}>Descripción (opcional)</span>
        <input
          type="text"
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          maxLength={500}
          placeholder="Ej: Tomar el desvío antes del portón azul."
          className={`mt-1 ${INPUT_CLASS}`}
        />
      </label>
      {previewUrl && (
        <img src={previewUrl} alt="Vista previa" className="mt-3 h-24 w-24 rounded-xl border border-slate-800 object-cover" />
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-red-300">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void handleSubmit()}
        disabled={isSubmitting || !file}
        className="mt-3 flex min-h-9 items-center gap-2 rounded-lg bg-[#971d75] px-3 text-xs font-bold text-white transition-colors hover:bg-[#801862] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
      >
        {isSubmitting ? (
          <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        Subir fotografía
      </button>
    </div>
  );
}
