import React, { useState, useEffect, useRef } from "react";

export interface SidebarCtrl {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}

export interface AppShellProps {
  header: (ctrl: SidebarCtrl) => React.ReactNode;
  sidebar: (ctrl: SidebarCtrl) => React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ header, sidebar, children, footer }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Stores the element that had focus before the drawer opened so we can restore it on close
  const focusReturnRef = useRef<Element | null>(null);

  // Lock body scroll while the drawer is open.
  // The root div already has overflow-hidden, but this also prevents iOS rubber-band
  // scrolling that can bleed through the overlay on webkit.
  useEffect(() => {
    document.body.style.overflow = sidebarOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  // Escape key closes the drawer from anywhere on the page
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSidebarOpen(false);
        // Return focus after the CSS transition has had time to start
        setTimeout(() => (focusReturnRef.current as HTMLElement | null)?.focus(), 50);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen]);

  const ctrl: SidebarCtrl = {
    isOpen: sidebarOpen,

    onToggle: () => {
      if (!sidebarOpen) {
        // Capture the currently focused element so focus can be returned on close
        focusReturnRef.current = document.activeElement;
      }
      setSidebarOpen((prev) => !prev);
    },

    onClose: () => {
      setSidebarOpen(false);
      setTimeout(() => (focusReturnRef.current as HTMLElement | null)?.focus(), 50);
    },
  };

  return (
    <div className="h-screen flex flex-col bg-slate-950 text-slate-200 overflow-hidden font-sans">
      {header(ctrl)}

      <div className="flex flex-1 min-h-0 relative">
        {sidebar(ctrl)}

        {/* Overlay — visible only on mobile while drawer is open.
            Blocks interaction with the main content and closes the drawer on tap. */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-[30] bg-slate-950/60 lg:hidden"
            onClick={ctrl.onClose}
            aria-hidden="true"
          />
        )}

        <main className="flex-1 px-4 pt-6 pb-8 sm:px-6 lg:px-8 overflow-y-auto flex flex-col gap-6 lg:gap-8 min-w-0">
          {children}
        </main>
      </div>

      {footer}
    </div>
  );
};
