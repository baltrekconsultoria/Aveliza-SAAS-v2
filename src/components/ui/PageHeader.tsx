import React from "react";
import { cn } from "../../utils/cn";

interface PageHeaderProps {
  title: string;
  description?: string;
  /** Action buttons or controls placed to the right on desktop, below title on mobile */
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Responsive module header — fixes the `flex justify-between items-end` collision
 * that breaks on screens under ~640 px.
 *
 * Desktop: title left · actions right (single row)
 * Mobile:  title top · actions below (stacked)
 *
 * Usage:
 *   <PageHeader
 *     title="Maestro de Productos"
 *     description="Administra los productos disponibles para pedidos y traslados."
 *     actions={<button>Nuevo producto</button>}
 *   />
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  actions,
  className,
}) => (
  <div
    className={cn(
      "flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3 sm:gap-4",
      className
    )}
  >
    <div className="min-w-0">
      <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-200 text-balance">
        {title}
      </h1>
      {description && (
        <p className="text-slate-400 text-sm mt-1">{description}</p>
      )}
    </div>

    {actions && (
      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0 flex-wrap">
        {actions}
      </div>
    )}
  </div>
);
