import { useEffect, useMemo, useRef, useState } from "react";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import { FarmFormModal } from "../farms/FarmFormModal";
import type { FarmFormMode } from "../farms/FarmFormModal";
import { FarmList } from "../farms/FarmList";
import type { FarmStatusFilter } from "../farms/FarmList";
import { useFarms } from "../farms/useFarms";
import {
  normalizeCatalogRepositoryError,
  type CatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import { SupplierFormModal } from "./SupplierFormModal";
import type { SupplierFormMode } from "./SupplierFormModal";
import { SupplierList } from "./SupplierList";
import type { SupplierStatusFilter } from "./SupplierList";
import { useSuppliers } from "./useSuppliers";
import type { FarmMaster } from "../../types/farms";
import type { SupplierMaster } from "../../types/suppliers";

interface Props {
  canManage: boolean;
}

function message(error: CatalogRepositoryError | null): string | null {
  if (!error) return null;

  const messages: Record<string, string> = {
    duplicate_supplier_name: "Ya existe un proveedor con ese nombre.",
    duplicate_farm_name: "Ya existe una granja con ese nombre para este proveedor.",
    supplier_has_active_farms: "No se puede desactivar el proveedor mientras tenga granjas activas.",
    supplier_inactive: "No se puede crear o activar una granja bajo un proveedor inactivo.",
    supplier_not_found: "El proveedor seleccionado ya no está disponible.",
    code_sequence_exhausted: "No se pudo generar un nuevo código. Comuníquese con el administrador.",
    forbidden: "No tiene permisos para realizar esta operación.",
    unauthenticated: "Su sesión ya no es válida. Inicie sesión nuevamente.",
    connection: "No se pudo conectar con el servidor.",
    no_result: "El registro ya no existe o fue modificado.",
    unknown: "No se pudo completar la operación.",
  };

  return messages[error.code] ?? messages.unknown;
}

export function SuppliersFarmsPage({ canManage }: Props) {
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const suppliers = useSuppliers();
  const farms = useFarms();
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [supplierFormMode, setSupplierFormMode] = useState<SupplierFormMode | null>(null);
  const [farmFormMode, setFarmFormMode] = useState<FarmFormMode | null>(null);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [editingFarmId, setEditingFarmId] = useState<string | null>(null);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [supplierStatusFilter, setSupplierStatusFilter] = useState<SupplierStatusFilter>("all");
  const [farmSearch, setFarmSearch] = useState("");
  const [farmStatusFilter, setFarmStatusFilter] = useState<FarmStatusFilter>("all");
  const [supplierName, setSupplierName] = useState("");
  const [farmName, setFarmName] = useState("");
  const [farmZone, setFarmZone] = useState("");
  const [farmLatitude, setFarmLatitude] = useState("");
  const [farmLongitude, setFarmLongitude] = useState("");
  const [farmEstimatedOutboundMinutes, setFarmEstimatedOutboundMinutes] = useState("");
  const [farmEstimatedReturnMinutes, setFarmEstimatedReturnMinutes] = useState("");
  const [farmOutboundDistanceKm, setFarmOutboundDistanceKm] = useState("");
  const [farmReturnDistanceKm, setFarmReturnDistanceKm] = useState("");
  const [supplierFormError, setSupplierFormError] = useState<string | null>(null);
  const [farmFormError, setFarmFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);
  const successTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const hasInitializedSelectionRef = useRef(false);
  const normalizedSupplierSearch = supplierSearch.trim().toLowerCase();
  const normalizedFarmSearch = farmSearch.trim().toLowerCase();
  const filteredSuppliers = useMemo(
    () =>
      suppliers.suppliers.filter((supplier) => {
        const matchesSearch =
          !normalizedSupplierSearch ||
          supplier.id_proveedor.toLowerCase().includes(normalizedSupplierSearch) ||
          supplier.nombre.toLowerCase().includes(normalizedSupplierSearch);
        const matchesStatus =
          supplierStatusFilter === "all" ||
          (supplierStatusFilter === "active" && supplier.activo) ||
          (supplierStatusFilter === "inactive" && !supplier.activo);
        return matchesSearch && matchesStatus;
      }),
    [normalizedSupplierSearch, supplierStatusFilter, suppliers.suppliers],
  );
  const selected = filteredSuppliers.find((supplier) => supplier.supabaseId === selectedSupplierId) ?? null;
  const editingSupplier = suppliers.suppliers.find((supplier) => supplier.supabaseId === editingSupplierId) ?? null;
  const editingFarm = farms.farms.find((farm) => farm.supabaseId === editingFarmId) ?? null;
  const selectedFarms = useMemo(
    () =>
      selected
        ? farms.farms.filter((farm) => farm.supplierSupabaseId === selected.supabaseId)
        : [],
    [farms.farms, selected],
  );
  const filteredFarms = useMemo(
    () =>
      selectedFarms.filter((farm) => {
        const matchesSearch =
          !normalizedFarmSearch ||
          farm.id_granja.toLowerCase().includes(normalizedFarmSearch) ||
          farm.nombre.toLowerCase().includes(normalizedFarmSearch) ||
          farm.zona.toLowerCase().includes(normalizedFarmSearch);
        const matchesStatus =
          farmStatusFilter === "all" ||
          (farmStatusFilter === "active" && farm.activo) ||
          (farmStatusFilter === "inactive" && !farm.activo);
        return matchesSearch && matchesStatus;
      }),
    [farmStatusFilter, normalizedFarmSearch, selectedFarms],
  );

  useEffect(() => {
    if (selectedSupplierId && !selected) {
      setSelectedSupplierId(null);
      setFarmFormMode(null);
      setEditingFarmId(null);
      setFarmName("");
      setFarmZone("");
      setFarmLatitude("");
      setFarmLongitude("");
      setFarmEstimatedOutboundMinutes("");
      setFarmEstimatedReturnMinutes("");
      setFarmOutboundDistanceKm("");
      setFarmReturnDistanceKm("");
      setFarmFormError(null);
    }
  }, [selected, selectedSupplierId]);

  useEffect(() => {
    const usesDefaultSupplierFilters =
      normalizedSupplierSearch === "" && supplierStatusFilter === "all";
    if (hasInitializedSelectionRef.current || suppliers.suppliers.length === 0) return;

    hasInitializedSelectionRef.current = true;
    if (!selectedSupplierId && filteredSuppliers.length && usesDefaultSupplierFilters) {
      setSelectedSupplierId(filteredSuppliers[0].supabaseId);
    }
  }, [filteredSuppliers, normalizedSupplierSearch, selectedSupplierId, supplierStatusFilter, suppliers.suppliers.length]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (successTimeoutRef.current) clearTimeout(successTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (supplierFormMode === "edit" && editingSupplierId && !editingSupplier) {
      setSupplierFormMode(null);
      setEditingSupplierId(null);
      setSupplierName("");
      setSupplierFormError(null);
    }
  }, [editingSupplier, editingSupplierId, supplierFormMode]);

  useEffect(() => {
    const editingFarmIsUnavailable =
      farmFormMode === "edit" &&
      editingFarmId &&
      (!editingFarm || editingFarm.supplierSupabaseId !== selectedSupplierId);

    if (editingFarmIsUnavailable) {
      setFarmFormMode(null);
      setEditingFarmId(null);
      setFarmName("");
      setFarmZone("");
      setFarmLatitude("");
      setFarmLongitude("");
      setFarmEstimatedOutboundMinutes("");
      setFarmEstimatedReturnMinutes("");
      setFarmOutboundDistanceKm("");
      setFarmReturnDistanceKm("");
      setFarmFormError(null);
    }
  }, [editingFarm, editingFarmId, farmFormMode, selectedSupplierId]);

  const closeSupplierForm = () => {
    setSupplierFormMode(null);
    setEditingSupplierId(null);
    setSupplierName("");
    setSupplierFormError(null);
  };

  const closeFarmForm = () => {
    setFarmFormMode(null);
    setEditingFarmId(null);
    setFarmName("");
    setFarmZone("");
    setFarmLatitude("");
    setFarmLongitude("");
    setFarmEstimatedOutboundMinutes("");
    setFarmEstimatedReturnMinutes("");
    setFarmOutboundDistanceKm("");
    setFarmReturnDistanceKm("");
    setFarmFormError(null);
  };

  const setFarmMapLocation = (latitude: number, longitude: number) => {
    setFarmLatitude(latitude.toFixed(6));
    setFarmLongitude(longitude.toFixed(6));
  };

  const clearSuccess = () => {
    if (successTimeoutRef.current) {
      clearTimeout(successTimeoutRef.current);
      successTimeoutRef.current = null;
    }
    if (isMountedRef.current) setSuccessMessage(null);
  };

  const showSuccess = (nextMessage: string) => {
    if (!isMountedRef.current) return;
    if (successTimeoutRef.current) clearTimeout(successTimeoutRef.current);
    setSuccessMessage(nextMessage);
    successTimeoutRef.current = setTimeout(() => {
      if (isMountedRef.current) setSuccessMessage(null);
      successTimeoutRef.current = null;
    }, 4000);
  };

  const openSupplierCreate = () => {
    if (!canManage || submitting.current) return;
    clearSuccess();
    setSupplierFormMode("create");
    setEditingSupplierId(null);
    setSupplierName("");
    setSupplierFormError(null);
  };

  const openSupplierEdit = (supplier: SupplierMaster) => {
    if (!canManage || submitting.current) return;
    clearSuccess();
    setSelectedSupplierId(supplier.supabaseId);
    setSupplierFormMode("edit");
    setEditingSupplierId(supplier.supabaseId);
    setSupplierName(supplier.nombre);
    setSupplierFormError(null);
  };

  const openFarmCreate = () => {
    if (!canManage || submitting.current || !selected?.activo) return;
    clearSuccess();
    setFarmFormMode("create");
    setEditingFarmId(null);
    setFarmName("");
    setFarmZone("");
    setFarmLatitude("");
    setFarmLongitude("");
    setFarmEstimatedOutboundMinutes("");
    setFarmEstimatedReturnMinutes("");
    setFarmOutboundDistanceKm("");
    setFarmReturnDistanceKm("");
    setFarmFormError(null);
  };

  const openFarmEdit = (farm: FarmMaster) => {
    if (!canManage || submitting.current || farm.supplierSupabaseId !== selectedSupplierId) return;
    clearSuccess();
    setFarmFormMode("edit");
    setEditingFarmId(farm.supabaseId);
    setFarmName(farm.nombre);
    setFarmZone(farm.zona);
    setFarmLatitude(farm.latitude !== null ? String(farm.latitude) : "");
    setFarmLongitude(farm.longitude !== null ? String(farm.longitude) : "");
    setFarmEstimatedOutboundMinutes(
      farm.estimatedOutboundMinutes !== null ? String(farm.estimatedOutboundMinutes) : "",
    );
    setFarmEstimatedReturnMinutes(
      farm.estimatedReturnMinutes !== null ? String(farm.estimatedReturnMinutes) : "",
    );
    setFarmOutboundDistanceKm(
      farm.outboundDistanceKm !== null ? String(farm.outboundDistanceKm) : "",
    );
    setFarmReturnDistanceKm(
      farm.returnDistanceKm !== null ? String(farm.returnDistanceKm) : "",
    );
    setFarmFormError(null);
  };

  const selectSupplier = (supplier: SupplierMaster) => {
    if (farmFormMode) closeFarmForm();
    setSelectedSupplierId(supplier.supabaseId);
  };

  const submitSupplier = async () => {
    const operationMode = supplierFormMode;
    const supplierToEdit = editingSupplier;
    const normalizedName = supplierName.trim();
    if (!canManage || submitting.current || !operationMode) return;
    if (!normalizedName) {
      setSupplierFormError("El nombre del proveedor es obligatorio.");
      return;
    }
    if (operationMode === "edit" && !supplierToEdit) {
      setSupplierFormError("El registro ya no existe o fue modificado.");
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    setSupplierFormError(null);
    clearSuccess();
    try {
      if (operationMode === "create") {
        const createdSupplier = await suppliers.createSupplier({
          nombre: normalizedName,
          activo: true,
        });
        if (isMountedRef.current) {
          closeSupplierForm();
          showCreationSuccess({
            title: "Proveedor creado correctamente",
            message: `${createdSupplier.nombre} fue registrado con éxito.`,
          });
        }
      } else {
        await suppliers.updateSupplier(supplierToEdit.supabaseId, {
          nombre: normalizedName,
          activo: supplierToEdit.activo,
        });
        if (isMountedRef.current) {
          closeSupplierForm();
          showSuccess("Proveedor actualizado correctamente.");
        }
      }
    } catch (caughtError) {
      if (isMountedRef.current) {
        setSupplierFormError(message(normalizeCatalogRepositoryError(caughtError)));
      }
    } finally {
      submitting.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  };

  const submitFarm = async () => {
    const operationMode = farmFormMode;
    const farmToEdit = editingFarm;
    const selectedSupplier = selected;
    const normalizedName = farmName.trim();
    const normalizedZone = farmZone.trim();
    if (!canManage || submitting.current || !operationMode || !selectedSupplier) return;
    if (!normalizedName || !normalizedZone) {
      setFarmFormError("El nombre y la zona de la granja son obligatorios.");
      return;
    }
    if (operationMode === "create" && !selectedSupplier.activo) {
      setFarmFormError("No se puede crear o activar una granja bajo un proveedor inactivo.");
      return;
    }
    if (
      operationMode === "edit" &&
      (!farmToEdit || farmToEdit.supplierSupabaseId !== selectedSupplier.supabaseId)
    ) {
      setFarmFormError("El registro ya no existe o fue modificado.");
      return;
    }

    const trimmedLatitude = farmLatitude.trim();
    const trimmedLongitude = farmLongitude.trim();
    if (trimmedLatitude === "" !== (trimmedLongitude === "")) {
      setFarmFormError("Ingrese latitud y longitud juntas, o deje ambas vacías.");
      return;
    }
    let latitude: number | null = null;
    let longitude: number | null = null;
    if (trimmedLatitude !== "") {
      latitude = Number(trimmedLatitude);
      longitude = Number(trimmedLongitude);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
        setFarmFormError("La latitud debe estar entre -90 y 90.");
        return;
      }
      if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        setFarmFormError("La longitud debe estar entre -180 y 180.");
        return;
      }
    }
    const parseNonNegativeInt = (value: string): number | null | "invalid" => {
      const trimmed = value.trim();
      if (trimmed === "") return null;
      const parsed = Number(trimmed);
      if (!Number.isInteger(parsed) || parsed < 0) return "invalid";
      return parsed;
    };
    const parseNonNegativeFloat = (value: string): number | null | "invalid" => {
      const trimmed = value.trim();
      if (trimmed === "") return null;
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed) || parsed < 0) return "invalid";
      return parsed;
    };
    const estimatedOutboundMinutes = parseNonNegativeInt(farmEstimatedOutboundMinutes);
    if (estimatedOutboundMinutes === "invalid") {
      setFarmFormError("El tiempo estimado de ida debe ser un entero mayor o igual a 0.");
      return;
    }
    const estimatedReturnMinutes = parseNonNegativeInt(farmEstimatedReturnMinutes);
    if (estimatedReturnMinutes === "invalid") {
      setFarmFormError("El tiempo estimado de vuelta debe ser un entero mayor o igual a 0.");
      return;
    }
    const outboundDistanceKm = parseNonNegativeFloat(farmOutboundDistanceKm);
    if (outboundDistanceKm === "invalid") {
      setFarmFormError("Los km de ida deben ser un número mayor o igual a 0.");
      return;
    }
    const returnDistanceKm = parseNonNegativeFloat(farmReturnDistanceKm);
    if (returnDistanceKm === "invalid") {
      setFarmFormError("Los km de vuelta deben ser un número mayor o igual a 0.");
      return;
    }
    const travelReference = {
      latitude,
      longitude,
      estimatedOutboundMinutes,
      estimatedReturnMinutes,
      outboundDistanceKm,
      returnDistanceKm,
    };

    submitting.current = true;
    setIsSubmitting(true);
    setFarmFormError(null);
    clearSuccess();
    try {
      if (operationMode === "create") {
        const createdFarm = await farms.createFarm({
          supplierSupabaseId: selectedSupplier.supabaseId,
          nombre: normalizedName,
          zona: normalizedZone,
          activo: true,
          ...travelReference,
        });
        if (isMountedRef.current) {
          closeFarmForm();
          showCreationSuccess({
            title: "Granja creada correctamente",
            message: `${createdFarm.nombre} fue registrada con éxito.`,
          });
        }
      } else {
        await farms.updateFarm(farmToEdit.supabaseId, {
          nombre: normalizedName,
          zona: normalizedZone,
          activo: farmToEdit.activo,
          ...travelReference,
        });
        if (isMountedRef.current) {
          closeFarmForm();
          showSuccess("Granja actualizada correctamente.");
        }
      }
    } catch (caughtError) {
      if (isMountedRef.current) {
        setFarmFormError(message(normalizeCatalogRepositoryError(caughtError)));
      }
    } finally {
      submitting.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  };

  const toggleSupplier = async (supplier: SupplierMaster) => {
    if (!canManage || submitting.current) return;

    const nextActive = !supplier.activo;
    submitting.current = true;
    setIsSubmitting(true);
    clearSuccess();
    try {
      await suppliers.setSupplierActive(supplier.supabaseId, nextActive);
      showSuccess(
        nextActive
          ? "Proveedor activado correctamente."
          : "Proveedor desactivado correctamente.",
      );
    } catch {
      // El hook conserva el error normalizado para el área de feedback.
    } finally {
      submitting.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  };

  const toggleFarm = async (farm: FarmMaster) => {
    if (!canManage || submitting.current || (!farm.activo && !selected?.activo)) return;

    const nextActive = !farm.activo;
    submitting.current = true;
    setIsSubmitting(true);
    clearSuccess();
    try {
      await farms.setFarmActive(farm.supabaseId, nextActive);
      showSuccess(
        nextActive
          ? "Granja activada correctamente."
          : "Granja desactivada correctamente.",
      );
    } catch {
      // El hook conserva el error normalizado para el área de feedback.
    } finally {
      submitting.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  };

  const feedback = message(suppliers.error) ?? message(farms.error);
  const warning = message(suppliers.syncError) ?? message(farms.syncError);
  const farmsCountBySupplier = (supplierId: string) =>
    farms.farms.filter((farm) => farm.supplierSupabaseId === supplierId).length;

  return (
    <div className="space-y-6 animate-fadeIn">
      {successMessage && (
        <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {successMessage}
        </div>
      )}
      {(feedback || warning) && (
        <div className={`rounded-xl border p-3 text-sm ${feedback ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-amber-500/30 bg-amber-500/10 text-amber-300"}`}>
          {feedback ?? `Guardado confirmado; no se pudo resincronizar: ${warning}`}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <SupplierList
          suppliers={filteredSuppliers}
          totalSupplierCount={suppliers.suppliers.length}
          selectedSupplierId={selectedSupplierId ?? undefined}
          farmsCountBySupplier={farmsCountBySupplier}
          search={supplierSearch}
          statusFilter={supplierStatusFilter}
          canManage={canManage}
          isLoading={suppliers.isLoading}
          isMutating={isSubmitting || suppliers.isMutating}
          onSearchChange={setSupplierSearch}
          onStatusFilterChange={setSupplierStatusFilter}
          onSelect={selectSupplier}
          onCreate={openSupplierCreate}
          onEdit={openSupplierEdit}
          onToggleActive={(supplier) => void toggleSupplier(supplier)}
          onRefresh={() => void suppliers.refresh()}
        />
        <FarmList
          supplier={selected}
          farms={filteredFarms}
          totalFarmCount={selectedFarms.length}
          search={farmSearch}
          statusFilter={farmStatusFilter}
          canManage={canManage}
          isMutating={isSubmitting || farms.isMutating}
          onSearchChange={setFarmSearch}
          onStatusFilterChange={setFarmStatusFilter}
          onCreate={openFarmCreate}
          onEdit={openFarmEdit}
          onToggleActive={(farm) => void toggleFarm(farm)}
        />
      </div>

      <SupplierFormModal
        open={supplierFormMode !== null}
        mode={supplierFormMode ?? "create"}
        supplier={editingSupplier}
        value={supplierName}
        error={supplierFormError}
        isSaving={isSubmitting || suppliers.isMutating}
        onValueChange={setSupplierName}
        onSave={() => void submitSupplier()}
        onCancel={closeSupplierForm}
      />
      <FarmFormModal
        open={farmFormMode !== null}
        mode={farmFormMode ?? "create"}
        supplier={selected}
        farm={editingFarm}
        name={farmName}
        zone={farmZone}
        latitude={farmLatitude}
        longitude={farmLongitude}
        estimatedOutboundMinutes={farmEstimatedOutboundMinutes}
        estimatedReturnMinutes={farmEstimatedReturnMinutes}
        outboundDistanceKm={farmOutboundDistanceKm}
        returnDistanceKm={farmReturnDistanceKm}
        error={farmFormError}
        isSaving={isSubmitting || farms.isMutating}
        onNameChange={setFarmName}
        onZoneChange={setFarmZone}
        onLatitudeChange={setFarmLatitude}
        onLongitudeChange={setFarmLongitude}
        onEstimatedOutboundMinutesChange={setFarmEstimatedOutboundMinutes}
        onEstimatedReturnMinutesChange={setFarmEstimatedReturnMinutes}
        onOutboundDistanceKmChange={setFarmOutboundDistanceKm}
        onReturnDistanceKmChange={setFarmReturnDistanceKm}
        onMapLocationChange={setFarmMapLocation}
        onSave={() => void submitFarm()}
        onCancel={closeFarmForm}
      />
    </div>
  );
}
