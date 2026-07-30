import { useEffect, useMemo, useRef, useState } from "react";
import type { AuthUser } from "../../types";
import type { CreateDriverInput, DriverMaster, DriverMasterStatus } from "../../types/fleetCloud";
import { useCarriers } from "../carriers/useCarriers";
import {
  type CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import {
  DriverFormModal,
  type DriverFormErrors,
  type DriverFormField,
  type DriverFormValues,
} from "./DriverFormModal";
import { DriverList } from "./DriverList";
import { canManageDrivers } from "./driverPermissions";
import { useDrivers } from "./useDrivers";

interface DriversPageProps {
  currentUser: AuthUser | null;
}

const EMPTY_FORM: DriverFormValues = {
  nombreCompleto: "",
  numeroDocumento: "",
  numeroLicencia: "",
  categoriaLicencia: "",
  telefono: "",
  correo: "",
  carrierId: "",
  observaciones: "",
};

function unicodeLength(value: string): number {
  return Array.from(value).length;
}

function driverErrorMessage(
  error: CatalogRepositoryError | null,
): string | null {
  if (!error) return null;

  const messages: Record<string, string> = {
    invalid_id: "El chofer seleccionado no es válido.",
    invalid_carrier: "El transportista seleccionado no es válido.",
    invalid_name: "El nombre completo no es válido.",
    invalid_document_number: "El número de documento no es válido.",
    invalid_license_number: "El número de licencia no es válido.",
    invalid_license_category: "La categoría de licencia no es válida.",
    invalid_phone: "El teléfono no es válido.",
    invalid_email: "El correo no es válido.",
    invalid_observations: "Las observaciones no son válidas.",
    invalid_status: "El estado seleccionado no es válido.",
    duplicate_driver_document:
      "Ya existe un chofer con ese número de documento.",
    duplicate_driver_license:
      "Ya existe un chofer con ese número de licencia.",
    duplicate_driver_code:
      "No se pudo generar un código único para el chofer.",
    code_sequence_exhausted:
      "No se pudo generar un nuevo código de chofer.",
    no_result: "El chofer ya no existe o fue modificado.",
    unauthenticated:
      "Su sesión ya no es válida. Inicie sesión nuevamente.",
    forbidden: "No tiene permisos para realizar esta operación.",
    connection: "No se pudo conectar con el servidor.",
    unavailable: "El catálogo Cloud de choferes no está disponible.",
    unknown: "No se pudo completar la operación.",
  };

  return messages[error.code] ?? messages.unknown;
}

function carrierErrorMessage(
  error: CatalogRepositoryError | null,
): string | null {
  if (!error) return null;
  if (error.code === "connection") {
    return "No se pudo cargar Transportistas. Puede crear el chofer sin transportista.";
  }
  if (error.code === "unauthenticated") {
    return "No se pudo cargar Transportistas porque la sesión ya no es válida.";
  }
  if (error.code === "forbidden") {
    return "No tiene permisos para consultar Transportistas.";
  }
  return "No se pudo cargar Transportistas. Puede crear el chofer sin transportista.";
}

function driverFormErrorField(
  error: CatalogRepositoryError,
): DriverFormField | "general" {
  switch (error.code) {
    case "invalid_name":
      return "nombreCompleto";
    case "invalid_document_number":
    case "duplicate_driver_document":
      return "numeroDocumento";
    case "invalid_license_number":
    case "duplicate_driver_license":
      return "numeroLicencia";
    case "invalid_license_category":
      return "categoriaLicencia";
    case "invalid_phone":
      return "telefono";
    case "invalid_email":
      return "correo";
    case "invalid_carrier":
      return "carrierId";
    case "invalid_observations":
      return "observaciones";
    default:
      return "general";
  }
}

function validateForm(
  values: DriverFormValues,
  activeCarrierIds: ReadonlySet<string>,
): { errors: DriverFormErrors; input: CreateDriverInput | null } {
  const errors: DriverFormErrors = {};
  const nombreCompleto = values.nombreCompleto.trim();
  const numeroDocumento = values.numeroDocumento.trim().toUpperCase();
  const numeroLicencia = values.numeroLicencia.trim().toUpperCase();
  const categoriaLicencia = values.categoriaLicencia.trim();
  const telefono = values.telefono.trim();
  const correo = values.correo.trim();
  const observaciones = values.observaciones.trim();

  if (
    unicodeLength(nombreCompleto) === 0 ||
    unicodeLength(nombreCompleto) > 160
  ) {
    errors.nombreCompleto =
      "El nombre completo debe tener entre 1 y 160 caracteres.";
  }
  if (
    unicodeLength(numeroDocumento) === 0 ||
    unicodeLength(numeroDocumento) > 64
  ) {
    errors.numeroDocumento =
      "El número de documento debe tener entre 1 y 64 caracteres.";
  }
  if (
    unicodeLength(numeroLicencia) === 0 ||
    unicodeLength(numeroLicencia) > 64
  ) {
    errors.numeroLicencia =
      "El número de licencia debe tener entre 1 y 64 caracteres.";
  }
  if (
    unicodeLength(categoriaLicencia) === 0 ||
    unicodeLength(categoriaLicencia) > 80
  ) {
    errors.categoriaLicencia =
      "La categoría debe tener entre 1 y 80 caracteres.";
  }
  if (unicodeLength(telefono) > 40) {
    errors.telefono = "El teléfono no puede superar 40 caracteres.";
  }
  if (unicodeLength(correo) > 254) {
    errors.correo = "El correo no puede superar 254 caracteres.";
  }
  if (unicodeLength(observaciones) > 2000) {
    errors.observaciones =
      "Las observaciones no pueden superar 2000 caracteres.";
  }
  if (values.carrierId && !activeCarrierIds.has(values.carrierId)) {
    errors.carrierId =
      "Seleccione un transportista activo disponible o Sin transportista.";
  }

  if (Object.keys(errors).length > 0) {
    return { errors, input: null };
  }

  return {
    errors,
    input: {
      carrierId: values.carrierId || null,
      nombreCompleto,
      numeroDocumento,
      numeroLicencia,
      categoriaLicencia,
      telefono: telefono || null,
      correo: correo || null,
      estado: "active",
      observaciones: observaciones || null,
    },
  };
}

export function DriversPage({ currentUser }: DriversPageProps) {
  const {
    drivers,
    isLoading,
    isMutating,
    error,
    syncError,
    isSupabaseAvailable,
    refresh,
    createDriver,
    setDriverStatus,
  } = useDrivers();
  const {
    carriers,
    isLoading: isLoadingCarriers,
    error: carriersError,
  } = useCarriers();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formValues, setFormValues] =
    useState<DriverFormValues>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<DriverFormErrors>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [errorSource, setErrorSource] = useState<"load" | "action">("load");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const mutationLockRef = useRef(false);
  const isMountedRef = useRef(true);
  const canManage = canManageDrivers(currentUser);
  const isBusy = isSubmitting || isMutating;
  const activeCarriers = useMemo(
    () => carriers.filter((carrier) => carrier.activo),
    [carriers],
  );
  const activeCarrierIds = useMemo(
    () => new Set(activeCarriers.map((carrier) => carrier.supabaseId)),
    [activeCarriers],
  );
  const carrierDirectory = useMemo(
    () =>
      new Map(carriers.map((carrier) => [carrier.supabaseId, carrier])),
    [carriers],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (errorSource === "load" && error) {
      setLoadError(driverErrorMessage(error));
    }
  }, [error, errorSource]);

  const resetForm = () => {
    setIsFormOpen(false);
    setFormValues({ ...EMPTY_FORM });
    setFormErrors({});
  };

  const openForm = () => {
    if (!canManage || mutationLockRef.current || isBusy) return;
    setFormValues({ ...EMPTY_FORM });
    setFormErrors({});
    setActionError(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    if (mutationLockRef.current || isBusy) return;
    resetForm();
  };

  const changeFormValue = (field: DriverFormField, value: string) => {
    setFormValues((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({
      ...current,
      [field]: undefined,
      general: undefined,
    }));
  };

  const submitDriver = async () => {
    if (
      !canManage ||
      !isFormOpen ||
      mutationLockRef.current ||
      isSubmitting ||
      isMutating
    ) {
      return;
    }

    const validation = validateForm(formValues, activeCarrierIds);
    setFormErrors(validation.errors);
    if (!validation.input) return;

    mutationLockRef.current = true;
    setErrorSource("action");
    setActionError(null);
    setIsSubmitting(true);
    try {
      await createDriver(validation.input);
      if (isMountedRef.current) {
        resetForm();
        setErrorSource("load");
      }
    } catch (caughtError) {
      if (isMountedRef.current) {
        const normalizedError =
          normalizeCatalogRepositoryError(caughtError);
        const field = driverFormErrorField(normalizedError);
        setFormErrors({
          [field]:
            driverErrorMessage(normalizedError) ??
            "No se pudo completar la operación.",
        });
      }
    } finally {
      mutationLockRef.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  };

  const changeDriverStatus = async (
    driver: DriverMaster,
    nextStatus: DriverMasterStatus,
  ) => {
    if (
      !canManage ||
      mutationLockRef.current ||
      isSubmitting ||
      isMutating
    ) {
      return;
    }

    if (
      nextStatus === "suspended" &&
      !window.confirm(
        `¿Desea suspender al chofer "${driver.nombreCompleto}"? Esta acción no elimina rutas ni asignaciones.`,
      )
    ) {
      return;
    }
    if (
      nextStatus === "inactive" &&
      !window.confirm(
        `¿Desea desactivar al chofer "${driver.nombreCompleto}"? Esta acción no elimina rutas ni asignaciones.`,
      )
    ) {
      return;
    }

    mutationLockRef.current = true;
    setErrorSource("action");
    setActionError(null);
    setIsSubmitting(true);
    try {
      await setDriverStatus(driver.supabaseId, nextStatus);
      if (isMountedRef.current) setErrorSource("load");
    } catch (caughtError) {
      if (isMountedRef.current) {
        setActionError(
          driverErrorMessage(
            normalizeCatalogRepositoryError(caughtError),
          ),
        );
      }
    } finally {
      mutationLockRef.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  };

  const refreshDrivers = () => {
    setErrorSource("load");
    setLoadError(null);
    setActionError(null);
    void refresh()
      .then(() => {
        if (isMountedRef.current) setLoadError(null);
      })
      .catch((caughtError) => {
        if (isMountedRef.current) {
          setLoadError(
            driverErrorMessage(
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
        className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"
      >
        El catálogo Cloud de choferes no está disponible.
      </div>
    );
  }

  const carrierWarning = carrierErrorMessage(carriersError);
  const synchronizationWarning = driverErrorMessage(syncError);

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
      {carrierWarning && !isFormOpen && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100"
        >
          {carrierWarning}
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

      <DriverList
        drivers={drivers}
        carrierDirectory={carrierDirectory}
        canManage={canManage}
        isLoading={isLoading}
        isMutating={isBusy}
        hasLoadError={Boolean(loadError)}
        onCreate={openForm}
        onChangeStatus={(driver, status) =>
          void changeDriverStatus(driver, status)
        }
        onRefresh={refreshDrivers}
      />

      <DriverFormModal
        open={isFormOpen}
        values={formValues}
        errors={formErrors}
        activeCarriers={activeCarriers}
        isLoadingCarriers={isLoadingCarriers}
        carrierWarning={carrierWarning}
        isSaving={isBusy}
        onValueChange={changeFormValue}
        onSave={() => void submitDriver()}
        onCancel={closeForm}
      />
    </div>
  );
}
