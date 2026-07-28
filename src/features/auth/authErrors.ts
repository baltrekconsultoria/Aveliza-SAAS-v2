export type AuthErrorCode =
  | "invalid_credentials"
  | "rate_limited"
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
  rate_limited: "Se realizaron demasiadas solicitudes. Inténtelo nuevamente más tarde.",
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

function isAuthErrorCode(code: unknown): code is AuthErrorCode {
  return code === "invalid_credentials" ||
    code === "rate_limited" ||
    code === "network" ||
    code === "session_expired" ||
    code === "provisioning_error" ||
    code === "provisioning_pending" ||
    code === "inactive" ||
    code === "password_reset_unavailable" ||
    code === "unexpected";
}

function getErrorCode(error: unknown): AuthErrorCode | null {
  if (!error || typeof error !== "object") return null;
  const code = (error as { code?: unknown }).code;
  return isAuthErrorCode(code) ? code : null;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message.toLowerCase();
  if (error && typeof error === "object" && typeof (error as { message?: unknown }).message === "string") {
    return (error as { message: string }).message.toLowerCase();
  }
  return "";
}

export function normalizeAuthError(error: unknown): AuthError {
  const code = getErrorCode(error);
  if (code) return createAuthError(code);

  const message = getErrorMessage(error);

  if (message.includes("invalid login") || message.includes("invalid credentials")) {
    return createAuthError("invalid_credentials");
  }

  if (message.includes("rate limit") || message.includes("too many requests") || message.includes("429")) {
    return createAuthError("rate_limited");
  }

  if (message.includes("network") || message.includes("fetch") || message.includes("timeout")) {
    return createAuthError("network");
  }

  return createAuthError("unexpected");
}
