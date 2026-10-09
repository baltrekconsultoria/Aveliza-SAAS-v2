import type { CatalogRepositoryError } from "../catalog/catalogRepositorySupport";
import type { ProductRepositoryError } from "../products/productsRepository";
import type { PurchaseOrderRepositoryError } from "./purchaseOrderRepositorySupport";

export function purchaseOrderLoadErrorMessage(
  error: PurchaseOrderRepositoryError | null,
): string | null {
  if (!error) return null;

  switch (error.code) {
    case "unavailable":
      return "Pedidos no está disponible en este momento.";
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

export function purchaseOrderMutationErrorMessage(
  error: PurchaseOrderRepositoryError | null,
): string | null {
  if (!error) return null;

  switch (error.code) {
    case "commercial_version_conflict":
      return "Este pedido fue modificado por otra persona.";
    case "unavailable":
      return "La operación comercial no está disponible en este momento.";
    case "connection":
      return "No se pudo conectar con Pedidos. Revise su conexión e inténtelo nuevamente.";
    case "unauthenticated":
      return "Su sesión ya no es válida. Inicie sesión nuevamente sin cerrar este formulario.";
    case "forbidden":
      return "No tiene permisos para modificar este pedido.";
    case "invalid_supplier":
      return "El proveedor seleccionado ya no está disponible.";
    case "invalid_purchasing_company":
      return "La razón social seleccionada no está disponible. Actualice el catálogo y vuelva a intentarlo.";
    case "purchasing_company_already_assigned":
      return "Este pedido ya tiene una razón social asignada y no puede sustituirse desde esta opción.";
    case "invalid_product":
      return "Uno de los productos seleccionados ya no existe.";
    case "inactive_product":
      return "Uno de los productos seleccionados ya no está activo.";
    case "duplicate_product":
      return "Un producto no puede repetirse dentro del pedido.";
    case "requested_weight_out_of_range":
      return "Uno de los rangos de peso ya no es válido para el producto seleccionado.";
    case "already_completed":
      return "Un pedido completado ya no puede modificarse comercialmente.";
    case "already_cancelled":
      return "Un pedido cancelado ya no puede modificarse comercialmente.";
    case "locked_by_route_programming":
      return "El Pedido ya fue tomado por Programación T1 y no puede ser modificado por Compras.";
    case "item_removal_route_immutable":
      return "No se puede retirar este producto porque figura en una ruta con carga real o en una ruta cuyo historial ya no puede modificarse.";
    case "invalid_response":
      return "Pedidos confirmó una respuesta que no pudo validarse.";
    case "invalid_id":
    case "invalid_dispatch_date":
    case "invalid_items":
    case "empty_items":
    case "missing_product_weight_range":
    case "invalid_crates":
    case "invalid_birds_per_crate":
    case "invalid_requested_weight":
    case "invalid_price_per_kg":
    case "invalid_commercial_version":
      return "Revise los datos comerciales del pedido e inténtelo nuevamente.";
    case "code_sequence_exhausted":
      return "No hay más códigos de pedido disponibles. Se requiere atención administrativa.";
    case "no_result":
      return "El pedido ya no está disponible.";
    case "invalid_farm":
    case "farm_supplier_mismatch":
    case "invalid_carrier":
    case "invalid_destination":
    case "invalid_currency":
    case "invalid_operational_status":
    case "logistics_version_conflict":
    case "unknown":
    default:
      return "No se pudo guardar el pedido. Inténtelo nuevamente.";
  }
}

export function purchaseOrderLogisticsMutationErrorMessage(
  error: PurchaseOrderRepositoryError | null,
): string | null {
  if (!error) return null;

  switch (error.code) {
    case "logistics_version_conflict":
      return "Este pedido fue modificado por otra persona. Recargue la versión actual antes de continuar.";
    case "already_completed":
      return "Un pedido completado ya no puede modificarse logísticamente.";
    case "already_cancelled":
      return "Un pedido cancelado ya no puede modificarse logísticamente.";
    case "invalid_farm":
      return "La granja seleccionada ya no está disponible.";
    case "farm_supplier_mismatch":
      return "La granja seleccionada no corresponde al proveedor del pedido.";
    case "invalid_carrier":
      return "El transportista seleccionado ya no está disponible.";
    case "invalid_destination":
      return "Revise el destino del pedido e inténtelo nuevamente.";
    case "unavailable":
      return "La operación logística no está disponible en este momento.";
    case "connection":
      return "No se pudo conectar con Pedidos. Revise su conexión e inténtelo nuevamente.";
    case "unauthenticated":
      return "Su sesión ya no es válida. Inicie sesión nuevamente sin cerrar este formulario.";
    case "forbidden":
      return "No tiene permisos para modificar la logística de este pedido.";
    case "no_result":
      return "El pedido ya no está disponible.";
    case "invalid_response":
      return "Pedidos confirmó una respuesta que no pudo validarse.";
    case "invalid_id":
    case "invalid_commercial_version":
      return "La versión del pedido ya no es válida. Recargue la información e inténtelo nuevamente.";
    case "unknown":
    default:
      return "No se pudo guardar la logística. Inténtelo nuevamente.";
  }
}

type CommercialCatalogError =
  | CatalogRepositoryError
  | ProductRepositoryError
  | null;

export function purchaseOrderCatalogErrorMessage(
  catalogLabel: "Proveedores" | "Productos" | "Razones sociales",
  error: CommercialCatalogError,
): string | null {
  if (!error) return null;
  switch (error.code) {
    case "unauthenticated":
      return `No se pudo cargar ${catalogLabel}: su sesión ya no es válida.`;
    case "forbidden":
      return `No tiene permisos para consultar ${catalogLabel}.`;
    case "connection":
      return `No se pudo conectar con el catálogo de ${catalogLabel}.`;
    case "unavailable":
      return `El catálogo de ${catalogLabel} no está disponible.`;
    default:
      return `No se pudo cargar el catálogo de ${catalogLabel}.`;
  }
}

export const PURCHASE_ORDER_REFRESH_WARNING =
  "El pedido se guardó, pero no se pudo actualizar el listado.";

export const PURCHASE_ORDER_CONFLICT_RELOAD_ERROR =
  "No se pudo recargar la versión actual del pedido. Sus cambios continúan en el formulario.";
