import React from "react";
import { cn } from "../../utils/cn";
import { MobileSection, DesktopSection } from "../ui";
import { MobileCardList } from "./MobileCardList";
import { DesktopTableContainer } from "./DesktopTableContainer";
import { EmptyState } from "./EmptyState";

export interface ColumnDef<TRow> {
  key: string;
  header: string;
  width?: string;
  align?: "left" | "center" | "right";
  render: (row: TRow) => React.ReactNode;
}

export interface CardRenderProps<TRow> {
  row: TRow;
  index: number;
}

export interface ResponsiveDataViewProps<TRow> {
  data: TRow[];
  rowKey: (row: TRow) => string;

  // Desktop table column definitions
  columns: ColumnDef<TRow>[];

  // Mobile card renderer — receives each row and its index
  renderCard: (props: CardRenderProps<TRow>) => React.ReactNode;

  // Optional custom empty state; falls back to a generic message
  emptyState?: React.ReactNode;

  /** Allow horizontal scroll on the desktop table (use only when required) */
  tableScrollable?: boolean;

  className?: string;
}

const alignClass: Record<string, string> = {
  left:   "text-left",
  center: "text-center",
  right:  "text-right",
};

export function ResponsiveDataView<TRow>({
  data,
  rowKey,
  columns,
  renderCard,
  emptyState,
  tableScrollable = false,
  className,
}: ResponsiveDataViewProps<TRow>) {
  if (data.length === 0) {
    return (
      <div className={cn("bg-slate-900 border border-slate-800 rounded-2xl shadow-sm", className)}>
        {emptyState ?? <EmptyState title="No se encontraron resultados." />}
      </div>
    );
  }

  return (
    <div className={className}>
      {/* Mobile: card list */}
      <MobileSection>
        <MobileCardList>
          {data.map((row, index) => (
            <React.Fragment key={rowKey(row)}>
              {renderCard({ row, index })}
            </React.Fragment>
          ))}
        </MobileCardList>
      </MobileSection>

      {/* Desktop: table */}
      <DesktopSection>
        <DesktopTableContainer scrollable={tableScrollable}>
          <thead>
            <tr className="bg-slate-950 border-b border-slate-800">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    "px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-wider",
                    col.width,
                    alignClass[col.align ?? "left"],
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {data.map((row) => (
              <tr
                key={rowKey(row)}
                className="hover:bg-slate-850 transition-colors"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      "px-6 py-4 text-xs",
                      alignClass[col.align ?? "left"],
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </DesktopTableContainer>
      </DesktopSection>
    </div>
  );
}
