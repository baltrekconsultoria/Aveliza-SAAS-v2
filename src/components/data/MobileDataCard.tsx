import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../utils/cn";

export interface MobileDataCardProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Up to 3–5 fields always visible */
  primaryContent: React.ReactNode;
  /** Additional fields revealed when the user expands the card */
  secondaryContent?: React.ReactNode;
  /** Action buttons rendered in the card footer */
  actions?: React.ReactNode;
  className?: string;
}

export const MobileDataCard: React.FC<MobileDataCardProps> = ({
  title,
  subtitle,
  primaryContent,
  secondaryContent,
  actions,
  className,
}) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className={cn(
        "bg-slate-900 border border-slate-800 rounded-xl overflow-hidden",
        className,
      )}
    >
      {/* Card header */}
      <div className="px-4 pt-3.5 pb-0">
        <div className="text-sm font-bold text-slate-200 leading-tight">{title}</div>
        {subtitle && (
          <div className="text-[11px] text-slate-500 mt-0.5">{subtitle}</div>
        )}
      </div>

      {/* Primary content — always visible */}
      <div className="px-4 pt-2 pb-3">{primaryContent}</div>

      {/* Expand toggle */}
      {secondaryContent && (
        <button
          onClick={() => setExpanded((prev) => !prev)}
          className="w-full flex items-center gap-1.5 px-4 py-2.5 text-[11px] font-semibold text-slate-500 hover:text-slate-300 border-t border-slate-800/60 hover:bg-slate-800/30 transition-all min-h-[44px]"
          aria-expanded={expanded}
          aria-label={expanded ? "Ocultar detalles adicionales" : "Ver detalles adicionales"}
        >
          <ChevronDown
            className={cn(
              "w-3.5 h-3.5 transition-transform duration-200",
              expanded && "rotate-180",
            )}
          />
          {expanded ? "Menos detalles" : "Más detalles"}
        </button>
      )}

      {/* Secondary content — revealed on expand */}
      {secondaryContent && expanded && (
        <div className="px-4 pb-3 border-t border-slate-800/30 animate-fadeIn">
          {secondaryContent}
        </div>
      )}

      {/* Actions footer */}
      {actions && (
        <div className="flex items-center gap-2 flex-wrap px-4 py-3 border-t border-slate-800 bg-slate-950/30">
          {actions}
        </div>
      )}
    </div>
  );
};
