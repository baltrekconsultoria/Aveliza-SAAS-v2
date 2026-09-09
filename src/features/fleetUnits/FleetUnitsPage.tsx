import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_PAGE_SIZE, usePagination } from "../../components/Pagination";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import type { AuthUser } from "../../types";
import type {
  CreateFleetUnitInput,
  FleetAssetStatus,
  FleetUnitFuelConfig,
  FleetUnitFuelTypeOption,
  FleetUnitMaster,
} from "../../types/fleetCloud";
import { useCarriers } from "../carriers/useCarriers";
import {
  type CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import {
  FleetUnitFormModal,
  type CurrentCarrierOption,
  type FleetUnitFormErrors,
  type FleetUnitFormField,
  type FleetUnitFormValues,
} from "./FleetUnitFormModal";
import {
  FleetUnitList,
  type FleetUnitCarrierFilter,
  type FleetUnitCarrierFilterOption,
  type FleetUnitStatusFilter,
} from "./FleetUnitList";
import { canManageFleetUnits } from "./fleetUnitPermissions";
import { useFleetUnits } from "./useFleetUnits";

interface FleetUnitsPageProps {
  currentUser: AuthUser | null;
}

const EMPTY_FORM: FleetUnitFormValues = {
  placa: "",
  descripcion: "",
  carrierId: "",
  tipoVehiculo: "truck",
  capacidadJabas: "",
  capacidadMaximaKg: "",
};

function unicodeLength(value: string): number {
  return Array.from(value).length;
}

function fleetUnitErrorMessage(
  error: CatalogRepositoryError | null,
): string | null {
  if (!error) return null;
  const messages: Record<string, string> = {
    invalid_id: "La unidad seleccionada no es válida.",
    invalid_carrier: "El transportista seleccionado no es válido.",
    invalid_plate: "La placa no es válida.",
    invalid_description: "La descripción no es válida.",
    invalid_status: "El estado seleccionado no es válido.",
    invalid_vehicle_type: "El tipo de vehículo seleccionado no es válido.",
    invalid_capacity_crates:
      "La capacidad de jabas debe ser un número mayor a cero.",
    invalid_max_payload_kg:
      "La capacidad máxima de carga debe ser un número mayor a cero.",
    duplicate_fleet_unit_plate: "Ya existe una unidad con esa placa.",
    duplicate_fleet_unit_code:
      "No se pudo generar un código único para la unidad.",
    code_sequence_exhausted:
      "No se pudo generar un nuevo código de unidad.",
    no_result: "La unidad ya no existe o fue modificada.",
    fleet_unit_not_found: "La unidad ya no existe o fue modificada.",
    fleet_unit_fuel_empty_selection:
      "Seleccione al menos un tipo de combustible.",
    fleet_unit_fuel_duplicate_fuel_type:
      "No puede seleccionar el mismo tipo de combustible más de una vez.",
    fleet_unit_fuel_invalid_selection:
      "Uno de los combustibles seleccionados no es válido para esta unidad.",
    fleet_unit_fuel_no_active_fuel:
      "Debe seleccionar al menos un combustible activo.",
    invalid_response:
      "No fue posible leer la configuración de combustible.",
    unauthenticated:
      "Su sesión ya no es válida. Inicie sesión nuevamente.",
    forbidden: "No tiene permisos para realizar esta operación.",
    connection: "No se pudo conectar con el servidor.",
    unavailable: "El catálogo de unidades no está disponible.",
    unknown: "No se pudo completar la operación.",
  };
  return messages[error.code] ?? messages.unknown;
}

function carrierErrorMessage(
  error: CatalogRepositoryError | null,
): string | null {
  if (!error) return null;
  if (error.code === "connection") {
    return "No se pudo cargar Transportistas. Puede guardar la unidad sin transportista.";
  }
  if (error.code === "unauthenticated") {
    return "No se pudo cargar Transportistas porque la sesión ya no es válida.";
  }
  if (error.code === "forbidden") {
    return "No tiene permisos para consultar Transportistas.";
  }
  return "No se pudo cargar Transportistas. Puede guardar la unidad sin transportista.";
}

function fleetUnitFormErrorField(
  error: CatalogRepositoryError,
): FleetUnitFormField | "general" {
  switch (error.code) {
    case "invalid_plate":
    case "duplicate_fleet_unit_plate":
      return "placa";
    case "invalid_description":
      return "descripcion";
    case "invalid_carrier":
      return "carrierId";
    case "invalid_vehicle_type":
      return "tipoVehiculo";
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
  values: FleetUnitFormValues,
  allowedCarrierIds: ReadonlySet<string>,
): {
  errors: FleetUnitFormErrors;
  input: CreateFleetUnitInput | null;
} {
  const errors: FleetUnitFormErrors = {};
  const placa = values.placa.trim().toUpperCase();
  const descripcion = values.descripcion.trim();

  if (unicodeLength(placa) === 0 || unicodeLength(placa) > 40) {
    errors.placa =
      "La placa debe tener entre 1 y 40 caracteres.";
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

  const tipoVehiculo =
    values.tipoVehiculo === "tractor" ? "tractor" : "truck";
  const isTractor = tipoVehiculo === "tractor";

  // A truck must be able to register its own capacity (section 5/39 of the
  // checkpoint); a tractor never has one of its own, so its capacity inputs
  // are hidden and force-cleared here regardless of stale leftover values -
  // switching an existing Unidad to Tracto can never silently keep a truck's
  // old numbers.
  const capacidadJabas = isTractor
    ? { value: null, isValid: true }
    : parsePositiveNumberField(values.capacidadJabas);
  if (!isTractor && (!capacidadJabas.isValid || capacidadJabas.value === null)) {
    errors.capacidadJabas =
      "La capacidad de jabas es obligatoria para un Camión y debe ser un número mayor a cero.";
  }
  const capacidadMaximaKg = isTractor
    ? { value: null, isValid: true }
    : parsePositiveNumberField(values.capacidadMaximaKg);
  if (
    !isTractor &&
    (!capacidadMaximaKg.isValid || capacidadMaximaKg.value === null)
  ) {
    errors.capacidadMaximaKg =
      "La capacidad máxima de carga es obligatoria para un Camión y debe ser un número mayor a cero.";
  }

  if (Object.keys(errors).length > 0) {
    return { errors, input: null };
  }

  return {
    errors,
    input: {
      carrierId: values.carrierId || null,
      placa,
      descripcion: descripcion || null,
      estado: "active",
      tipoVehiculo,
      capacidadJabas: capacidadJabas.value,
      capacidadMaximaKg: capacidadMaximaKg.value,
    },
  };
}

// Set comparison, not array-order comparison - a re-ordered but otherwise
// identical selection must never count as a change.
function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((id) => setA.has(id));
}

function fleetUnitGeneralDataChanged(
  current: FleetUnitMaster,
  input: CreateFleetUnitInput,
): boolean {
  return (
    (current.carrierId ?? null) !== (input.carrierId ?? null) ||
    current.placa !== input.placa ||
    (current.descripcion ?? null) !== (input.descripcion ?? null) ||
    current.tipoVehiculo !== input.tipoVehiculo ||
    (current.capacidadJabas ?? null) !== (input.capacidadJabas ?? null) ||
    (current.capacidadMaximaKg ?? null) !== (input.capacidadMaximaKg ?? null)
  );
}

export function FleetUnitsPage({
  currentUser,
}: FleetUnitsPageProps) {
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const {
    fleetUnits,
    isLoading,
    isMutating,
    error,
    syncError,
    isSupabaseAvailable,
    refresh,
    createFleetUnit,
    updateFleetUnit,
    setFleetUnitStatus,
    getFleetUnitFuelConfig,
    setFleetUnitFuelTypes,
  } = useFleetUnits();
  const {
    carriers,
    isLoading: isLoadingCarriers,
    error: carriersError,
  } = useCarriers();
  const [formMode, setFormMode] =
    useState<"create" | "edit" | null>(null);
  const [editingFleetUnit, setEditingFleetUnit] =
    useState<FleetUnitMaster | null>(null);
  const [formValues, setFormValues] =
    useState<FleetUnitFormValues>(EMPTY_FORM);
  const [formErrors, setFormErrors] =
    useState<FleetUnitFormErrors>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<FleetUnitStatusFilter>("all");
  const [carrierFilter, setCarrierFilter] =
    useState<FleetUnitCarrierFilter>({ kind: "all" });
  const [successMessage, setSuccessMessage] =
    useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] =
    useState<string | null>(null);
  const [errorSource, setErrorSource] =
    useState<"load" | "action">("load");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fuelConfig, setFuelConfig] = useState<FleetUnitFuelConfig | null>(null);
  const [selectedFuelTypeIds, setSelectedFuelTypeIds] = useState<string[]>([]);
  const [originalFuelTypeIds, setOriginalFuelTypeIds] = useState<string[]>([]);
  const [isLoadingFuelConfig, setIsLoadingFuelConfig] = useState(false);
  const [fuelConfigError, setFuelConfigError] = useState<string | null>(null);
  const [fuelSelectionError, setFuelSelectionError] = useState<string | null>(null);
  const fuelConfigRequestIdRef = useRef(0);
  const mutationLockRef = useRef(false);
  const isMountedRef = useRef(true);
  const successTimeoutRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);
  const canManage = canManageFleetUnits(currentUser);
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
    useMemo<FleetUnitCarrierFilterOption[]>(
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
      fleetUnits.some(
        (fleetUnit) =>
          Boolean(fleetUnit.carrierId) &&
          !carrierDirectory.has(fleetUnit.carrierId),
      ),
    [carrierDirectory, fleetUnits],
  );
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filteredFleetUnits = useMemo(
    () =>
      fleetUnits.filter((fleetUnit) => {
        const carrier = fleetUnit.carrierId
          ? carrierDirectory.get(fleetUnit.carrierId)
          : undefined;
        const matchesSearch =
          !normalizedSearch ||
          [
            fleetUnit.codigo,
            fleetUnit.placa,
            fleetUnit.descripcion ?? "",
            carrier?.id_transportista ?? "",
            carrier?.nombre ?? "",
          ].some((value) =>
            value
              .toLocaleLowerCase()
              .includes(normalizedSearch),
          );
        const matchesStatus =
          statusFilter === "all" ||
          fleetUnit.estado === statusFilter;
        const matchesCarrier =
          carrierFilter.kind === "all" ||
          (carrierFilter.kind === "none" &&
            fleetUnit.carrierId === null) ||
          (carrierFilter.kind === "unavailable" &&
            Boolean(fleetUnit.carrierId) &&
            !carrierDirectory.has(fleetUnit.carrierId)) ||
          (carrierFilter.kind === "carrier" &&
            fleetUnit.carrierId === carrierFilter.carrierId);
        return (
          matchesSearch && matchesStatus && matchesCarrier
        );
      }),
    [
      carrierDirectory,
      carrierFilter,
      fleetUnits,
      normalizedSearch,
      statusFilter,
    ],
  );
  // Pagination is applied AFTER search + filters, over filteredFleetUnits -
  // never before. Resets to page 1 on any search/filter/pageSize change;
  // clamps back into range on its own if the filtered set shrinks (a
  // create/deactivate/refresh) so a stale page index can never render empty.
  const [fleetUnitPageSize, setFleetUnitPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const {
    page: fleetUnitPage,
    pageItems: paginatedFleetUnits,
    setPage: setFleetUnitPage,
  } = usePagination<FleetUnitMaster>(filteredFleetUnits, fleetUnitPageSize, [
    normalizedSearch,
    statusFilter,
    carrierFilter,
  ]);
  const hasActiveFilters =
    normalizedSearch !== "" ||
    statusFilter !== "all" ||
    carrierFilter.kind !== "all";
  const currentCarrierOption =
    useMemo<CurrentCarrierOption | null>(() => {
      if (
        formMode !== "edit" ||
        !editingFleetUnit?.carrierId ||
        activeCarrierIds.has(editingFleetUnit.carrierId)
      ) {
        return null;
      }
      const carrier = carrierDirectory.get(
        editingFleetUnit.carrierId,
      );
      return {
        supabaseId: editingFleetUnit.carrierId,
        label: carrier
          ? `${carrier.id_transportista} · ${carrier.nombre} (Inactivo)`
          : "Transportista no disponible",
      };
    }, [
      activeCarrierIds,
      carrierDirectory,
      editingFleetUnit,
      formMode,
    ]);
  const allowedCarrierIds = useMemo(() => {
    const ids = new Set(activeCarrierIds);
    if (formMode === "edit" && editingFleetUnit?.carrierId) {
      ids.add(editingFleetUnit.carrierId);
    }
    return ids;
  }, [activeCarrierIds, editingFleetUnit, formMode]);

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
      setLoadError(fleetUnitErrorMessage(error));
    }
  }, [error, errorSource]);

  const resetForm = () => {
    setFormMode(null);
    setEditingFleetUnit(null);
    setFormValues({ ...EMPTY_FORM });
    setFormErrors({});
    // Invalidate any in-flight fuel config request so a late response can
    // never be applied to a different unit (or after the modal closed).
    fuelConfigRequestIdRef.current += 1;
    setFuelConfig(null);
    setSelectedFuelTypeIds([]);
    setOriginalFuelTypeIds([]);
    setIsLoadingFuelConfig(false);
    setFuelConfigError(null);
    setFuelSelectionError(null);
  };

  const loadFuelConfig = (fleetUnitId: string) => {
    const requestId = ++fuelConfigRequestIdRef.current;
    setIsLoadingFuelConfig(true);
    setFuelConfigError(null);
    getFleetUnitFuelConfig(fleetUnitId)
      .then((config) => {
        if (!isMountedRef.current || fuelConfigRequestIdRef.current !== requestId) {
          return;
        }
        const selectedIds = config.fuelTypes
          .filter((option) => option.selected)
          .map((option) => option.id);
        setFuelConfig(config);
        setSelectedFuelTypeIds(selectedIds);
        setOriginalFuelTypeIds(selectedIds);
        setIsLoadingFuelConfig(false);
      })
      .catch((caughtError: unknown) => {
        if (!isMountedRef.current || fuelConfigRequestIdRef.current !== requestId) {
          return;
        }
        setFuelConfigError(
          fleetUnitErrorMessage(normalizeCatalogRepositoryError(caughtError)) ??
            "No se pudo cargar la configuración de combustible.",
        );
        setIsLoadingFuelConfig(false);
      });
  };

  const openCreateForm = () => {
    if (!canManage || mutationLockRef.current || isBusy) return;
    clearSuccess();
    setActionError(null);
    setFormErrors({});
    setFormValues({ ...EMPTY_FORM });
    setEditingFleetUnit(null);
    setFormMode("create");
    // "Nueva unidad" never shows or loads fuel configuration.
    fuelConfigRequestIdRef.current += 1;
    setFuelConfig(null);
    setSelectedFuelTypeIds([]);
    setOriginalFuelTypeIds([]);
    setIsLoadingFuelConfig(false);
    setFuelConfigError(null);
    setFuelSelectionError(null);
  };

  const openEditForm = (fleetUnit: FleetUnitMaster) => {
    if (!canManage || mutationLockRef.current || isBusy) return;
    clearSuccess();
    setActionError(null);
    setFormErrors({});
    setEditingFleetUnit(fleetUnit);
    setFormValues({
      placa: fleetUnit.placa,
      descripcion: fleetUnit.descripcion ?? "",
      carrierId: fleetUnit.carrierId ?? "",
      tipoVehiculo: fleetUnit.tipoVehiculo,
      capacidadJabas:
        fleetUnit.capacidadJabas === null
          ? ""
          : String(fleetUnit.capacidadJabas),
      capacidadMaximaKg:
        fleetUnit.capacidadMaximaKg === null
          ? ""
          : String(fleetUnit.capacidadMaximaKg),
    });
    setFormMode("edit");
    setFuelConfig(null);
    setSelectedFuelTypeIds([]);
    setOriginalFuelTypeIds([]);
    setFuelConfigError(null);
    setFuelSelectionError(null);
    loadFuelConfig(fleetUnit.supabaseId);
  };

  const retryFuelConfig = () => {
    if (!editingFleetUnit) return;
    loadFuelConfig(editingFleetUnit.supabaseId);
  };

  const toggleFuelType = (fuelTypeId: string) => {
    setFuelSelectionError(null);
    setSelectedFuelTypeIds((current) =>
      current.includes(fuelTypeId)
        ? current.filter((id) => id !== fuelTypeId)
        : [...current, fuelTypeId],
    );
  };

  const closeForm = () => {
    if (!mutationLockRef.current && !isBusy) {
      resetForm();
    }
  };

  const changeFormValue = (
    field: FleetUnitFormField,
    value: string,
  ) => {
    setFormValues((current) => ({
      ...current,
      [field]: value,
    }));
    setFormErrors((current) => ({
      ...current,
      [field]: undefined,
      general: undefined,
    }));
  };

  const submitFleetUnit = async () => {
    const currentMode = formMode;
    const fleetUnitToUpdate = editingFleetUnit;
    if (
      !canManage ||
      !currentMode ||
      mutationLockRef.current ||
      isSubmitting ||
      isMutating ||
      (currentMode === "edit" && !fleetUnitToUpdate)
    ) {
      return;
    }

    const validation = validateForm(
      formValues,
      allowedCarrierIds,
    );
    setFormErrors(validation.errors);
    if (!validation.input) return;

    // Fuel selection: edit mode only, validated locally before any RPC. The
    // backend remains the final source of truth.
    let baseChanged = false;
    let fuelChanged = false;
    if (currentMode === "edit" && fleetUnitToUpdate) {
      if (isLoadingFuelConfig || fuelConfigError) return;

      if (selectedFuelTypeIds.length === 0) {
        setFuelSelectionError("Seleccione al menos un tipo de combustible.");
        return;
      }
      const optionsById = new Map<string, FleetUnitFuelTypeOption>(
        (fuelConfig?.fuelTypes ?? []).map((option) => [option.id, option]),
      );
      const hasActiveSelected = selectedFuelTypeIds.some(
        (id) => optionsById.get(id)?.isActive === true,
      );
      if (!hasActiveSelected) {
        setFuelSelectionError("Debe seleccionar al menos un combustible activo.");
        return;
      }
      setFuelSelectionError(null);

      const stillExists = fleetUnits.some(
        (fleetUnit) => fleetUnit.supabaseId === fleetUnitToUpdate.supabaseId,
      );
      if (!stillExists) {
        setFormErrors({ general: "La unidad ya no existe o fue modificada." });
        return;
      }

      // Diffed against fleetUnitToUpdate (== editingFleetUnit), not the
      // global fleetUnits list: after a partial-failure retry, editingFleetUnit
      // is advanced to the already-saved general data (see below), so this
      // stays correct even before the list has resynchronized via refresh().
      baseChanged = fleetUnitGeneralDataChanged(fleetUnitToUpdate, validation.input);
      fuelChanged = !sameIdSet(originalFuelTypeIds, selectedFuelTypeIds);

      if (!baseChanged && !fuelChanged) {
        resetForm();
        setErrorSource("load");
        return;
      }
    }

    mutationLockRef.current = true;
    setErrorSource("action");
    setActionError(null);
    setIsSubmitting(true);
    try {
      if (currentMode === "edit" && fleetUnitToUpdate) {
        let updatedFleetUnit = fleetUnitToUpdate;
        if (baseChanged) {
          updatedFleetUnit = await updateFleetUnit(fleetUnitToUpdate.supabaseId, {
            ...validation.input,
            estado: fleetUnitToUpdate.estado,
          });
          if (isMountedRef.current) {
            // Advance the baseline immediately so a retry after a
            // downstream fuel-config failure never re-sends this same
            // general-data update.
            setEditingFleetUnit(updatedFleetUnit);
            setFormValues({
              placa: updatedFleetUnit.placa,
              descripcion: updatedFleetUnit.descripcion ?? "",
              carrierId: updatedFleetUnit.carrierId ?? "",
              tipoVehiculo: updatedFleetUnit.tipoVehiculo,
              capacidadJabas:
                updatedFleetUnit.capacidadJabas === null
                  ? ""
                  : String(updatedFleetUnit.capacidadJabas),
              capacidadMaximaKg:
                updatedFleetUnit.capacidadMaximaKg === null
                  ? ""
                  : String(updatedFleetUnit.capacidadMaximaKg),
            });
          }
        }

        if (fuelChanged) {
          try {
            const savedConfig = await setFleetUnitFuelTypes(
              fleetUnitToUpdate.supabaseId,
              selectedFuelTypeIds,
            );
            if (isMountedRef.current) {
              const savedIds = savedConfig.fuelTypes.map((option) => option.id);
              setOriginalFuelTypeIds(savedIds);
              setSelectedFuelTypeIds(savedIds);
              setFuelConfig((current) =>
                current
                  ? {
                      ...current,
                      fuelTypes: current.fuelTypes.map((option) => ({
                        ...option,
                        selected: savedIds.includes(option.id),
                      })),
                    }
                  : current,
              );
            }
          } catch (fuelError) {
            if (isMountedRef.current) {
              const normalizedFuelError = normalizeCatalogRepositoryError(fuelError);
              if (baseChanged) {
                // Two independent contracts, no fake atomicity: the general
                // data already saved successfully - never claim success, and
                // never close the modal, but never re-send it either.
                setFormErrors({
                  general:
                    "Los datos generales se guardaron, pero no se pudo actualizar el tipo de combustible. Reintente guardar la configuración de combustible.",
                });
              } else {
                setFuelSelectionError(
                  fleetUnitErrorMessage(normalizedFuelError) ??
                    "No se pudo actualizar el tipo de combustible.",
                );
              }
            }
            return;
          }
        }

        if (isMountedRef.current) {
          resetForm();
          setErrorSource("load");
          showSuccess("Unidad actualizada correctamente.");
        }
      } else {
        const createdFleetUnit = await createFleetUnit(validation.input);
        if (isMountedRef.current) {
          resetForm();
          setErrorSource("load");
          showCreationSuccess({
            title: "Unidad creada correctamente",
            message: `${createdFleetUnit.placa} (${createdFleetUnit.codigo}) fue registrada con éxito.`,
          });
        }
      }
    } catch (caughtError) {
      if (isMountedRef.current) {
        const normalizedError =
          normalizeCatalogRepositoryError(caughtError);
        const field =
          fleetUnitFormErrorField(normalizedError);
        setFormErrors({
          [field]:
            fleetUnitErrorMessage(normalizedError) ??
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

  const changeFleetUnitStatus = async (
    fleetUnit: FleetUnitMaster,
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
        `¿Desea enviar la unidad "${fleetUnit.placa}" a mantenimiento?`,
      )
    ) {
      return;
    }
    if (
      nextStatus === "inactive" &&
      !window.confirm(
        `¿Desea desactivar la unidad "${fleetUnit.placa}"?`,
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
      await setFleetUnitStatus(
        fleetUnit.supabaseId,
        nextStatus,
      );
      if (isMountedRef.current) {
        setErrorSource("load");
        showSuccess(
          nextStatus === "active"
            ? "Unidad activada correctamente."
            : nextStatus === "maintenance"
              ? "Unidad enviada a mantenimiento correctamente."
              : "Unidad desactivada correctamente.",
        );
      }
    } catch (caughtError) {
      if (isMountedRef.current) {
        setActionError(
          fleetUnitErrorMessage(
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

  const refreshFleetUnits = () => {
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
            fleetUnitErrorMessage(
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
        El catálogo de unidades no está disponible.
      </div>
    );
  }

  const carrierWarning = carrierErrorMessage(carriersError);
  const synchronizationWarning =
    fleetUnitErrorMessage(syncError);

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

      <FleetUnitList
        fleetUnits={paginatedFleetUnits}
        totalFleetUnits={fleetUnits.length}
        filteredCount={filteredFleetUnits.length}
        hasActiveFilters={hasActiveFilters}
        search={search}
        statusFilter={statusFilter}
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
        onCarrierFilterChange={setCarrierFilter}
        onCreate={openCreateForm}
        onEdit={openEditForm}
        onChangeStatus={(fleetUnit, status) =>
          void changeFleetUnitStatus(fleetUnit, status)
        }
        onRefresh={refreshFleetUnits}
        page={fleetUnitPage}
        pageSize={fleetUnitPageSize}
        onPageChange={setFleetUnitPage}
        onPageSizeChange={setFleetUnitPageSize}
      />

      <FleetUnitFormModal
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
        onSave={() => void submitFleetUnit()}
        onCancel={closeForm}
        fuelTypeOptions={fuelConfig?.fuelTypes ?? []}
        selectedFuelTypeIds={selectedFuelTypeIds}
        isLoadingFuelConfig={isLoadingFuelConfig}
        fuelConfigError={fuelConfigError}
        fuelSelectionError={fuelSelectionError}
        onToggleFuelType={toggleFuelType}
        onRetryFuelConfig={retryFuelConfig}
      />
    </div>
  );
}
