import React from "react";
import { ProductMaster, AppUser, PurchaseOrder } from "../../types";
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
  Package,
} from "lucide-react";
import {
  FilterBar,
  ResponsiveDataView,
  MobileDataCard,
  StatusBadge,
  EmptyState,
  ColumnDef,
} from "../../components/data";

export interface ProductListProps {
  productCatalog: ProductMaster[];
  currentUser: AppUser | null;
  productSearch: string;
  productStatusFilter: "Todos" | "Activos" | "Inactivos";
  productFeedback: { type: "success" | "error"; message: string } | null;
  isProductUsed: (id: string) => boolean;
  orders: PurchaseOrder[];
  onSearchChange: (value: string) => void;
  onFilterChange: (filter: "Todos" | "Activos" | "Inactivos") => void;
  onCreateProduct: () => void;
  onEditProduct: (product: ProductMaster) => void;
  onToggleProductStatus: (id: string) => void;
  onDeleteProduct: (id: string) => void;
}

export const ProductList: React.FC<ProductListProps> = ({
  productCatalog,
  currentUser,
  productSearch,
  productStatusFilter,
  productFeedback,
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

  const usedInOrdersCount = productCatalog.filter((p) =>
    orders?.some((o) =>
      o.products?.some((op) => op.name.toLowerCase() === p.producto.toLowerCase())
    )
  ).length;

  const filteredProducts = productCatalog.filter((p) => {
    const searchLower = productSearch.toLowerCase();
    const matchesSearch =
      p.id_producto.toLowerCase().includes(searchLower) ||
      p.producto.toLowerCase().includes(searchLower) ||
      p.descripcion.toLowerCase().includes(searchLower);

    const matchesStatus =
      productStatusFilter === "Todos" ? true :
      productStatusFilter === "Activos" ? p.activo :
      !p.activo;

    return matchesSearch && matchesStatus;
  });

  const activeFilterCount = [
    productSearch.trim() !== "",
    productStatusFilter !== "Todos",
  ].filter(Boolean).length;

  const handleClearFilters = () => {
    onSearchChange("");
    onFilterChange("Todos");
  };

  // ── Desktop table columns ───────────────────────────────────────────────
  const columns: ColumnDef<ProductMaster>[] = [
    {
      key: "id",
      header: "ID Producto",
      width: "w-32",
      render: (p) => (
        <span className="font-bold text-slate-400 font-mono tracking-wider">{p.id_producto}</span>
      ),
    },
    {
      key: "nombre",
      header: "Producto",
      width: "w-52",
      render: (p) => <span className="font-bold text-slate-200 text-sm">{p.producto}</span>,
    },
    {
      key: "descripcion",
      header: "Descripción",
      render: (p) =>
        p.descripcion ? (
          <span className="text-slate-400 font-medium truncate max-w-xs block" title={p.descripcion}>
            {p.descripcion}
          </span>
        ) : (
          <span className="text-slate-600 italic">Sin descripción</span>
        ),
    },
    {
      key: "pesoMin",
      header: "Peso Min",
      width: "w-28",
      align: "right",
      render: (p) => (
        <span className="font-semibold text-slate-300 font-mono tabular-nums">
          {(p.pesoMin ?? 1.0).toFixed(2)} kg
        </span>
      ),
    },
    {
      key: "pesoMax",
      header: "Peso Max",
      width: "w-28",
      align: "right",
      render: (p) => (
        <span className="font-semibold text-slate-300 font-mono tabular-nums">
          {(p.pesoMax ?? 5.0).toFixed(2)} kg
        </span>
      ),
    },
    {
      key: "estado",
      header: "Estado",
      width: "w-32",
      align: "center",
      render: (p) => (
        <StatusBadge
          label={p.activo ? "Activo" : "Inactivo"}
          variant={p.activo ? "success" : "neutral"}
        />
      ),
    },
    {
      key: "uso",
      header: "Uso",
      width: "w-32",
      align: "center",
      render: (p) => {
        const used = isProductUsed(p.id_producto);
        return <StatusBadge label={used ? "En uso" : "No usado"} variant={used ? "info" : "neutral"} />;
      },
    },
    {
      key: "acciones",
      header: "Acciones",
      width: "w-40",
      align: "right",
      render: (p) => {
        const used = isProductUsed(p.id_producto);
        return (
          <div className="flex justify-end gap-2">
            {isAdmin ? (
              <>
                <button
                  onClick={() => onEditProduct(p)}
                  className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
                  aria-label={`Editar ${p.producto}`}
                  title="Editar"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onToggleProductStatus(p.id_producto)}
                  className={`p-1.5 hover:bg-slate-800 rounded-lg transition-all cursor-pointer ${
                    p.activo
                      ? "text-slate-400 hover:text-amber-500"
                      : "text-slate-400 hover:text-emerald-500"
                  }`}
                  aria-label={p.activo ? `Desactivar ${p.producto}` : `Activar ${p.producto}`}
                  title={p.activo ? "Desactivar" : "Activar"}
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onDeleteProduct(p.id_producto)}
                  disabled={used}
                  className={`p-1.5 rounded-lg transition-all ${
                    used
                      ? "text-slate-600 cursor-not-allowed opacity-40"
                      : "text-red-500 hover:bg-slate-800 hover:text-red-400 cursor-pointer"
                  }`}
                  aria-label={
                    used
                      ? `No se puede eliminar ${p.producto} porque está en uso`
                      : `Eliminar ${p.producto}`
                  }
                  title={used ? "No se puede eliminar (en uso)" : "Eliminar"}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                onClick={() => onEditProduct(p)}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                aria-label={`Ver detalle de ${p.producto}`}
              >
                <Info className="w-3.5 h-3.5" />
                Ver detalle
              </button>
            )}
          </div>
        );
      },
    },
  ];

  // ── Filter controls (render prop — called in desktop bar AND mobile drawer) ─
  const renderFilters = () => (
    <>
      <div className="flex-1 relative min-w-0">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          placeholder="Buscar por ID, producto o descripción…"
          value={productSearch}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-blue-600/50 focus:ring-1 focus:ring-blue-600/20 placeholder-slate-500 font-medium transition-all"
          aria-label="Buscar productos"
        />
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider" id="estado-filter-label">
          Estado:
        </span>
        <div
          className="flex bg-slate-950 p-1 rounded-xl border border-slate-800"
          role="group"
          aria-labelledby="estado-filter-label"
        >
          {(["Todos", "Activos", "Inactivos"] as const).map((filter) => (
            <button
              key={filter}
              onClick={() => onFilterChange(filter)}
              aria-pressed={productStatusFilter === filter}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                productStatusFilter === filter
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <div className="flex flex-col gap-8 animate-fadeIn">
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-200 text-balance">
            Maestro de Productos
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Administra los productos disponibles para pedidos y traslados.
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={onCreateProduct}
            className="self-start sm:self-auto px-6 py-2.5 bg-blue-600 hover:bg-blue-600/90 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-md transition-all cursor-pointer min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            Nuevo producto
          </button>
        )}
      </div>

      {/* ── KPI cards ────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Total productos</p>
          <p className="text-2xl font-bold text-slate-200 mt-1 tabular-nums">{productCatalog.length}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Activos</p>
          <p className="text-2xl font-bold text-emerald-500 mt-1 tabular-nums">
            {productCatalog.filter((p) => p.activo).length}
          </p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Inactivos</p>
          <p className="text-2xl font-bold text-slate-500 mt-1 tabular-nums">
            {productCatalog.filter((p) => !p.activo).length}
          </p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">En pedidos</p>
          <p className="text-2xl font-bold text-blue-500 mt-1 tabular-nums">{usedInOrdersCount}</p>
        </div>
      </div>

      {/* ── Feedback alert ───────────────────────────────────────────────── */}
      {productFeedback && (
        <div
          role="alert"
          className={`p-4 rounded-xl border flex gap-3 items-center text-xs font-semibold animate-fadeIn ${
            productFeedback.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
              : "bg-red-500/10 border-red-500/20 text-red-400"
          }`}
        >
          {productFeedback.type === "success" ? (
            <CheckCircle className="w-5 h-5 text-emerald-500 flex-shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 animate-bounce" aria-hidden="true" />
          )}
          <span>{productFeedback.message}</span>
        </div>
      )}

      {/* ── Filters ──────────────────────────────────────────────────────── */}
      <FilterBar
        renderFilters={renderFilters}
        activeFilterCount={activeFilterCount}
        onClearFilters={handleClearFilters}
        drawerTitle="Buscar y filtrar"
      />

      {/* ── Data view (table on desktop, cards on mobile) ─────────────────── */}
      <ResponsiveDataView
        data={filteredProducts}
        rowKey={(p) => p.id_producto}
        columns={columns}
        renderCard={({ row: p }) => {
          const used = isProductUsed(p.id_producto);
          return (
            <MobileDataCard
              title={p.producto}
              subtitle={
                <span className="font-mono tracking-wider">{p.id_producto}</span>
              }
              primaryContent={
                <div className="flex flex-wrap gap-2 mt-2">
                  <StatusBadge
                    label={p.activo ? "Activo" : "Inactivo"}
                    variant={p.activo ? "success" : "neutral"}
                  />
                  <StatusBadge
                    label={used ? "En uso" : "No usado"}
                    variant={used ? "info" : "neutral"}
                  />
                </div>
              }
              secondaryContent={
                <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-3">
                  <div>
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Peso mín.</p>
                    <p className="text-xs font-semibold text-slate-300 font-mono mt-0.5 tabular-nums">
                      {(p.pesoMin ?? 1.0).toFixed(2)} kg
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Peso máx.</p>
                    <p className="text-xs font-semibold text-slate-300 font-mono mt-0.5 tabular-nums">
                      {(p.pesoMax ?? 5.0).toFixed(2)} kg
                    </p>
                  </div>
                  {p.descripcion && (
                    <div className="col-span-2">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Descripción</p>
                      <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{p.descripcion}</p>
                    </div>
                  )}
                </div>
              }
              actions={
                isAdmin ? (
                  <>
                    <button
                      onClick={() => onEditProduct(p)}
                      className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 text-xs font-semibold transition-all min-h-[44px]"
                      aria-label={`Editar ${p.producto}`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      Editar
                    </button>
                    <button
                      onClick={() => onToggleProductStatus(p.id_producto)}
                      className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all min-h-[44px] ${
                        p.activo
                          ? "bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20"
                          : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20"
                      }`}
                      aria-label={p.activo ? `Desactivar ${p.producto}` : `Activar ${p.producto}`}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {p.activo ? "Desactivar" : "Activar"}
                    </button>
                    <button
                      onClick={() => onDeleteProduct(p.id_producto)}
                      disabled={used}
                      className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all min-h-[44px] ${
                        used
                          ? "opacity-40 cursor-not-allowed text-slate-500 border border-slate-700"
                          : "bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20"
                      }`}
                      aria-label={
                        used
                          ? `No se puede eliminar ${p.producto} porque está en uso`
                          : `Eliminar ${p.producto}`
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Eliminar
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => onEditProduct(p)}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 text-xs font-semibold transition-all min-h-[44px]"
                    aria-label={`Ver detalle de ${p.producto}`}
                  >
                    <Info className="w-3.5 h-3.5" />
                    Ver detalle
                  </button>
                )
              }
            />
          );
        }}
        emptyState={
          <EmptyState
            icon={<Package />}
            title="No se encontraron productos"
            description="Ajusta los filtros de búsqueda o crea un nuevo producto."
          />
        }
      />
    </div>
  );
};
