import { useEffect, useRef, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { useSuppliers } from "./useSuppliers";
import { useFarms } from "../farms/useFarms";
import type { SupplierMaster } from "../../types/suppliers";
import type { FarmMaster } from "../../types/farms";
import type { CatalogRepositoryError } from "../catalog/catalogRepositorySupport";

interface Props { canManage: boolean; }

function message(error: CatalogRepositoryError | null): string | null {
  if (!error) return null;
  const messages: Record<string, string> = {
    duplicate_supplier_name: "Ya existe un proveedor con ese nombre.", duplicate_farm_name: "Ya existe una granja con ese nombre para este proveedor.",
    supplier_has_active_farms: "No se puede desactivar el proveedor mientras tenga granjas activas.", supplier_inactive: "No se puede crear o activar una granja bajo un proveedor inactivo.",
    supplier_not_found: "El proveedor seleccionado ya no está disponible.", code_sequence_exhausted: "No se pudo generar un nuevo código. Comuníquese con el administrador.",
    forbidden: "No tiene permisos para realizar esta operación.", unauthenticated: "Su sesión ya no es válida. Inicie sesión nuevamente.",
    connection: "No se pudo conectar con el servidor.", no_result: "El registro ya no existe o fue modificado.", unknown: "No se pudo completar la operación.",
  };
  return messages[error.code] ?? messages.unknown;
}

export function SuppliersFarmsPage({ canManage }: Props) {
  const suppliers = useSuppliers();
  const farms = useFarms();
  const [selected, setSelected] = useState<SupplierMaster | null>(null);
  const [supplierName, setSupplierName] = useState("");
  const [farmName, setFarmName] = useState("");
  const [farmZone, setFarmZone] = useState("");
  const submitting = useRef(false);
  const selectedId = selected?.supabaseId;
  const selectedFarms = farms.farms.filter((farm) => farm.supplierSupabaseId === selectedId);
  const selectedStillExists = selectedId ? suppliers.suppliers.some((supplier) => supplier.supabaseId === selectedId) : true;

  useEffect(() => { if (!selectedStillExists) setSelected(null); }, [selectedStillExists]);
  useEffect(() => { if (!selected && suppliers.suppliers.length) setSelected(suppliers.suppliers[0]); }, [selected, suppliers.suppliers]);

  const submitSupplier = async () => {
    if (!canManage || submitting.current || !supplierName.trim()) return;
    submitting.current = true;
    try { await suppliers.createSupplier({ nombre: supplierName.trim(), activo: true }); setSupplierName(""); }
    finally { submitting.current = false; }
  };
  const submitFarm = async () => {
    if (!canManage || submitting.current || !selected || !selected.activo || !farmName.trim() || !farmZone.trim()) return;
    submitting.current = true;
    try { await farms.createFarm({ supplierSupabaseId: selected.supabaseId, nombre: farmName.trim(), zona: farmZone.trim(), activo: true }); setFarmName(""); setFarmZone(""); }
    finally { submitting.current = false; }
  };
  const toggleSupplier = async (supplier: SupplierMaster) => { if (!canManage || submitting.current) return; submitting.current = true; try { await suppliers.setSupplierActive(supplier.supabaseId, !supplier.activo); } finally { submitting.current = false; } };
  const toggleFarm = async (farm: FarmMaster) => { if (!canManage || submitting.current || (!farm.activo && !selected?.activo)) return; submitting.current = true; try { await farms.setFarmActive(farm.supabaseId, !farm.activo); } finally { submitting.current = false; } };
  const feedback = message(suppliers.error) ?? message(farms.error);
  const warning = message(suppliers.syncError) ?? message(farms.syncError);

  return <div className="space-y-6 animate-fadeIn">
    {(feedback || warning) && <div className={`rounded-xl border p-3 text-sm ${feedback ? "border-rose-500/30 bg-rose-500/10 text-rose-200" : "border-amber-500/30 bg-amber-500/10 text-amber-100"}`}>{feedback ?? `Guardado confirmado; no se pudo resincronizar: ${warning}`}</div>}
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-4 min-w-0">
        <div className="flex items-center justify-between gap-2"><div><h1 className="text-xl font-bold text-slate-100">Proveedores</h1><p className="text-xs text-slate-400">{suppliers.suppliers.length} registrados</p></div><button type="button" onClick={() => void suppliers.refresh()} className="p-2 text-slate-300 hover:bg-slate-800 rounded-lg" aria-label="Actualizar proveedores"><RefreshCw className="w-4 h-4" /></button></div>
        {canManage && <div className="flex gap-2"><input value={supplierName} onChange={(event) => setSupplierName(event.target.value)} placeholder="Nombre del proveedor" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100" /><button type="button" disabled={suppliers.isMutating} onClick={() => void submitSupplier()} className="min-h-11 rounded-lg bg-[#971d75] px-3 text-white disabled:opacity-50"><Plus className="w-4 h-4" /></button></div>}
        {suppliers.isLoading && !suppliers.suppliers.length ? <p className="text-slate-400">Cargando proveedores…</p> : <div className="space-y-2">{suppliers.suppliers.map((supplier) => <button type="button" key={supplier.supabaseId} onClick={() => setSelected(supplier)} className={`w-full rounded-xl border p-3 text-left ${selectedId === supplier.supabaseId ? "border-[#971d75] bg-[#971d75]/10" : "border-slate-800 hover:bg-slate-800"}`}><div className="flex justify-between gap-2"><span className="font-mono text-xs text-[#e772bb]">{supplier.id_proveedor}</span><span className={supplier.activo ? "text-emerald-400 text-xs" : "text-rose-400 text-xs"}>{supplier.activo ? "Activo" : "Inactivo"}</span></div><p className="font-medium text-slate-100 truncate">{supplier.nombre}</p><p className="text-xs text-slate-400">{farms.farms.filter((farm) => farm.supplierSupabaseId === supplier.supabaseId).length} granjas</p>{canManage && <span role="button" tabIndex={0} onClick={(event) => { event.stopPropagation(); void toggleSupplier(supplier); }} className="mt-2 inline-block text-xs text-slate-300 underline">{supplier.activo ? "Desactivar" : "Activar"}</span>}</button>)}{!suppliers.suppliers.length && <p className="py-8 text-center text-slate-400">No hay proveedores Cloud.</p>}</div>}
      </section>
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-4 min-w-0">
        <div><h2 className="text-xl font-bold text-slate-100">Granjas</h2><p className="text-xs text-slate-400">{selected ? `Proveedor: ${selected.nombre}` : "Seleccione un proveedor"}</p></div>
        {selected && canManage && <div className="grid gap-2 sm:grid-cols-3"><input value={farmName} onChange={(event) => setFarmName(event.target.value)} placeholder="Nombre" className="min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100" /><input value={farmZone} onChange={(event) => setFarmZone(event.target.value)} placeholder="Zona" className="min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100" /><button type="button" disabled={!selected.activo || farms.isMutating} onClick={() => void submitFarm()} className="min-h-11 rounded-lg bg-[#971d75] px-3 text-sm text-white disabled:opacity-50">Crear granja</button></div>}
        {selected && !selected.activo && <p className="text-xs text-amber-300">El proveedor está inactivo: no puede crear ni reactivar granjas.</p>}
        {!selected ? <p className="py-12 text-center text-slate-400">Seleccione un proveedor para ver sus granjas.</p> : <div className="space-y-2">{selectedFarms.map((farm) => <div key={farm.supabaseId} className="rounded-xl border border-slate-800 p-3"><div className="flex justify-between gap-2"><div className="min-w-0"><p className="font-mono text-xs text-[#e772bb]">{farm.id_granja}</p><p className="font-medium text-slate-100 truncate">{farm.nombre}</p><p className="text-xs text-slate-400 truncate">{farm.zona}</p></div><div className="text-right"><p className={farm.activo ? "text-emerald-400 text-xs" : "text-rose-400 text-xs"}>{farm.activo ? "Activa" : "Inactiva"}</p>{canManage && <button type="button" disabled={farms.isMutating || (!farm.activo && !selected.activo)} onClick={() => void toggleFarm(farm)} className="mt-2 text-xs text-slate-300 underline disabled:opacity-40">{farm.activo ? "Desactivar" : "Activar"}</button>}</div></div></div>)}{!selectedFarms.length && <p className="py-8 text-center text-slate-400">No hay granjas para este proveedor.</p>}</div>}
      </section>
    </div>
  </div>;
}
