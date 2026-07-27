export type AuthErrorCode =
  | "invalid_credentials"
  | "network"
  | "session_expired"
  | "provisioning_error"
  | "provisioning_pending"
  | "inactive"
  | "password_reset_unavailable"
  | "unexpected";

export interface AuthError {
  code: AuthErrorCode;
  message: string;
}

const AUTH_ERROR_MESSAGES: Record<AuthErrorCode, string> = {
  invalid_credentials: "No fue posible iniciar sesión con esas credenciales.",
  network: "No se pudo completar la operación. Verifique su conexión e inténtelo nuevamente.",
  session_expired: "La sesión ha expirado. Inicie sesión nuevamente.",
  provisioning_error: "No fue posible cargar el perfil de acceso.",
  provisioning_pending: "Su perfil todavía no tiene un rol operativo asignado.",
  inactive: "Esta cuenta se encuentra inactiva.",
  password_reset_unavailable: "La recuperación de contraseña no está disponible en este modo.",
  unexpected: "Ocurrió un error inesperado. Inténtelo nuevamente.",
};

export function createAuthError(code: AuthErrorCode): AuthError {
  return { code, message: AUTH_ERROR_MESSAGES[code] };
}

export function normalizeAuthError(error: unknown): AuthError {
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (message.includes("invalid login") || message.includes("invalid credentials")) {
    return createAuthError("invalid_credentials");
  }

  if (message.includes("network") || message.includes("fetch")) {
    return createAuthError("network");
  }

  return createAuthError("unexpected");
}
