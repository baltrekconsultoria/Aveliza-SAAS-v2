import { useEffect, useRef, useState } from "react";
import { FarmFormModal } from "../farms/FarmFormModal";
import type { FarmFormMode } from "../farms/FarmFormModal";
import { FarmList } from "../farms/FarmList";
import { useFarms } from "../farms/useFarms";
import {
  normalizeCatalogRepositoryError,
  type CatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import { SupplierFormModal } from "./SupplierFormModal";
import type { SupplierFormMode } from "./SupplierFormModal";
import { SupplierList } from "./SupplierList";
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
  const suppliers = useSuppliers();
  const farms = useFarms();
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [supplierFormMode, setSupplierFormMode] = useState<SupplierFormMode | null>(null);
  const [farmFormMode, setFarmFormMode] = useState<FarmFormMode | null>(null);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [editingFarmId, setEditingFarmId] = useState<string | null>(null);
  const [supplierName, setSupplierName] = useState("");
  const [farmName, setFarmName] = useState("");
  const [farmZone, setFarmZone] = useState("");
  const [supplierFormError, setSupplierFormError] = useState<string | null>(null);
  const [farmFormError, setFarmFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);
  const selected = suppliers.suppliers.find((supplier) => supplier.supabaseId === selectedSupplierId) ?? null;
  const editingSupplier = suppliers.suppliers.find((supplier) => supplier.supabaseId === editingSupplierId) ?? null;
  const editingFarm = farms.farms.find((farm) => farm.supabaseId === editingFarmId) ?? null;
  const selectedFarms = farms.farms.filter((farm) => farm.supplierSupabaseId === selectedSupplierId);

  useEffect(() => {
    if (selectedSupplierId && !selected) setSelectedSupplierId(null);
  }, [selected, selectedSupplierId]);

  useEffect(() => {
    if (!selectedSupplierId && suppliers.suppliers.length) setSelectedSupplierId(suppliers.suppliers[0].supabaseId);
  }, [selectedSupplierId, suppliers.suppliers]);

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
    setFarmFormError(null);
  };

  const openSupplierCreate = () => {
    if (!canManage || submitting.current) return;
    setSupplierFormMode("create");
    setEditingSupplierId(null);
    setSupplierName("");
    setSupplierFormError(null);
  };

  const openSupplierEdit = (supplier: SupplierMaster) => {
    if (!canManage || submitting.current) return;
    setSelectedSupplierId(supplier.supabaseId);
    setSupplierFormMode("edit");
    setEditingSupplierId(supplier.supabaseId);
    setSupplierName(supplier.nombre);
    setSupplierFormError(null);
  };

  const openFarmCreate = () => {
    if (!canManage || submitting.current || !selected?.activo) return;
    setFarmFormMode("create");
    setEditingFarmId(null);
    setFarmName("");
    setFarmZone("");
    setFarmFormError(null);
  };

  const openFarmEdit = (farm: FarmMaster) => {
    if (!canManage || submitting.current || farm.supplierSupabaseId !== selectedSupplierId) return;
    setFarmFormMode("edit");
    setEditingFarmId(farm.supabaseId);
    setFarmName(farm.nombre);
    setFarmZone(farm.zona);
    setFarmFormError(null);
  };

  const selectSupplier = (supplier: SupplierMaster) => {
    if (farmFormMode) closeFarmForm();
    setSelectedSupplierId(supplier.supabaseId);
  };

  const submitSupplier = async () => {
    const normalizedName = supplierName.trim();
    if (!canManage || submitting.current || !supplierFormMode) return;
    if (!normalizedName) {
      setSupplierFormError("El nombre del proveedor es obligatorio.");
      return;
    }
    if (supplierFormMode === "edit" && !editingSupplier) {
      setSupplierFormError("El registro ya no existe o fue modificado.");
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    setSupplierFormError(null);
    try {
      if (supplierFormMode === "create") {
        await suppliers.createSupplier({ nombre: normalizedName, activo: true });
      } else {
        await suppliers.updateSupplier(editingSupplier.supabaseId, {
          nombre: normalizedName,
          activo: editingSupplier.activo,
        });
      }
      closeSupplierForm();
    } catch (caughtError) {
      setSupplierFormError(message(normalizeCatalogRepositoryError(caughtError)));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const submitFarm = async () => {
    const normalizedName = farmName.trim();
    const normalizedZone = farmZone.trim();
    if (!canManage || submitting.current || !farmFormMode || !selected) return;
    if (!normalizedName || !normalizedZone) {
      setFarmFormError("El nombre y la zona de la granja son obligatorios.");
      return;
    }
    if (farmFormMode === "create" && !selected.activo) {
      setFarmFormError("No se puede crear o activar una granja bajo un proveedor inactivo.");
      return;
    }
    if (
      farmFormMode === "edit" &&
      (!editingFarm || editingFarm.supplierSupabaseId !== selected.supabaseId)
    ) {
      setFarmFormError("El registro ya no existe o fue modificado.");
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    setFarmFormError(null);
    try {
      if (farmFormMode === "create") {
        await farms.createFarm({
          supplierSupabaseId: selected.supabaseId,
          nombre: normalizedName,
          zona: normalizedZone,
          activo: true,
        });
      } else {
        await farms.updateFarm(editingFarm.supabaseId, {
          nombre: normalizedName,
          zona: normalizedZone,
          activo: editingFarm.activo,
        });
      }
      closeFarmForm();
    } catch (caughtError) {
      setFarmFormError(message(normalizeCatalogRepositoryError(caughtError)));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const toggleSupplier = async (supplier: SupplierMaster) => {
    if (!canManage || submitting.current) return;

    submitting.current = true;
    setIsSubmitting(true);
    try {
      await suppliers.setSupplierActive(supplier.supabaseId, !supplier.activo);
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const toggleFarm = async (farm: FarmMaster) => {
    if (!canManage || submitting.current || (!farm.activo && !selected?.activo)) return;

    submitting.current = true;
    setIsSubmitting(true);
    try {
      await farms.setFarmActive(farm.supabaseId, !farm.activo);
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const feedback = message(suppliers.error) ?? message(farms.error);
  const warning = message(suppliers.syncError) ?? message(farms.syncError);
  const farmsCountBySupplier = (supplierId: string) =>
    farms.farms.filter((farm) => farm.supplierSupabaseId === supplierId).length;

  return (
    <div className="space-y-6 animate-fadeIn">
      {(feedback || warning) && (
        <div className={`rounded-xl border p-3 text-sm ${feedback ? "border-rose-500/30 bg-rose-500/10 text-rose-200" : "border-amber-500/30 bg-amber-500/10 text-amber-100"}`}>
          {feedback ?? `Guardado confirmado; no se pudo resincronizar: ${warning}`}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <SupplierList
          suppliers={suppliers.suppliers}
          selectedSupplierId={selectedSupplierId ?? undefined}
          farmsCountBySupplier={farmsCountBySupplier}
          canManage={canManage}
          isLoading={suppliers.isLoading}
          isMutating={isSubmitting || suppliers.isMutating}
          onSelect={selectSupplier}
          onCreate={openSupplierCreate}
          onEdit={openSupplierEdit}
          onToggleActive={(supplier) => void toggleSupplier(supplier)}
          onRefresh={() => void suppliers.refresh()}
        />
        <FarmList
          supplier={selected}
          farms={selectedFarms}
          canManage={canManage}
          isMutating={isSubmitting || farms.isMutating}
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
        error={farmFormError}
        isSaving={isSubmitting || farms.isMutating}
        onNameChange={setFarmName}
        onZoneChange={setFarmZone}
        onSave={() => void submitFarm()}
        onCancel={closeFarmForm}
      />
    </div>
  );
}
