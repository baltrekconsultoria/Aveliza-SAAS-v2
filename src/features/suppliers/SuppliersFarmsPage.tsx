import { useEffect, useRef, useState } from "react";
import { FarmFormModal } from "../farms/FarmFormModal";
import { FarmList } from "../farms/FarmList";
import { useFarms } from "../farms/useFarms";
import type { CatalogRepositoryError } from "../catalog/catalogRepositorySupport";
import { SupplierFormModal } from "./SupplierFormModal";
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
  const [supplierFormOpen, setSupplierFormOpen] = useState(false);
  const [farmFormOpen, setFarmFormOpen] = useState(false);
  const [supplierName, setSupplierName] = useState("");
  const [farmName, setFarmName] = useState("");
  const [farmZone, setFarmZone] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);
  const selected = suppliers.suppliers.find((supplier) => supplier.supabaseId === selectedSupplierId) ?? null;
  const selectedFarms = farms.farms.filter((farm) => farm.supplierSupabaseId === selectedSupplierId);

  useEffect(() => {
    if (selectedSupplierId && !selected) setSelectedSupplierId(null);
  }, [selected, selectedSupplierId]);

  useEffect(() => {
    if (!selectedSupplierId && suppliers.suppliers.length) setSelectedSupplierId(suppliers.suppliers[0].supabaseId);
  }, [selectedSupplierId, suppliers.suppliers]);

  const closeSupplierForm = () => {
    setSupplierFormOpen(false);
    setSupplierName("");
  };

  const closeFarmForm = () => {
    setFarmFormOpen(false);
    setFarmName("");
    setFarmZone("");
  };

  const submitSupplier = async () => {
    if (!canManage || submitting.current || !supplierName.trim()) return;

    submitting.current = true;
    setIsSubmitting(true);
    try {
      await suppliers.createSupplier({ nombre: supplierName.trim(), activo: true });
      closeSupplierForm();
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const submitFarm = async () => {
    if (!canManage || submitting.current || !selected || !selected.activo || !farmName.trim() || !farmZone.trim()) return;

    submitting.current = true;
    setIsSubmitting(true);
    try {
      await farms.createFarm({
        supplierSupabaseId: selected.supabaseId,
        nombre: farmName.trim(),
        zona: farmZone.trim(),
        activo: true,
      });
      closeFarmForm();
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
          onSelect={(supplier) => setSelectedSupplierId(supplier.supabaseId)}
          onCreate={() => setSupplierFormOpen(true)}
          onToggleActive={(supplier) => void toggleSupplier(supplier)}
          onRefresh={() => void suppliers.refresh()}
        />
        <FarmList
          supplier={selected}
          farms={selectedFarms}
          canManage={canManage}
          isMutating={isSubmitting || farms.isMutating}
          onCreate={() => {
            if (selected?.activo) setFarmFormOpen(true);
          }}
          onToggleActive={(farm) => void toggleFarm(farm)}
        />
      </div>

      <SupplierFormModal
        open={supplierFormOpen}
        value={supplierName}
        error={null}
        isSaving={isSubmitting || suppliers.isMutating}
        onValueChange={setSupplierName}
        onSave={() => void submitSupplier()}
        onCancel={closeSupplierForm}
      />
      <FarmFormModal
        open={farmFormOpen}
        supplier={selected}
        name={farmName}
        zone={farmZone}
        error={null}
        isSaving={isSubmitting || farms.isMutating}
        onNameChange={setFarmName}
        onZoneChange={setFarmZone}
        onSave={() => void submitFarm()}
        onCancel={closeFarmForm}
      />
    </div>
  );
}
