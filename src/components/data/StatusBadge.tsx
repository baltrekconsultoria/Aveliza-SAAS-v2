import React from "react";
import { cn } from "../../utils/cn";

export type StatusVariant = "success" | "warning" | "error" | "info" | "neutral";

export interface StatusBadgeProps {
  label: string;
  variant: StatusVariant;
  icon?: React.ReactNode;
  className?: string;
}

const variantMap: Record<StatusVariant, string> = {
  success: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  warning: "bg-amber-500/10  text-amber-400  border-amber-500/20",
  error:   "bg-red-500/10    text-red-400    border-red-500/20",
  info:    "bg-blue-500/10   text-blue-400   border-blue-500/20",
  neutral: "bg-slate-800/50  text-slate-500  border-slate-800",
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ label, variant, icon, className }) => (
  <span
    className={cn(
      "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border",
      variantMap[variant],
      className,
    )}
  >
    {icon && (
      <span className="flex-shrink-0 [&>svg]:w-3 [&>svg]:h-3" aria-hidden="true">
        {icon}
      </span>
    )}
    {label}
  </span>
);
