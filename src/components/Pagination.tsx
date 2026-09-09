import { useEffect, useMemo, useState, type DependencyList } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Client-side pagination over an already-filtered dataset. No backend
// contract change - the caller is always the one who computed `items` via
// its own search/filter useMemo (see FleetUnitsPage/TrailersPage); this
// hook only slices what it is given.

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];
export const DEFAULT_PAGE_SIZE: PageSizeOption = 25;

export interface UsePaginationResult<T> {
  page: number;
  totalPages: number;
  pageItems: T[];
  setPage: (page: number) => void;
}

/**
 * `resetDeps` should contain every value that represents a user-driven
 * filter/search change (search text, status/type/carrier filters, ...) -
 * whenever any of them changes, or `pageSize` changes, the page resets to 1.
 * Independently, whenever `items` shrinks enough that the current page falls
 * out of range (a filtered result set got smaller, a refresh changed the
 * count), the page is clamped back to the last valid page - never a
 * silently empty page.
 */
export function usePagination<T>(
  items: T[],
  pageSize: number,
  resetDeps: DependencyList,
): UsePaginationResult<T> {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
    // resetDeps is intentionally spread into this array by the caller - its
    // contents, not its identity, are what should drive this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageSize, ...resetDeps]);

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));

  useEffect(() => {
    setPage((current) => (current > totalPages ? totalPages : current));
  }, [totalPages]);

  const pageItems = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize],
  );

  return { page, totalPages, pageItems, setPage };
}

interface PageSizeSelectProps {
  id: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function PageSizeSelect({ id, value, onChange, disabled }: PageSizeSelectProps) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-xs font-bold uppercase tracking-wider text-slate-300">
        Mostrar
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {PAGE_SIZE_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

// 1 2 3 … 8 style window around the current page - never a long unbroken
// run of page buttons.
function buildPageWindow(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }
  const candidates = new Set<number>([1, total, current, current - 1, current + 1]);
  const sorted = Array.from(candidates)
    .filter((value) => value >= 1 && value <= total)
    .sort((a, b) => a - b);
  const result: (number | "ellipsis")[] = [];
  let previous = 0;
  for (const value of sorted) {
    if (previous && value - previous > 1) result.push("ellipsis");
    result.push(value);
    previous = value;
  }
  return result;
}

interface PaginationControlsProps {
  page: number;
  pageSize: number;
  totalItems: number;
  itemLabelSingular: string;
  itemLabelPlural: string;
  onPageChange: (page: number) => void;
}

export function PaginationControls({
  page,
  pageSize,
  totalItems,
  itemLabelSingular,
  itemLabelPlural,
  onPageChange,
}: PaginationControlsProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const rangeStart = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, totalItems);
  const label = totalItems === 1 ? itemLabelSingular : itemLabelPlural;

  return (
    <div className="flex flex-col gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p role="status" className="text-xs font-medium text-slate-400">
        {totalItems === 0
          ? `No hay ${itemLabelPlural} para mostrar.`
          : `Mostrando ${rangeStart}–${rangeEnd} de ${totalItems} ${label}`}
      </p>
      {/* No page navigation at all when everything fits on one page. */}
      {totalPages > 1 && (
        <nav aria-label="Paginación" className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label="Página anterior"
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-700 px-2.5 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e772bb] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb]"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Anterior</span>
          </button>
          <div className="flex items-center gap-1">
            {buildPageWindow(page, totalPages).map((entry, index) =>
              entry === "ellipsis" ? (
                <span key={`ellipsis-${index}`} className="px-1 text-xs text-slate-500">
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  onClick={() => onPageChange(entry)}
                  aria-current={entry === page ? "page" : undefined}
                  aria-label={`Página ${entry}`}
                  className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] ${
                    entry === page
                      ? "bg-[#971d75] text-white"
                      : "border border-slate-700 text-slate-300 hover:border-[#971d75]/60 hover:text-[#e772bb]"
                  }`}
                >
                  {entry}
                </button>
              ),
            )}
          </div>
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            aria-label="Página siguiente"
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-700 px-2.5 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e772bb] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb]"
          >
            <span className="hidden sm:inline">Siguiente</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </nav>
      )}
    </div>
  );
}
