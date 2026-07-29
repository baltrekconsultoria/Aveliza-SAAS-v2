import { useRef, useState } from "react";
import { isAdmin } from "../../config/roles";
import type { AuthUser } from "../../types";
import type { CarrierMaster } from "../../types/carriers";
import {
  type CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import { CarrierFormModal } from "./CarrierFormModal";
import { CarrierList } from "./CarrierList";
import { useCarriers } from "./useCarriers";

interface CarriersPageProps {
  currentUser: AuthUser | null;
}

function carrierErrorMessage(
  error: CatalogRepositoryError | null,
): string | null {
  if (!error) return null;

  switch (error.code) {
    case "invalid_name":
      return "El nombre del transportista no es válido.";
    case "duplicate_carrier_name":
      return "Ya existe un transportista con ese nombre.";
    case "duplicate_carrier_code":
      return "No se pudo generar un código único para el transportista.";
    case "code_sequence_exhausted":
      return "No se pudo generar un nuevo código de transportista.";
    case "no_result":
      return "El transportista ya no existe o fue modificado.";
    case "unauthenticated":
      return "Su sesión ya no es válida. Inicie sesión nuevamente.";
    case "forbidden":
      return "No tiene permisos para realizar esta operación.";
    case "connection":
      return "No se pudo conectar con el servidor.";
    default:
      return "No se pudo completar la operación.";
  }
}

export function CarriersPage({ currentUser }: CarriersPageProps) {
  const {
    carriers,
    isLoading,
    isMutating,
    error,
    syncError,
    isSupabaseAvailable,
    refresh,
    createCarrier,
    setCarrierActive,
  } = useCarriers();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [carrierName, setCarrierName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [errorSource, setErrorSource] = useState<"load" | "action">("load");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const mutationLockRef = useRef(false);
  const canManage = isAdmin(currentUser?.role);
  const isBusy = isSubmitting || isMutating;

  const openForm = () => {
    if (!canManage || isBusy) return;
    setCarrierName("");
    setFormError(null);
    setActionError(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    if (isBusy) return;
    setIsFormOpen(false);
    setCarrierName("");
    setFormError(null);
    setActionError(null);
  };

  const submitCarrier = async () => {
    if (
      !canManage ||
      mutationLockRef.current ||
      isSubmitting ||
      isMutating
    ) {
      return;
    }

    setFormError(null);
    setActionError(null);
    const normalizedName = carrierName.trim();
    const nameLength = Array.from(normalizedName).length;
    if (nameLength === 0 || nameLength > 160) {
      setFormError("El nombre del transportista no es válido.");
      return;
    }

    mutationLockRef.current = true;
    setErrorSource("action");
    setIsSubmitting(true);
    try {
      await createCarrier({ nombre: normalizedName, activo: true });
      setIsFormOpen(false);
      setCarrierName("");
      setFormError(null);
      setErrorSource("load");
    } catch (caughtError) {
      setActionError(
        carrierErrorMessage(normalizeCatalogRepositoryError(caughtError)),
      );
    } finally {
      mutationLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const toggleCarrier = async (carrier: CarrierMaster) => {
    if (
      !canManage ||
      mutationLockRef.current ||
      isSubmitting ||
      isMutating
    ) {
      return;
    }

    if (
      carrier.activo &&
      !window.confirm(
        `¿Está seguro de que desea desactivar al transportista "${carrier.nombre}"?`,
      )
    ) {
      return;
    }

    mutationLockRef.current = true;
    setErrorSource("action");
    setIsSubmitting(true);
    setActionError(null);
    try {
      await setCarrierActive(carrier.supabaseId, !carrier.activo);
      setErrorSource("load");
    } catch (caughtError) {
      setActionError(
        carrierErrorMessage(normalizeCatalogRepositoryError(caughtError)),
      );
    } finally {
      mutationLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const refreshCarriers = () => {
    setActionError(null);
    setErrorSource("load");
    void refresh().catch(() => undefined);
  };

  if (!isSupabaseAvailable) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"
      >
        El catálogo Cloud de transportistas no está disponible.
      </div>
    );
  }

  const loadError =
    errorSource === "load" ? carrierErrorMessage(error) : null;
  const synchronizationWarning = carrierErrorMessage(syncError);

  return (
    <div className="min-w-0 space-y-4 animate-fadeIn">
      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200"
        >
          {loadError}
        </div>
      )}
      {actionError && !isFormOpen && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200"
        >
          {actionError}
        </div>
      )}
      {synchronizationWarning && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100"
        >
          Guardado confirmado; no se pudo resincronizar:{" "}
          {synchronizationWarning}
        </div>
      )}

      <CarrierList
        carriers={carriers}
        canManage={canManage}
        isLoading={isLoading}
        isMutating={isBusy}
        hasLoadError={Boolean(loadError)}
        onCreate={openForm}
        onToggleActive={(carrier) => void toggleCarrier(carrier)}
        onRefresh={refreshCarriers}
      />

      <CarrierFormModal
        open={isFormOpen}
        value={carrierName}
        error={formError ?? actionError}
        isSaving={isBusy}
        onValueChange={(value) => {
          setCarrierName(value);
          setFormError(null);
          setActionError(null);
        }}
        onSave={() => void submitCarrier()}
        onCancel={closeForm}
      />
    </div>
  );
}
