import type { PurchaseOrderRepositoryError } from "./purchaseOrderRepositorySupport";

export function purchaseOrderLoadErrorMessage(
  error: PurchaseOrderRepositoryError | null,
): string | null {
  if (!error) return null;

  switch (error.code) {
    case "unavailable":
      return "Pedidos Cloud no está disponible en este momento.";
    case "connection":
      return "No se pudo conectar con Pedidos. Revise su conexión e inténtelo nuevamente.";
    case "unauthenticated":
      return "Su sesión ya no es válida. Inicie sesión nuevamente.";
    case "forbidden":
      return "No tiene permisos para consultar Pedidos.";
    case "invalid_response":
      return "La información recibida de Pedidos no tiene un formato válido.";
    case "unknown":
    default:
      return "No se pudo cargar Pedidos. Inténtelo nuevamente.";
  }
}
