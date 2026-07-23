import React from "react";
import { cn } from "../../utils/cn";

export interface DesktopTableContainerProps {
  children: React.ReactNode;
  /** Allow horizontal scroll when the table is wider than its container */
  scrollable?: boolean;
  className?: string;
}

/**
 * Wraps a <table> with the standard Aveliza card styling.
 * Use this when building a fully custom table outside ResponsiveDataView.
 * For the standard responsive table→cards pattern, prefer ResponsiveDataView.
 */
export const DesktopTableContainer: React.FC<DesktopTableContainerProps> = ({
  children,
  scrollable = false,
  className,
}) => (
  <div className={cn("bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm", className)}>
    <div className={scrollable ? "overflow-x-auto" : undefined}>
      <table className="w-full text-xs text-left border-collapse">{children}</table>
    </div>
  </div>
);
