import React from "react";
import { cn } from "../../utils/cn";

interface PageContainerProps {
  children: React.ReactNode;
  className?: string;
  /** Set to false to disable the fade-in entry animation */
  animate?: boolean;
}

/**
 * Root wrapper for every module's content.
 * Provides the responsive gap between vertical sections.
 * Replaces the inconsistent `flex flex-col gap-8 animate-fadeIn` on each tab.
 *
 * Usage:
 *   <PageContainer>
 *     <PageHeader ... />
 *     <div>...content...</div>
 *   </PageContainer>
 */
export const PageContainer: React.FC<PageContainerProps> = ({
  children,
  className,
  animate = true,
}) => (
  <div
    className={cn(
      "flex flex-col gap-6 lg:gap-8",
      animate && "animate-fadeIn",
      className
    )}
  >
    {children}
  </div>
);
