import { useEffect, useMemo, useRef, useState } from "react";
import { isAdmin } from "../../config/roles";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import type { AuthUser } from "../../types";
import type { OriginMaster } from "../../types/origins";
import {
  type CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import { OriginFormModal } from "./OriginFormModal";
import { OriginList, type OriginStatusFilter } from "./OriginList";
import { useOrigins } from "./useOrigins";

interface OriginsPageProps {
  currentUser: AuthUser | null;
}

function originErrorMessage(
  error: CatalogRepositoryError | null,
): string | null {
  if (!error) return null;

  switch (error.code) {
    case "invalid_name":
      return "El nombre del origen no es válido.";
    case "duplicate_origin_name":
      return "Ya existe un origen con ese nombre.";
    case "duplicate_origin_code":
      return "No se pudo generar un código único para el origen.";
    case "code_sequence_exhausted":
      return "No se pudo generar un nuevo código de origen.";
    case "no_result":
      return "El origen ya no existe o fue modificado.";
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

export function OriginsPage({ currentUser }: OriginsPageProps) {
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const {
    origins,
    isLoading,
    isMutating,
    error,
    syncError,
    isSupabaseAvailable,
    refresh,
    createOrigin,
    updateOrigin,
    setOriginActive,
  } = useOrigins();
  const [originFormMode, setOriginFormMode] = useState<
    "create" | "edit" | null
  >(null);
  const [editingOriginId, setEditingOriginId] = useState<string | null>(null);
  const [originSearch, setOriginSearch] = useState("");
  const [originStatusFilter, setOriginStatusFilter] =
    useState<OriginStatusFilter>("all");
  const [originName, setOriginName] = useState("");
  const [originFormError, setOriginFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorSource, setErrorSource] = useState<"load" | "action">("load");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const mutationLockRef = useRef(false);
  const successTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const canManage = isAdmin(currentUser?.role);
  const isBusy = isSubmitting || isMutating;
  const normalizedOriginSearch = originSearch.trim().toLowerCase();
  const filteredOrigins = useMemo(
    () =>
      origins
        .filter(
          (origin) =>
            normalizedOriginSearch === "" ||
            origin.id_origen.toLowerCase().includes(normalizedOriginSearch) ||
            origin.nombre.toLowerCase().includes(normalizedOriginSearch),
        )
        .filter(
          (origin) =>
            originStatusFilter === "all" ||
            (originStatusFilter === "active" && origin.activo) ||
            (originStatusFilter === "inactive" && !origin.activo),
        ),
    [originStatusFilter, origins, normalizedOriginSearch],
  );
  const editingOrigin =
    originFormMode === "edit" && editingOriginId
      ? origins.find((origin) => origin.supabaseId === editingOriginId) ?? null
      : null;

  const resetOriginForm = () => {
    setOriginFormMode(null);
    setEditingOriginId(null);
    setOriginName("");
    setOriginFormError(null);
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
      originFormMode === "edit" &&
      editingOriginId &&
      !editingOrigin &&
      !isBusy
    ) {
      setOriginFormMode(null);
      setEditingOriginId(null);
      setOriginName("");
      setOriginFormError(null);
    }
  }, [originFormMode, editingOriginId, editingOrigin, isBusy]);

  const openCreateOriginModal = () => {
    if (!canManage || mutationLockRef.current || isBusy) return;
    clearSuccess();
    setOriginFormMode("create");
    setEditingOriginId(null);
    setOriginName("");
    setOriginFormError(null);
    setActionError(null);
  };

  const openEditOriginModal = (supabaseId: string) => {
    if (!canManage || mutationLockRef.current || isBusy) return;
    const origin = origins.find((item) => item.supabaseId === supabaseId);
    if (!origin) return;

    clearSuccess();
    setOriginFormMode("edit");
    setEditingOriginId(origin.supabaseId);
    setOriginName(origin.nombre);
    setOriginFormError(null);
    setActionError(null);
  };

  const closeOriginForm = () => {
    if (mutationLockRef.current || isBusy) return;
    resetOriginForm();
    setActionError(null);
  };

  const submitOrigin = async () => {
    if (!canManage || mutationLockRef.current || isSubmitting || isMutating) {
      return;
    }

    const formMode = originFormMode;
    const currentEditingOrigin =
      formMode === "edit" && editingOriginId
        ? origins.find((origin) => origin.supabaseId === editingOriginId) ??
          null
        : null;
    if (formMode === null || (formMode === "edit" && !currentEditingOrigin)) {
      resetOriginForm();
      return;
    }

    setOriginFormError(null);
    setActionError(null);
    const normalizedName = originName.trim();
    const nameLength = Array.from(normalizedName).length;
    if (nameLength === 0 || nameLength > 160) {
      setOriginFormError("El nombre del origen no es válido.");
      return;
    }

    clearSuccess();
    mutationLockRef.current = true;
    setErrorSource("action");
    setIsSubmitting(true);
    try {
      if (formMode === "create") {
        const createdOrigin = await createOrigin({
          nombre: normalizedName,
          activo: true,
        });
        resetOriginForm();
        setErrorSource("load");
        showCreationSuccess({
          title: "Origen creado correctamente",
          message: `${createdOrigin.nombre} fue registrado con éxito.`,
        });
      } else {
        await updateOrigin(currentEditingOrigin.supabaseId, {
          nombre: normalizedName,
          activo: currentEditingOrigin.activo,
        });
        resetOriginForm();
        setErrorSource("load");
        showSuccess("Origen actualizado correctamente.");
      }
    } catch (caughtError) {
      setOriginFormError(
        originErrorMessage(normalizeCatalogRepositoryError(caughtError)),
      );
    } finally {
      mutationLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const toggleOrigin = async (origin: OriginMaster) => {
    if (
      !canManage ||
      mutationLockRef.current ||
      isSubmitting ||
      isMutating ||
      originFormMode !== null
    ) {
      return;
    }

    if (
      origin.activo &&
      !window.confirm(
        `¿Está seguro de que desea desactivar el origen "${origin.nombre}"?`,
      )
    ) {
      return;
    }

    const nextActive = !origin.activo;
    clearSuccess();
    mutationLockRef.current = true;
    setErrorSource("action");
    setIsSubmitting(true);
    setActionError(null);
    try {
      await setOriginActive(origin.supabaseId, nextActive);
      setErrorSource("load");
      showSuccess(
        nextActive
          ? "Origen activado correctamente."
          : "Origen desactivado correctamente.",
      );
    } catch (caughtError) {
      setActionError(
        originErrorMessage(normalizeCatalogRepositoryError(caughtError)),
      );
    } finally {
      mutationLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const refreshOrigins = () => {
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
        No tienes permisos para administrar el catálogo de orígenes.
      </div>
    );
  }

  if (!isSupabaseAvailable) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
      >
        El catálogo de orígenes no está disponible.
      </div>
    );
  }

  const loadError = errorSource === "load" ? originErrorMessage(error) : null;
  const synchronizationWarning = originErrorMessage(syncError);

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
      {actionError && originFormMode === null && (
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

      <OriginList
        origins={filteredOrigins}
        totalOriginCount={origins.length}
        search={originSearch}
        statusFilter={originStatusFilter}
        canManage={canManage}
        isLoading={isLoading}
        isMutating={isBusy}
        hasLoadError={Boolean(loadError)}
        onSearchChange={setOriginSearch}
        onStatusFilterChange={setOriginStatusFilter}
        onCreate={openCreateOriginModal}
        onEdit={openEditOriginModal}
        onToggleActive={(origin) => void toggleOrigin(origin)}
        onRefresh={refreshOrigins}
      />

      <OriginFormModal
        open={originFormMode !== null}
        mode={originFormMode ?? "create"}
        origin={editingOrigin}
        value={originName}
        error={originFormError}
        isSaving={isBusy}
        onValueChange={(value) => {
          setOriginName(value);
          setOriginFormError(null);
        }}
        onSave={() => void submitOrigin()}
        onCancel={closeOriginForm}
      />
    </div>
  );
}
