export type AppRole =
  | "administrator"
  | "buyer"
  | "t1_programmer"
  | "driver"
  | "qa_viewer"
  | "net09_viewer";

export type AuthStatus =
  | "anonymous"
  | "authenticated"
  | "inactive"
  | "provisioning_error"
  | "provisioning_pending"
  | "password_recovery";

export interface AuthProfile {
  id: string;
  displayName?: string | null;
  role: AppRole | null;
  isActive: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  avatar?: string;
}

export const ROLE_LABELS: Record<AppRole, string> = {
  administrator: "Administrador",
  buyer: "Usuario Comprador",
  t1_programmer: "Programador T1",
  driver: "Chofer",
  qa_viewer: "QA Fase 2 (solo lectura)",
  net09_viewer: "Consulta T1 (solo lectura)",
};

export function getRoleLabel(role?: AppRole | null): string {
  return role ? ROLE_LABELS[role] : "Sin rol";
}
