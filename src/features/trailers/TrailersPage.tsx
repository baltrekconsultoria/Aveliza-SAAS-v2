import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_PAGE_SIZE, usePagination } from "../../components/Pagination";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import type { AuthUser } from "../../types";
import type {
  CreateTrailerInput,
  FleetAssetStatus,
  TrailerAssetType,
  TrailerMaster,
} from "../../types/fleetCloud";
import { useCarriers } from "../carriers/useCarriers";
import {
  type CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import {
  TrailerFormModal,
  type CurrentCarrierOption,
  type TrailerFormErrors,
  type TrailerFormField,
  type TrailerFormValues,
} from "./TrailerFormModal";
import {
  TrailerList,
  TRAILER_TYPE_LABELS,
  type TrailerCarrierFilter,
  type TrailerCarrierFilterOption,
  type TrailerStatusFilter,
  type TrailerTypeFilter,
} from "./TrailerList";
import { canManageTrailers } from "./trailerPermissions";
import { useTrailers } from "./useTrailers";

interface TrailersPageProps {
  currentUser: AuthUser | null;
}

const TRAILER_ASSET_TYPES: ReadonlySet<string> = new Set([
  "trailer",
  "container",
  "other",
]);

const EMPTY_FORM: TrailerFormValues = {
  tipoActivo: "trailer",
  placa: "",
  descripcion: "",
  carrierId: "",
  capacidadJabas: "",
  capacidadMaximaKg: "",
};

function unicodeLength(value: string): number {
  return Array.from(value).length;
}

function isTrailerAssetType(
  value: string,
): value is TrailerAssetType {
  return TRAILER_ASSET_TYPES.has(value);
}

function trailerErrorMessage(
  error: CatalogRepositoryError | null,
): string | null {
  if (!error) return null;
  const messages: Record<string, string> = {
    invalid_id: "El activo seleccionado no es válido.",
    invalid_carrier: "El transportista seleccionado no es válido.",
    invalid_plate: "La placa no es válida.",
    invalid_description: "La descripción no es válida.",
    invalid_asset_type: "El tipo de activo no es válido.",
    invalid_status: "El estado seleccionado no es válido.",
    invalid_capacity_crates:
      "La capacidad de jabas debe ser un número mayor a cero.",
    invalid_max_payload_kg:
      "La capacidad máxima de carga debe ser un número mayor a cero.",
    duplicate_trailer_plate: "Ya existe un activo con esa placa.",
    duplicate_trailer_code:
      "No se pudo generar un código único para el activo.",
    code_sequence_exhausted:
      "No se pudo generar un nuevo código de activo.",
    no_result: "El activo ya no existe o fue modificado.",
    unauthenticated:
      "Su sesión ya no es válida. Inicie sesión nuevamente.",
    forbidden: "No tiene permisos para realizar esta operación.",
    connection: "No se pudo conectar con el servidor.",
    unavailable:
      "El catálogo de activos remolcados no está disponible.",
    unknown: "No se pudo completar la operación.",
  };
  return messages[error.code] ?? messages.unknown;
}

function carrierErrorMessage(
  error: CatalogRepositoryError | null,
): string | null {
  if (!error) return null;
  if (error.code === "connection") {
    return "No se pudo cargar Transportistas. Puede guardar el activo sin transportista.";
  }
  if (error.code === "unauthenticated") {
    return "No se pudo cargar Transportistas porque la sesión ya no es válida.";
  }
  if (error.code === "forbidden") {
    return "No tiene permisos para consultar Transportistas.";
  }
  return "No se pudo cargar Transportistas. Puede guardar el activo sin transportista.";
}

function trailerFormErrorField(
  error: CatalogRepositoryError,
): TrailerFormField | "general" {
  switch (error.code) {
    case "invalid_plate":
    case "duplicate_trailer_plate":
      return "placa";
    case "invalid_description":
      return "descripcion";
    case "invalid_asset_type":
      return "tipoActivo";
    case "invalid_carrier":
      return "carrierId";
    case "invalid_capacity_crates":
      return "capacidadJabas";
    case "invalid_max_payload_kg":
      return "capacidadMaximaKg";
    default:
      return "general";
  }
}

function parsePositiveNumberField(
  value: string,
): { value: number | null; isValid: boolean } {
  const trimmed = value.trim();
  if (trimmed === "") return { value: null, isValid: true };
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { value: null, isValid: false };
  }
  return { value: parsed, isValid: true };
}

