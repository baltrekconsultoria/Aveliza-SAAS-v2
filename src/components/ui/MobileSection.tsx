import React from "react";
import { cn } from "../../utils/cn";

interface SectionProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Renders children ONLY on mobile and tablet (hidden on lg+).
 * Use alongside DesktopSection to implement the table→cards pattern
 * without duplicating business logic.
 *
 * Usage:
 *   <DesktopSection>
 *     <div className="overflow-x-auto"><table>...</table></div>
 *   </DesktopSection>
 *   <MobileSection>
 *     {items.map(item => <ItemCard key={item.id} item={item} />)}
 *   </MobileSection>
 */
export const MobileSection: React.FC<SectionProps> = ({ children, className }) => (
  <div className={cn("lg:hidden", className)}>{children}</div>
);

/**
 * Renders children ONLY on desktop (lg+). Hidden on mobile and tablet.
 * Pair with MobileSection for the table/cards split.
 */
export const DesktopSection: React.FC<SectionProps> = ({ children, className }) => (
  <div className={cn("hidden lg:block", className)}>{children}</div>
);
