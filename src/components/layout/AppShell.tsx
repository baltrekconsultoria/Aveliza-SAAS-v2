import React, { useState } from "react";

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

  const ctrl: SidebarCtrl = {
    isOpen: sidebarOpen,
    onToggle: () => setSidebarOpen((prev) => !prev),
    onClose: () => setSidebarOpen(false),
  };

  return (
    <div className="h-screen flex flex-col bg-slate-950 text-slate-200 overflow-hidden font-sans">
      {header(ctrl)}

      <div className="flex flex-1 min-h-0 relative">
        {sidebar(ctrl)}

        {/* Mobile overlay — closes the drawer on tap */}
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
