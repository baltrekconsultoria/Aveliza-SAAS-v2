import React from "react";

export interface AppShellProps {
  header: React.ReactNode;
  sidebar: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ header, sidebar, children, footer }) => {
  return (
    <div className="h-screen flex flex-col bg-slate-950 text-slate-200 overflow-hidden font-sans">
      {header}
      <div className="flex flex-1 min-h-0">
        {sidebar}
        <main className="flex-1 p-8 overflow-y-auto flex flex-col gap-8 min-w-0">
          {children}
        </main>
      </div>
      {footer}
    </div>
  );
};