function validateForm(
  values: TrailerFormValues,
  allowedCarrierIds: ReadonlySet<string>,
): {
  errors: TrailerFormErrors;
  input: CreateTrailerInput | null;
} {
  const errors: TrailerFormErrors = {};
  const placa = values.placa.trim().toUpperCase();
  const descripcion = values.descripcion.trim();

  if (!isTrailerAssetType(values.tipoActivo)) {
    errors.tipoActivo = "El tipo de activo no es válido.";
  }
  if (unicodeLength(placa) > 40) {
    errors.placa =
      "La placa no puede superar 40 caracteres.";
  }
  if (unicodeLength(descripcion) > 240) {
    errors.descripcion =
      "La descripción no puede superar 240 caracteres.";
  }
  if (
    values.carrierId &&
    !allowedCarrierIds.has(values.carrierId)
  ) {
    errors.carrierId =
      "Seleccione un transportista activo disponible o Sin transportista.";
  }

  const capacidadJabas = parsePositiveNumberField(values.capacidadJabas);
  if (!capacidadJabas.isValid || capacidadJabas.value === null) {
    errors.capacidadJabas =
      "La capacidad de jabas es obligatoria y debe ser un número mayor a cero.";
  }
  const capacidadMaximaKg = parsePositiveNumberField(
    values.capacidadMaximaKg,
  );
  if (!capacidadMaximaKg.isValid || capacidadMaximaKg.value === null) {
    errors.capacidadMaximaKg =
      "La capacidad máxima de carga es obligatoria y debe ser un número mayor a cero.";
  }

  if (Object.keys(errors).length > 0) {
    return { errors, input: null };
  }

  return {
    errors,
    input: {
      carrierId: values.carrierId || null,
      placa: placa || null,
      tipoActivo: values.tipoActivo,
      descripcion: descripcion || null,
      estado: "active",
      capacidadJabas: capacidadJabas.value,
      capacidadMaximaKg: capacidadMaximaKg.value,
    },
  };
}

