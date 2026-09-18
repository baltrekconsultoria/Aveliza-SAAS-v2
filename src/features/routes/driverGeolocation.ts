import type { DriverLoadLocation } from "../../types/driverRoutesCloud";

export type DriverGeolocationErrorCode =
  | "unsupported"
  | "permission_denied"
  | "position_unavailable"
  | "timeout"
  | "unexpected";

const GEOLOCATION_MESSAGES: Record<DriverGeolocationErrorCode, string> = {
  unsupported: "Este dispositivo no permite obtener la ubicación. No se puede confirmar la carga.",
  permission_denied: "Necesitamos permiso de ubicación para confirmar la carga. Actívalo e inténtalo nuevamente.",
  position_unavailable: "No pudimos obtener tu ubicación actual. Verifica la señal GPS e inténtalo nuevamente.",
  timeout: "La ubicación tardó demasiado en responder. Verifica la señal GPS e inténtalo nuevamente.",
  unexpected: "No pudimos obtener tu ubicación. Inténtalo nuevamente.",
};

export class DriverGeolocationError extends Error {
  readonly code: DriverGeolocationErrorCode;

  constructor(code: DriverGeolocationErrorCode) {
    super(GEOLOCATION_MESSAGES[code]);
    this.name = "DriverGeolocationError";
    this.code = code;
  }
}

function validatePosition(position: GeolocationPosition): DriverLoadLocation {
  const { latitude, longitude, accuracy } = position.coords;
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180 ||
    !Number.isFinite(accuracy) ||
    accuracy < 0
  ) {
    throw new DriverGeolocationError("unexpected");
  }

  const capturedAt = new Date(position.timestamp);
  if (!Number.isFinite(capturedAt.getTime())) {
    throw new DriverGeolocationError("unexpected");
  }

  return {
    latitude,
    longitude,
    accuracy_m: accuracy,
    captured_at: capturedAt.toISOString(),
    source: "device_geolocation",
  };
}

function geolocationErrorCode(error: GeolocationPositionError): DriverGeolocationErrorCode {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return "permission_denied";
    case error.POSITION_UNAVAILABLE:
      return "position_unavailable";
    case error.TIMEOUT:
      return "timeout";
    default:
      return "unexpected";
  }
}

export function requestDriverLocation(): Promise<DriverLoadLocation> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.reject(new DriverGeolocationError("unsupported"));
  }

  return new Promise((resolve, reject) => {
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          try {
            resolve(validatePosition(position));
          } catch (error) {
            reject(error instanceof DriverGeolocationError ? error : new DriverGeolocationError("unexpected"));
          }
        },
        (error) => reject(new DriverGeolocationError(geolocationErrorCode(error))),
        {
          enableHighAccuracy: true,
          timeout: 15_000,
          maximumAge: 0,
        },
      );
    } catch {
      reject(new DriverGeolocationError("unexpected"));
    }
  });
}
