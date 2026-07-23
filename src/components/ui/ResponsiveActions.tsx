import React from "react";
import { cn } from "../../utils/cn";

interface ResponsiveActionsProps {
  children: React.ReactNode;
  className?: string;
  /** When true, each action takes full width on mobile */
  stackOnMobile?: boolean;
}

/**
 * Wraps a group of action buttons so they flow correctly on any screen size.
 * On mobile they wrap to the next line instead of overflowing.
 *
 * Usage — filter bars, toolbar rows, modal footers:
 *   <ResponsiveActions>
 *     <select>...</select>
 *     <button>Exportar</button>
 *     <button>Nuevo</button>
 *   </ResponsiveActions>
 *
 * With stackOnMobile, each child becomes full-width on base breakpoint:
 *   <ResponsiveActions stackOnMobile>
 *     <button>Cancelar</button>
 *     <button>Guardar</button>
 *   </ResponsiveActions>
 */
export const ResponsiveActions: React.FC<ResponsiveActionsProps> = ({
  children,
  className,
  stackOnMobile = false,
}) => (
  <div
    className={cn(
      "flex gap-2 sm:gap-3",
      stackOnMobile ? "flex-col sm:flex-row" : "flex-wrap items-center",
      className
    )}
  >
    {children}
  </div>
);
