import { useEffect, useMemo, useRef, useState } from "react";
import { isAdmin } from "../../config/roles";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import type { AuthUser } from "../../types";
import type { CarrierMaster } from "../../types/carriers";
import {
  type CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import { CarrierFormModal } from "./CarrierFormModal";
import {
  CarrierList,
  type CarrierStatusFilter,
} from "./CarrierList";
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
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const {
    carriers,
    isLoading,
    isMutating,
    error,
    syncError,
    isSupabaseAvailable,
    refresh,
    createCarrier,
    updateCarrier,
    setCarrierActive,
  } = useCarriers();
  const [carrierFormMode, setCarrierFormMode] = useState<
    "create" | "edit" | null
  >(null);
  const [editingCarrierId, setEditingCarrierId] = useState<string | null>(null);
  const [carrierSearch, setCarrierSearch] = useState("");
  const [carrierStatusFilter, setCarrierStatusFilter] =
    useState<CarrierStatusFilter>("all");
  const [carrierName, setCarrierName] = useState("");
  const [carrierFormError, setCarrierFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorSource, setErrorSource] = useState<"load" | "action">("load");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const mutationLockRef = useRef(false);
  const successTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const canManage = isAdmin(currentUser?.role);
  const isBusy = isSubmitting || isMutating;
  const normalizedCarrierSearch = carrierSearch.trim().toLowerCase();
  const filteredCarriers = useMemo(
    () =>
      carriers
        .filter(
          (carrier) =>
            normalizedCarrierSearch === "" ||
            carrier.id_transportista
              .toLowerCase()
              .includes(normalizedCarrierSearch) ||
            carrier.nombre.toLowerCase().includes(normalizedCarrierSearch),
        )
        .filter(
          (carrier) =>
            carrierStatusFilter === "all" ||
            (carrierStatusFilter === "active" && carrier.activo) ||
            (carrierStatusFilter === "inactive" && !carrier.activo),
        ),
    [carrierStatusFilter, carriers, normalizedCarrierSearch],
  );
  const editingCarrier =
    carrierFormMode === "edit" && editingCarrierId
      ? carriers.find(
          (carrier) => carrier.supabaseId === editingCarrierId,
        ) ?? null
      : null;

  const resetCarrierForm = () => {
    setCarrierFormMode(null);
    setEditingCarrierId(null);
    setCarrierName("");
    setCarrierFormError(null);
  };

  const clearSuccess = () => {
    if (successTimeoutRef.current) {
      clearTimeout(successTimeoutRef.current);
      successTimeoutRef.current = null;
    }
    if (isMountedRef.current) {
      setSuccessMessage(null);
    }
  };

  const showSuccess = (message: string) => {
    if (!isMountedRef.current) return;
    if (successTimeoutRef.current) {
      clearTimeout(successTimeoutRef.current);
    }
    setSuccessMessage(message);
    successTimeoutRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        setSuccessMessage(null);
      }
      successTimeoutRef.current = null;
    }, 4000);
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (successTimeoutRef.current) {
        clearTimeout(successTimeoutRef.current);
        successTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (
      carrierFormMode === "edit" &&
      editingCarrierId &&
      !editingCarrier &&
      !isBusy
    ) {
      setCarrierFormMode(null);
      setEditingCarrierId(null);
      setCarrierName("");
      setCarrierFormError(null);
    }
  }, [carrierFormMode, editingCarrierId, editingCarrier, isBusy]);

  const openCreateCarrierModal = () => {
    if (!canManage || mutationLockRef.current || isBusy) return;
    clearSuccess();
    setCarrierFormMode("create");
    setEditingCarrierId(null);
    setCarrierName("");
    setCarrierFormError(null);
    setActionError(null);
  };

  const openEditCarrierModal = (supabaseId: string) => {
    if (!canManage || mutationLockRef.current || isBusy) return;
    const carrier = carriers.find((item) => item.supabaseId === supabaseId);
    if (!carrier) return;

    clearSuccess();
    setCarrierFormMode("edit");
    setEditingCarrierId(carrier.supabaseId);
    setCarrierName(carrier.nombre);
    setCarrierFormError(null);
    setActionError(null);
  };

  const closeCarrierForm = () => {
    if (mutationLockRef.current || isBusy) return;
    resetCarrierForm();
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

    const formMode = carrierFormMode;
    const currentEditingCarrier =
      formMode === "edit" && editingCarrierId
        ? carriers.find(
            (carrier) => carrier.supabaseId === editingCarrierId,
          ) ?? null
        : null;
    if (
      formMode === null ||
      (formMode === "edit" && !currentEditingCarrier)
    ) {
      resetCarrierForm();
      return;
    }

    setCarrierFormError(null);
    setActionError(null);
    const normalizedName = carrierName.trim();
    const nameLength = Array.from(normalizedName).length;
    if (nameLength === 0 || nameLength > 160) {
      setCarrierFormError("El nombre del transportista no es válido.");
      return;
    }

    clearSuccess();
    mutationLockRef.current = true;
    setErrorSource("action");
    setIsSubmitting(true);
    try {
      if (formMode === "create") {
        const createdCarrier = await createCarrier({
          nombre: normalizedName,
          activo: true,
        });
        resetCarrierForm();
        setErrorSource("load");
        showCreationSuccess({
          title: "Transportista creado correctamente",
          message: `${createdCarrier.nombre} fue registrado con éxito.`,
        });
      } else {
        await updateCarrier(currentEditingCarrier.supabaseId, {
          nombre: normalizedName,
          activo: currentEditingCarrier.activo,
        });
        resetCarrierForm();
        setErrorSource("load");
        showSuccess("Transportista actualizado correctamente.");
      }
    } catch (caughtError) {
      setCarrierFormError(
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
      isMutating ||
      carrierFormMode !== null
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

    const nextActive = !carrier.activo;
    clearSuccess();
    mutationLockRef.current = true;
    setErrorSource("action");
    setIsSubmitting(true);
    setActionError(null);
    try {
      await setCarrierActive(carrier.supabaseId, nextActive);
      setErrorSource("load");
      showSuccess(
        nextActive
          ? "Transportista activado correctamente."
          : "Transportista desactivado correctamente.",
      );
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
        className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
      >
        El catálogo de transportistas no está disponible.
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
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
        >
          {loadError}
        </div>
      )}
      {actionError && carrierFormMode === null && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
        >
          {actionError}
        </div>
      )}
      {successMessage && (
        <div
          role="status"
          className="min-w-0 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300"
        >
          {successMessage}
        </div>
      )}
      {synchronizationWarning && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300"
        >
          Guardado confirmado; no se pudo resincronizar:{" "}
          {synchronizationWarning}
        </div>
      )}

      <CarrierList
        carriers={filteredCarriers}
        totalCarrierCount={carriers.length}
        search={carrierSearch}
        statusFilter={carrierStatusFilter}
        canManage={canManage}
        isLoading={isLoading}
        isMutating={isBusy}
        hasLoadError={Boolean(loadError)}
        onSearchChange={setCarrierSearch}
        onStatusFilterChange={setCarrierStatusFilter}
        onCreate={openCreateCarrierModal}
        onEdit={openEditCarrierModal}
        onToggleActive={(carrier) => void toggleCarrier(carrier)}
        onRefresh={refreshCarriers}
      />

      <CarrierFormModal
        open={carrierFormMode !== null}
        mode={carrierFormMode ?? "create"}
        carrier={editingCarrier}
        value={carrierName}
        error={carrierFormError}
        isSaving={isBusy}
        onValueChange={(value) => {
          setCarrierName(value);
          setCarrierFormError(null);
        }}
        onSave={() => void submitCarrier()}
        onCancel={closeCarrierForm}
      />
    </div>
  );
}