export function TrailersPage({
  currentUser,
}: TrailersPageProps) {
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const {
    trailers,
    isLoading,
    isMutating,
    error,
    syncError,
    isSupabaseAvailable,
    refresh,
    createTrailer,
    updateTrailer,
    setTrailerStatus,
  } = useTrailers();
  const {
    carriers,
    isLoading: isLoadingCarriers,
    error: carriersError,
  } = useCarriers();
  const [formMode, setFormMode] =
    useState<"create" | "edit" | null>(null);
  const [editingTrailer, setEditingTrailer] =
    useState<TrailerMaster | null>(null);
  const [formValues, setFormValues] =
    useState<TrailerFormValues>(EMPTY_FORM);
  const [formErrors, setFormErrors] =
    useState<TrailerFormErrors>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<TrailerStatusFilter>("all");
  const [typeFilter, setTypeFilter] =
    useState<TrailerTypeFilter>("all");
  const [carrierFilter, setCarrierFilter] =
    useState<TrailerCarrierFilter>({ kind: "all" });
  const [successMessage, setSuccessMessage] =
    useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] =
    useState<string | null>(null);
  const [errorSource, setErrorSource] =
    useState<"load" | "action">("load");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const mutationLockRef = useRef(false);
  const isMountedRef = useRef(true);
  const successTimeoutRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);
  const canManage = canManageTrailers(currentUser);
  const isBusy = isSubmitting || isMutating;

  const activeCarriers = useMemo(
    () => carriers.filter((carrier) => carrier.activo),
    [carriers],
  );
  const activeCarrierIds = useMemo(
    () =>
      new Set(
        activeCarriers.map((carrier) => carrier.supabaseId),
      ),
    [activeCarriers],
  );
  const carrierDirectory = useMemo(
    () =>
      new Map(
        carriers.map((carrier) => [
          carrier.supabaseId,
          carrier,
        ]),
      ),
    [carriers],
  );
  const carrierFilterOptions =
    useMemo<TrailerCarrierFilterOption[]>(
      () =>
        carriers.map((carrier) => ({
          supabaseId: carrier.supabaseId,
          label: `${carrier.id_transportista} · ${carrier.nombre}${
            carrier.activo ? "" : " (Inactivo)"
          }`,
        })),
      [carriers],
    );
  const hasUnavailableCarrier = useMemo(
    () =>
      trailers.some(
        (trailer) =>
          Boolean(trailer.carrierId) &&
          !carrierDirectory.has(trailer.carrierId),
      ),
    [carrierDirectory, trailers],
  );
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filteredTrailers = useMemo(
    () =>
      trailers.filter((trailer) => {
        const carrier = trailer.carrierId
          ? carrierDirectory.get(trailer.carrierId)
          : undefined;
        const matchesSearch =
          !normalizedSearch ||
          [
            trailer.codigo,
            trailer.placa ?? "",
            trailer.descripcion ?? "",
            trailer.tipoActivo,
            TRAILER_TYPE_LABELS[trailer.tipoActivo],
            carrier?.id_transportista ?? "",
            carrier?.nombre ?? "",
          ].some((value) =>
            value
              .toLocaleLowerCase()
              .includes(normalizedSearch),
          );
        const matchesStatus =
          statusFilter === "all" ||
          trailer.estado === statusFilter;
        const matchesType =
          typeFilter === "all" ||
          trailer.tipoActivo === typeFilter;
        const matchesCarrier =
          carrierFilter.kind === "all" ||
          (carrierFilter.kind === "none" &&
            trailer.carrierId === null) ||
          (carrierFilter.kind === "unavailable" &&
            Boolean(trailer.carrierId) &&
            !carrierDirectory.has(trailer.carrierId)) ||
          (carrierFilter.kind === "carrier" &&
            trailer.carrierId === carrierFilter.carrierId);
        return (
          matchesSearch &&
          matchesStatus &&
          matchesType &&
          matchesCarrier
        );
      }),
    [
      carrierDirectory,
      carrierFilter,
      normalizedSearch,
      statusFilter,
      trailers,
      typeFilter,
    ],
  );
  // Pagination is applied AFTER search + filters, over filteredTrailers -
  // never before. Resets to page 1 on any search/filter/pageSize change;
  // clamps back into range on its own if the filtered set shrinks (a
  // create/deactivate/refresh) so a stale page index can never render empty.
  const [trailerPageSize, setTrailerPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const {
    page: trailerPage,
    pageItems: paginatedTrailers,
    setPage: setTrailerPage,
  } = usePagination<TrailerMaster>(filteredTrailers, trailerPageSize, [
    normalizedSearch,
    statusFilter,
    typeFilter,
    carrierFilter,
  ]);
  const hasActiveFilters =
    normalizedSearch !== "" ||
    statusFilter !== "all" ||
    typeFilter !== "all" ||
    carrierFilter.kind !== "all";
  const currentCarrierOption =
    useMemo<CurrentCarrierOption | null>(() => {
      if (
        formMode !== "edit" ||
        !editingTrailer?.carrierId ||
        activeCarrierIds.has(editingTrailer.carrierId)
      ) {
        return null;
      }
      const carrier = carrierDirectory.get(
        editingTrailer.carrierId,
      );
      return {
        supabaseId: editingTrailer.carrierId,
        label: carrier
          ? `${carrier.id_transportista} · ${carrier.nombre} (Inactivo)`
          : "Transportista no disponible",
      };
    }, [
      activeCarrierIds,
      carrierDirectory,
      editingTrailer,
      formMode,
    ]);
  const allowedCarrierIds = useMemo(() => {
    const ids = new Set(activeCarrierIds);
    if (formMode === "edit" && editingTrailer?.carrierId) {
      ids.add(editingTrailer.carrierId);
    }
    return ids;
  }, [activeCarrierIds, editingTrailer, formMode]);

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
      successTimeoutRef.current = null;
      if (isMountedRef.current) {
        setSuccessMessage(null);
      }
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
    if (errorSource === "load" && error) {
      setLoadError(trailerErrorMessage(error));
    }
  }, [error, errorSource]);

  const resetForm = () => {
    setFormMode(null);
    setEditingTrailer(null);
    setFormValues({ ...EMPTY_FORM });
    setFormErrors({});
  };

  const openCreateForm = () => {
    if (!canManage || mutationLockRef.current || isBusy) return;
    clearSuccess();
    setActionError(null);
    setFormValues({ ...EMPTY_FORM });
    setFormErrors({});
    setEditingTrailer(null);
    setFormMode("create");
  };

  const openEditForm = (trailer: TrailerMaster) => {
    if (!canManage || mutationLockRef.current || isBusy) return;
    clearSuccess();
    setActionError(null);
    setFormErrors({});
    setEditingTrailer(trailer);
    setFormValues({
      tipoActivo: trailer.tipoActivo,
      placa: trailer.placa ?? "",
      descripcion: trailer.descripcion ?? "",
      carrierId: trailer.carrierId ?? "",
      capacidadJabas:
        trailer.capacidadJabas === null ? "" : String(trailer.capacidadJabas),
      capacidadMaximaKg:
        trailer.capacidadMaximaKg === null
          ? ""
          : String(trailer.capacidadMaximaKg),
    });
    setFormMode("edit");
  };

  const closeForm = () => {
    if (!mutationLockRef.current && !isBusy) {
      resetForm();
    }
  };

  const changeFormValue = (
    field: TrailerFormField,
    value: string,
  ) => {
    if (field === "tipoActivo") {
      if (!isTrailerAssetType(value)) {
        setFormErrors((current) => ({
          ...current,
          tipoActivo: "El tipo de activo no es válido.",
        }));
        return;
      }
      setFormValues((current) => ({
        ...current,
        tipoActivo: value,
      }));
    } else {
      setFormValues((current) => ({
        ...current,
        [field]: value,
      }));
    }
    setFormErrors((current) => ({
      ...current,
      [field]: undefined,
      general: undefined,
    }));
  };

  const submitTrailer = async () => {
    const currentMode = formMode;
    const trailerToUpdate = editingTrailer;
    if (
      !canManage ||
      !currentMode ||
      mutationLockRef.current ||
      isSubmitting ||
      isMutating ||
      (currentMode === "edit" && !trailerToUpdate)
    ) {
      return;
    }

    const validation = validateForm(
      formValues,
      allowedCarrierIds,
    );
    setFormErrors(validation.errors);
    if (!validation.input) return;

    clearSuccess();
    mutationLockRef.current = true;
    setErrorSource("action");
    setActionError(null);
    setIsSubmitting(true);
    try {
      if (currentMode === "edit" && trailerToUpdate) {
        const currentTrailer = trailers.find(
          (trailer) =>
            trailer.supabaseId === trailerToUpdate.supabaseId,
        );
        if (!currentTrailer) {
          if (isMountedRef.current) {
            setFormErrors({
              general:
                "El activo ya no existe o fue modificado.",
            });
          }
          return;
        }
        await updateTrailer(currentTrailer.supabaseId, {
          ...validation.input,
          estado: currentTrailer.estado,
        });
        if (isMountedRef.current) {
          resetForm();
          setErrorSource("load");
          showSuccess("Activo actualizado correctamente.");
        }
      } else {
        const createdTrailer = await createTrailer(validation.input);
        if (isMountedRef.current) {
          resetForm();
          setErrorSource("load");
          showCreationSuccess({
            title: "Carreta creada correctamente",
            message: `${createdTrailer.placa ?? createdTrailer.codigo} fue registrada con éxito.`,
          });
        }
      }
    } catch (caughtError) {
      if (isMountedRef.current) {
        const normalizedError =
          normalizeCatalogRepositoryError(caughtError);
        const field = trailerFormErrorField(normalizedError);
        setFormErrors({
          [field]:
            trailerErrorMessage(normalizedError) ??
            "No se pudo completar la operación.",
        });
      }
    } finally {
      mutationLockRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const changeTrailerStatus = async (
    trailer: TrailerMaster,
    nextStatus: FleetAssetStatus,
  ) => {
    if (
      !canManage ||
      mutationLockRef.current ||
      isSubmitting ||
      isMutating ||
      formMode !== null
    ) {
      return;
    }
    if (
      nextStatus === "maintenance" &&
      !window.confirm(
        `¿Desea enviar el activo "${trailer.codigo}" a mantenimiento?`,
      )
    ) {
      return;
    }
    if (
      nextStatus === "inactive" &&
      !window.confirm(
        `¿Desea desactivar el activo "${trailer.codigo}"?`,
      )
    ) {
      return;
    }

    clearSuccess();
    mutationLockRef.current = true;
    setErrorSource("action");
    setActionError(null);
    setIsSubmitting(true);
    try {
      await setTrailerStatus(trailer.supabaseId, nextStatus);
      if (isMountedRef.current) {
        setErrorSource("load");
        showSuccess(
          nextStatus === "active"
            ? "Activo activado correctamente."
            : nextStatus === "maintenance"
              ? "Activo enviado a mantenimiento correctamente."
              : "Activo desactivado correctamente.",
        );
      }
    } catch (caughtError) {
      if (isMountedRef.current) {
        setActionError(
          trailerErrorMessage(
            normalizeCatalogRepositoryError(caughtError),
          ),
        );
      }
    } finally {
      mutationLockRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const refreshTrailers = () => {
    setErrorSource("load");
    setLoadError(null);
    setActionError(null);
    void refresh()
      .then(() => {
        if (isMountedRef.current) {
          setLoadError(null);
        }
      })
      .catch((caughtError) => {
        if (isMountedRef.current) {
          setLoadError(
            trailerErrorMessage(
              normalizeCatalogRepositoryError(caughtError),
            ),
          );
        }
      });
  };

  if (!isSupabaseAvailable) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
      >
        El catálogo de activos remolcados no está disponible.
      </div>
    );
  }

  const carrierWarning = carrierErrorMessage(carriersError);
  const synchronizationWarning = trailerErrorMessage(syncError);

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
      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300"
        >
          {successMessage}
        </div>
      )}
      {carrierWarning && !formMode && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300"
        >
          {carrierWarning}
        </div>
      )}
      {actionError && !formMode && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
        >
          {actionError}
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

      <TrailerList
        trailers={paginatedTrailers}
        totalTrailers={trailers.length}
        filteredCount={filteredTrailers.length}
        hasActiveFilters={hasActiveFilters}
        search={search}
        statusFilter={statusFilter}
        typeFilter={typeFilter}
        carrierFilter={carrierFilter}
        carrierFilterOptions={carrierFilterOptions}
        hasUnavailableCarrier={hasUnavailableCarrier}
        carrierDirectory={carrierDirectory}
        canManage={canManage}
        isLoading={isLoading}
        isMutating={isBusy}
        hasLoadError={Boolean(loadError)}
        onSearchChange={setSearch}
        onStatusFilterChange={setStatusFilter}
        onTypeFilterChange={setTypeFilter}
        onCarrierFilterChange={setCarrierFilter}
        onCreate={openCreateForm}
        onEdit={openEditForm}
        onChangeStatus={(trailer, status) =>
          void changeTrailerStatus(trailer, status)
        }
        onRefresh={refreshTrailers}
        page={trailerPage}
        pageSize={trailerPageSize}
        onPageChange={setTrailerPage}
        onPageSizeChange={setTrailerPageSize}
      />

      <TrailerFormModal
        mode={formMode ?? "create"}
        open={formMode !== null}
        values={formValues}
        errors={formErrors}
        activeCarriers={activeCarriers}
        currentCarrierOption={currentCarrierOption}
        isLoadingCarriers={isLoadingCarriers}
        carrierWarning={carrierWarning}
        isSaving={isBusy}
        onValueChange={changeFormValue}
        onSave={() => void submitTrailer()}
        onCancel={closeForm}
      />
    </div>
  );
}
