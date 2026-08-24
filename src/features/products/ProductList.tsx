import React from "react";
import { ProductMaster, AuthUser, PurchaseOrder } from "../../types";
import { isProductAdmin } from "./productPermissions";
import {
  Plus,
  Search,
  CheckCircle,
  AlertTriangle,
  Edit2,
  RefreshCw,
  Trash2,
  Info,
} from "lucide-react";

export interface ProductListProps {
  productCatalog: ProductMaster[];
  currentUser: AuthUser | null;
  productSearch: string;
  productStatusFilter: "Todos" | "Activos" | "Inactivos";
  productFeedback: { type: "success" | "error"; message: string } | null;
  isLoading: boolean;
  isMutating: boolean;
  isSupabaseMode: boolean;
  isProductUsed: (id: string) => boolean;
  orders: PurchaseOrder[];
  onSearchChange: (value: string) => void;
  onFilterChange: (filter: "Todos" | "Activos" | "Inactivos") => void;
  onCreateProduct: () => void;
  onEditProduct: (product: ProductMaster) => void;
  onToggleProductStatus: (id: string) => void;
  onDeleteProduct?: (id: string) => void;
}

export const ProductList: React.FC<ProductListProps> = ({
  productCatalog,
  currentUser,
  productSearch,
  productStatusFilter,
  productFeedback,
  isLoading,
  isMutating,
  isSupabaseMode,
  isProductUsed,
  orders,
  onSearchChange,
  onFilterChange,
  onCreateProduct,
  onEditProduct,
  onToggleProductStatus,
  onDeleteProduct,
}) => {
  const isAdmin = isProductAdmin(currentUser?.role);

  const usedInOrdersCount = productCatalog.filter((p) => {
    return orders && orders.some((o) =>
      o.products?.some((op) => op.name.toLowerCase() === p.producto.toLowerCase())
    );
  }).length;

  const filteredProducts = productCatalog.filter((p) => {
    const searchLower = productSearch.toLowerCase();
    const matchesSearch =
      p.id_producto.toLowerCase().includes(searchLower) ||
      p.producto.toLowerCase().includes(searchLower) ||
      p.descripcion.toLowerCase().includes(searchLower);

    let matchesStatus = true;
    if (productStatusFilter === "Activos") {
      matchesStatus = p.activo;
    } else if (productStatusFilter === "Inactivos") {
      matchesStatus = !p.activo;
    }

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="flex flex-col gap-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-200">Maestro de Productos</h1>
          <p className="text-slate-400 text-sm mt-1">
            Administra los productos disponibles para pedidos y traslados.
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={onCreateProduct}
            disabled={isMutating}
            className="min-h-11 px-6 py-2.5 bg-[#971d75] hover:bg-[#76005a] text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer animate-fadeIn disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            Nuevo producto
          </button>
        )}
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
          <p className="text-[9px] font-bold uppercase tracking-widest text-slate-500 sm:text-[10px]">Total productos</p>
          <p className="mt-1 text-xl font-bold text-slate-200 sm:text-2xl">{productCatalog.length}</p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
          <p className="text-[9px] font-bold uppercase tracking-widest text-slate-500 sm:text-[10px]">Productos activos</p>
          <p className="mt-1 text-xl font-bold text-emerald-500 sm:text-2xl">
            {productCatalog.filter((p) => p.activo).length}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
          <p className="text-[9px] font-bold uppercase tracking-widest text-slate-500 sm:text-[10px]">Productos inactivos</p>
          <p className="mt-1 text-xl font-bold text-slate-500 sm:text-2xl">
            {productCatalog.filter((p) => !p.activo).length}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
          <p className="text-[9px] font-bold uppercase tracking-widest text-slate-500 sm:text-[10px]">Productos utilizados en pedidos</p>
          <p className="mt-1 text-xl font-bold text-blue-500 sm:text-2xl">
            {usedInOrdersCount}
          </p>
        </div>
      </div>

      {/* Feedback Alerts */}
      {productFeedback && (
        <div className={`p-4 rounded-xl border flex gap-3 items-center text-xs font-semibold animate-fadeIn ${
          productFeedback.type === "success" 
            ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
            : "bg-red-500/10 border-red-500/20 text-red-400"
        }`}>
          {productFeedback.type === "success" ? (
            <CheckCircle className="w-5 h-5 text-emerald-500 flex-shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 animate-bounce" />
          )}
          <span>{productFeedback.message}</span>
        </div>
      )}

      {(isLoading || isMutating) && (
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-400" role="status">
          <RefreshCw className="w-4 h-4 animate-spin text-[#971d75]" />
          {isMutating ? "Guardando cambios del catálogo…" : "Cargando catálogo de productos…"}
        </div>
      )}

      {/* Search Bar & Filters */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-col md:flex-row md:items-center gap-4 justify-between shadow-sm">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por ID, producto o descripción…"
            value={productSearch}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-blue-600 placeholder-slate-500 font-medium"
          />
        </div>

        {/* Estado Filter Selector */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Estado:</span>
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-850">
            {(["Todos", "Activos", "Inactivos"] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => onFilterChange(filter)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  productStatusFilter === filter
                    ? "bg-[#971d75] text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Products list */}
      {isLoading && productCatalog.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-500 font-medium shadow-sm">
          Cargando catálogo de productos…
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-500 font-medium shadow-sm">
          No se encontraron productos con el filtro ingresado.
        </div>
      ) : (
        <>
          {/* Mobile <= sm: cards derived from the same `filteredProducts` dataset as the table below. */}
          <div className="space-y-3 sm:hidden">
            {filteredProducts.map((p) => {
              const isUsed = isProductUsed(p.id_producto);
              return (
                <article key={p.id_producto} className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-3 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-xs font-bold tracking-wider text-slate-400">{p.id_producto}</span>
                    <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide ${
                      p.activo
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        : "bg-slate-800 text-slate-500 border-slate-700"
                    }`}>
                      {p.activo ? "Activo" : "Inactivo"}
                    </span>
                  </div>
                  <p className="mt-1.5 break-words text-sm font-bold text-slate-200">{p.producto}</p>
                  <p className="mt-1 break-words text-xs font-medium text-slate-400">
                    {p.descripcion || <span className="italic text-slate-600">Sin descripción</span>}
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2 text-xs">
                    <div className="min-w-0">
                      <dt className="text-slate-500">Peso Min</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-slate-300">{(p.pesoMin ?? 1.0).toFixed(2)} kg</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-slate-500">Peso Max</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-slate-300">{(p.pesoMax ?? 5.0).toFixed(2)} kg</dd>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <dt className="text-slate-500">Uso</dt>
                      <dd className="mt-0.5">
                        <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-bold border ${
                          isUsed
                            ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                            : "bg-slate-800/50 text-slate-500 border-slate-800"
                        }`}>
                          {isUsed ? "En uso" : "No usado"}
                        </span>
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-800 pt-3">
                    {isAdmin ? (
                      <>
                        <button
                          onClick={() => onEditProduct(p)}
                          disabled={isMutating}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-slate-100 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        <button
                          onClick={() => onToggleProductStatus(p.id_producto)}
                          disabled={isMutating}
                          className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-xs font-bold hover:bg-slate-800 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            p.activo ? "text-amber-400" : "text-emerald-400"
                          }`}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          {p.activo ? "Desactivar" : "Activar"}
                        </button>
                        {!isSupabaseMode && onDeleteProduct && (
                          <button
                            onClick={() => onDeleteProduct(p.id_producto)}
                            disabled={isUsed || isMutating}
                            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-xs font-bold transition-all ${
                              isUsed || isMutating
                                ? "text-slate-600 cursor-not-allowed opacity-40"
                                : "text-red-400 hover:bg-slate-800 cursor-pointer"
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Eliminar
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        onClick={() => onEditProduct(p)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-slate-100 transition-all cursor-pointer"
                      >
                        <Info className="w-3.5 h-3.5" />
                        Ver detalle
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop/tablet > sm: existing table, unchanged. */}
          <div className="hidden bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto shadow-sm sm:block">
            <table className="w-full min-w-[960px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                  <th className="px-6 py-4 w-32">ID Producto</th>
                  <th className="px-6 py-4 w-52">Producto</th>
                  <th className="px-6 py-4">Descripción</th>
                  <th className="px-6 py-4 w-28 text-right">Peso Min</th>
                  <th className="px-6 py-4 w-28 text-right">Peso Max</th>
                  <th className="px-6 py-4 w-32 text-center">Estado</th>
                  <th className="px-6 py-4 w-32 text-center">Uso</th>
                  <th className="px-6 py-4 w-40 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-xs">
                {filteredProducts.map((p) => {
                  const isUsed = isProductUsed(p.id_producto);
                  return (
                    <tr key={p.id_producto} className="hover:bg-slate-850 transition-colors">
                      <td className="px-6 py-4 font-bold text-slate-400 font-mono tracking-wider">{p.id_producto}</td>
                      <td className="px-6 py-4 font-bold text-slate-200 text-sm">{p.producto}</td>
                      <td className="px-6 py-4 text-slate-400 font-medium max-w-xs truncate" title={p.descripcion}>
                        {p.descripcion || <span className="text-slate-600 italic">Sin descripción</span>}
                      </td>
                      <td className="px-6 py-4 text-right font-semibold text-slate-300 font-mono">
                        {(p.pesoMin ?? 1.00).toFixed(2)} kg
                      </td>
                      <td className="px-6 py-4 text-right font-semibold text-slate-300 font-mono">
                        {(p.pesoMax ?? 5.00).toFixed(2)} kg
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                          p.activo
                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                            : "bg-slate-800 text-slate-500 border-slate-700"
                        }`}>
                          {p.activo ? "Activo" : "Inactivo"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          isUsed
                            ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                            : "bg-slate-800/50 text-slate-500 border-slate-800"
                        }`}>
                          {isUsed ? "En uso" : "No usado"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end gap-2">
                          {isAdmin ? (
                            <>
                              <button
                                onClick={() => onEditProduct(p)}
                                disabled={isMutating}
                                className="min-h-11 min-w-11 p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                title="Editar"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => onToggleProductStatus(p.id_producto)}
                                disabled={isMutating}
                                className={`min-h-11 min-w-11 p-1.5 hover:bg-slate-800 rounded-lg transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                  p.activo ? "text-slate-400 hover:text-amber-500" : "text-slate-400 hover:text-emerald-500"
                                }`}
                                title={p.activo ? "Desactivar" : "Activar"}
                              >
                                <RefreshCw className="w-4 h-4" />
                              </button>
                              {!isSupabaseMode && onDeleteProduct && (
                                <button
                                  onClick={() => onDeleteProduct(p.id_producto)}
                                  disabled={isUsed || isMutating}
                                  className={`min-h-11 min-w-11 p-1.5 rounded-lg transition-all ${
                                    isUsed || isMutating
                                      ? "text-slate-600 cursor-not-allowed opacity-40"
                                      : "text-red-500 hover:bg-slate-800 hover:text-red-400 cursor-pointer"
                                  }`}
                                  title={isUsed ? "No se puede eliminar (en uso)" : "Eliminar"}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              onClick={() => onEditProduct(p)}
                              className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                              title="Ver detalle"
                            >
                              <Info className="w-3.5 h-3.5" />
                              Ver detalle
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
