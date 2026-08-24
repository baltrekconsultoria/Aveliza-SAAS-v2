import { useEffect, useMemo, useRef, useState } from "react";
import { isAdmin } from "../../config/roles";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import type { AuthUser } from "../../types";
import type { DestinationMaster } from "../../types/destinations";
import {
  type CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import { DestinationFormModal } from "./DestinationFormModal";
import {
  DestinationList,
  type DestinationStatusFilter,
} from "./DestinationList";
import { useDestinations } from "./useDestinations";

interface DestinationsPageProps {
  currentUser: AuthUser | null;
}

function destinationErrorMessage(
  error: CatalogRepositoryError | null,
): string | null {
  if (!error) return null;

  switch (error.code) {
    case "invalid_name":
      return "El nombre del destino no es válido.";
    case "duplicate_destination_name":
      return "Ya existe un destino con ese nombre.";
    case "duplicate_destination_code":
      return "No se pudo generar un código único para el destino.";
    case "code_sequence_exhausted":
      return "No se pudo generar un nuevo código de destino.";
    case "no_result":
      return "El destino ya no existe o fue modificado.";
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

export function DestinationsPage({ currentUser }: DestinationsPageProps) {
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const {
    destinations,
    isLoading,
    isMutating,
    error,
    syncError,
    isSupabaseAvailable,
    refresh,
    createDestination,
    updateDestination,
    setDestinationActive,
  } = useDestinations();
  const [destinationFormMode, setDestinationFormMode] = useState<
    "create" | "edit" | null
  >(null);
  const [editingDestinationId, setEditingDestinationId] = useState<string | null>(null);
  const [destinationSearch, setDestinationSearch] = useState("");
  const [destinationStatusFilter, setDestinationStatusFilter] =
    useState<DestinationStatusFilter>("all");
  const [destinationName, setDestinationName] = useState("");
  const [destinationFormError, setDestinationFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorSource, setErrorSource] = useState<"load" | "action">("load");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const mutationLockRef = useRef(false);
  const successTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const canManage = isAdmin(currentUser?.role);
  const isBusy = isSubmitting || isMutating;
  const normalizedDestinationSearch = destinationSearch.trim().toLowerCase();
  const filteredDestinations = useMemo(
    () =>
      destinations
        .filter(
          (destination) =>
            normalizedDestinationSearch === "" ||
            destination.id_destino
              .toLowerCase()
              .includes(normalizedDestinationSearch) ||
            destination.nombre.toLowerCase().includes(normalizedDestinationSearch),
        )
        .filter(
          (destination) =>
            destinationStatusFilter === "all" ||
            (destinationStatusFilter === "active" && destination.activo) ||
            (destinationStatusFilter === "inactive" && !destination.activo),
        ),
    [destinationStatusFilter, destinations, normalizedDestinationSearch],
  );
  const editingDestination =
    destinationFormMode === "edit" && editingDestinationId
      ? destinations.find(
          (destination) => destination.supabaseId === editingDestinationId,
        ) ?? null
      : null;

  const resetDestinationForm = () => {
    setDestinationFormMode(null);
    setEditingDestinationId(null);
    setDestinationName("");
    setDestinationFormError(null);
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
      destinationFormMode === "edit" &&
      editingDestinationId &&
      !editingDestination &&
      !isBusy
    ) {
      setDestinationFormMode(null);
      setEditingDestinationId(null);
      setDestinationName("");
      setDestinationFormError(null);
    }
  }, [destinationFormMode, editingDestinationId, editingDestination, isBusy]);

  const openCreateDestinationModal = () => {
    if (!canManage || mutationLockRef.current || isBusy) return;
    clearSuccess();
    setDestinationFormMode("create");
    setEditingDestinationId(null);
    setDestinationName("");
    setDestinationFormError(null);
    setActionError(null);
  };

  const openEditDestinationModal = (supabaseId: string) => {
    if (!canManage || mutationLockRef.current || isBusy) return;
    const destination = destinations.find((item) => item.supabaseId === supabaseId);
    if (!destination) return;

    clearSuccess();
    setDestinationFormMode("edit");
    setEditingDestinationId(destination.supabaseId);
    setDestinationName(destination.nombre);
    setDestinationFormError(null);
    setActionError(null);
  };

  const closeDestinationForm = () => {
    if (mutationLockRef.current || isBusy) return;
    resetDestinationForm();
    setActionError(null);
  };

  const submitDestination = async () => {
    if (
      !canManage ||
      mutationLockRef.current ||
      isSubmitting ||
      isMutating
    ) {
      return;
    }

    const formMode = destinationFormMode;
    const currentEditingDestination =
      formMode === "edit" && editingDestinationId
        ? destinations.find(
            (destination) => destination.supabaseId === editingDestinationId,
          ) ?? null
        : null;
    if (
      formMode === null ||
      (formMode === "edit" && !currentEditingDestination)
    ) {
      resetDestinationForm();
      return;
    }

    setDestinationFormError(null);
    setActionError(null);
    const normalizedName = destinationName.trim();
    const nameLength = Array.from(normalizedName).length;
    if (nameLength === 0 || nameLength > 160) {
      setDestinationFormError("El nombre del destino no es válido.");
      return;
    }

    clearSuccess();
    mutationLockRef.current = true;
    setErrorSource("action");
    setIsSubmitting(true);
    try {
      if (formMode === "create") {
        const createdDestination = await createDestination({
          nombre: normalizedName,
          activo: true,
        });
        resetDestinationForm();
        setErrorSource("load");
        showCreationSuccess({
          title: "Destino creado correctamente",
          message: `${createdDestination.nombre} fue registrado con éxito.`,
        });
      } else {
        await updateDestination(currentEditingDestination.supabaseId, {
          nombre: normalizedName,
          activo: currentEditingDestination.activo,
        });
        resetDestinationForm();
        setErrorSource("load");
        showSuccess("Destino actualizado correctamente.");
      }
    } catch (caughtError) {
      setDestinationFormError(
        destinationErrorMessage(normalizeCatalogRepositoryError(caughtError)),
      );
    } finally {
      mutationLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const toggleDestination = async (destination: DestinationMaster) => {
    if (
      !canManage ||
      mutationLockRef.current ||
      isSubmitting ||
      isMutating ||
      destinationFormMode !== null
    ) {
      return;
    }

    if (
      destination.activo &&
      !window.confirm(
        `¿Está seguro de que desea desactivar el destino "${destination.nombre}"?`,
      )
    ) {
      return;
    }

    const nextActive = !destination.activo;
    clearSuccess();
    mutationLockRef.current = true;
    setErrorSource("action");
    setIsSubmitting(true);
    setActionError(null);
    try {
      await setDestinationActive(destination.supabaseId, nextActive);
      setErrorSource("load");
      showSuccess(
        nextActive
          ? "Destino activado correctamente."
          : "Destino desactivado correctamente.",
      );
    } catch (caughtError) {
      setActionError(
        destinationErrorMessage(normalizeCatalogRepositoryError(caughtError)),
      );
    } finally {
      mutationLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const refreshDestinations = () => {
    setActionError(null);
    setErrorSource("load");
    void refresh().catch(() => undefined);
  };

  // Defense-in-depth: this module is administrator-only (navigation.ts
  // roles + the RoleGuard route wrapper already keep any other role from
  // reaching this route). Never render the catalog list/administration UI
  // for a non-administrator even if this component were somehow mounted
  // outside that guard - RLS backs this up server-side regardless, but the
  // UI must not depend solely on hidden buttons per the project's real
  // security pattern.
  if (!canManage) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
      >
        No tienes permisos para administrar el catálogo de destinos.
      </div>
    );
  }

  if (!isSupabaseAvailable) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
      >
        El catálogo de destinos no está disponible.
      </div>
    );
  }

  const loadError =
    errorSource === "load" ? destinationErrorMessage(error) : null;
  const synchronizationWarning = destinationErrorMessage(syncError);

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
      {actionError && destinationFormMode === null && (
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

      <DestinationList
        destinations={filteredDestinations}
        totalDestinationCount={destinations.length}
        search={destinationSearch}
        statusFilter={destinationStatusFilter}
        canManage={canManage}
        isLoading={isLoading}
        isMutating={isBusy}
        hasLoadError={Boolean(loadError)}
        onSearchChange={setDestinationSearch}
        onStatusFilterChange={setDestinationStatusFilter}
        onCreate={openCreateDestinationModal}
        onEdit={openEditDestinationModal}
        onToggleActive={(destination) => void toggleDestination(destination)}
        onRefresh={refreshDestinations}
      />

      <DestinationFormModal
        open={destinationFormMode !== null}
        mode={destinationFormMode ?? "create"}
        destination={editingDestination}
        value={destinationName}
        error={destinationFormError}
        isSaving={isBusy}
        onValueChange={(value) => {
          setDestinationName(value);
          setDestinationFormError(null);
        }}
        onSave={() => void submitDestination()}
        onCancel={closeDestinationForm}
      />
    </div>
  );
}
