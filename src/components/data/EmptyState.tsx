import React from "react";
import { cn } from "../../utils/cn";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className,
}) => (
  <div
    className={cn(
      "flex flex-col items-center justify-center gap-3 py-16 text-center px-4",
      className,
    )}
  >
    {icon && (
      <div
        className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center text-slate-500 [&>svg]:w-6 [&>svg]:h-6"
        aria-hidden="true"
      >
        {icon}
      </div>
    )}
    <p className="text-sm font-semibold text-slate-300">{title}</p>
    {description && (
      <p className="text-xs text-slate-500 max-w-xs leading-relaxed">{description}</p>
    )}
    {action && <div className="mt-2">{action}</div>}
  </div>
);
