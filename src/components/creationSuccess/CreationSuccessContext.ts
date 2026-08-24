import { createContext, useContext } from "react";

export interface CreationSuccessInput {
  /** Bold headline, e.g. "Pedido creado correctamente". */
  title: string;
  /** Optional secondary line, e.g. "PED-000026 fue registrado con éxito." */
  message?: string;
  /** Auto-dismiss delay in ms. Defaults to 3500 (within the requested 3-4s window). */
  durationMs?: number;
  /** Optional quick-action (e.g. "Ir a Programación T1"). Both must be set together. */
  actionLabel?: string;
  onAction?: () => void;
}

export interface CreationSuccessContextValue {
  showSuccess: (input: CreationSuccessInput) => void;
}

export const CreationSuccessContext =
  createContext<CreationSuccessContextValue | null>(null);

/**
 * Global, centered creation-success confirmation. Call after a CREATE
 * operation's RPC/insert/upload has actually resolved successfully - never
 * before, and never on failure. Mounted once at the app root (see
 * CreationSuccessProvider in main.tsx), so calling this from inside a modal
 * that immediately closes still shows the confirmation: it does not depend
 * on that modal's lifecycle.
 */
export function useCreationSuccess(): CreationSuccessContextValue {
  const context = useContext(CreationSuccessContext);
  if (!context) {
    throw new Error(
      "useCreationSuccess debe utilizarse dentro de CreationSuccessProvider.",
    );
  }
  return context;
}
