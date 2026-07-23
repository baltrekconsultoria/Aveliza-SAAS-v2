import React from "react";
import { cn } from "../../utils/cn";

type ColPreset = 2 | 3 | 4 | 5;
type GapPreset = "sm" | "md" | "lg";

interface ResponsiveGridProps {
  children: React.ReactNode;
  /**
   * Maximum number of columns on desktop (lg+).
   * Mobile always starts at 2 columns (better than 1 for numeric KPI cards).
   * Defaults to 4.
   *
   * 2 → grid-cols-2                        (always 2)
   * 3 → grid-cols-2 lg:grid-cols-3
   * 4 → grid-cols-2 lg:grid-cols-4
   * 5 → grid-cols-2 sm:grid-cols-3 lg:grid-cols-5
   */
  cols?: ColPreset;
  gap?: GapPreset;
  className?: string;
}

const colClasses: Record<ColPreset, string> = {
  2: "grid-cols-2",
  3: "grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
  5: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5",
};

const gapClasses: Record<GapPreset, string> = {
  sm: "gap-3",
  md: "gap-4",
  lg: "gap-4 lg:gap-6",
};

/**
 * Grid container for KPI cards and uniform tile layouts.
 * Always starts at 2 columns on mobile — numeric values are readable in 2 cols.
 *
 * Usage:
 *   <ResponsiveGrid cols={4} gap="md">
 *     <KpiCard label="Total" value={42} />
 *     <KpiCard label="Activos" value={38} />
 *     ...
 *   </ResponsiveGrid>
 */
export const ResponsiveGrid: React.FC<ResponsiveGridProps> = ({
  children,
  cols = 4,
  gap = "md",
  className,
}) => (
  <div
    className={cn(
      "grid",
      colClasses[cols],
      gapClasses[gap],
      className
    )}
  >
    {children}
  </div>
);
