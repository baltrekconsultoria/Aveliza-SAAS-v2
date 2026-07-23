import React from "react";
import { cn } from "../../utils/cn";

export interface MobileCardListProps {
  children: React.ReactNode;
  className?: string;
}

export const MobileCardList: React.FC<MobileCardListProps> = ({ children, className }) => (
  <div className={cn("flex flex-col gap-3", className)}>{children}</div>
);
