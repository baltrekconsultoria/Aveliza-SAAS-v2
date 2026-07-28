import React from "react";

export interface AppShellProps {
  header: React.ReactNode;
  sidebar: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  isMobileMenuOpen?: boolean;
  onCloseMobileMenu?: () => void;
}

export const AppShell: React.FC<AppShellProps> = ({
  header,
  sidebar,
  children,
  footer,
  isMobileMenuOpen = false,
  onCloseMobileMenu,
}) => {
  return (
    <div className="h-dvh min-h-screen flex flex-col bg-slate-950 text-slate-200 overflow-hidden font-sans">
      {header}
      <div className="relative flex flex-1 min-h-0 min-w-0">
        {isMobileMenuOpen && (
          <button
            type="button"
            aria-label="Cerrar menú de navegación"
            className="fixed inset-0 z-40 bg-slate-950/60 md:hidden"
            onClick={onCloseMobileMenu}
          />
        )}
        <div
          className={`fixed inset-y-0 left-0 z-50 w-[min(85vw,300px)] -translate-x-full transform transition-transform duration-200 ease-out md:static md:z-auto md:w-64 md:translate-x-0 ${
            isMobileMenuOpen ? "translate-x-0" : ""
          }`}
        >
          {sidebar}
        </div>
        <main className="flex-1 min-w-0 w-full p-4 sm:p-6 md:p-8 overflow-y-auto flex flex-col gap-6 md:gap-8">
          {children}
        </main>
      </div>
      {footer}
    </div>
  );
};
