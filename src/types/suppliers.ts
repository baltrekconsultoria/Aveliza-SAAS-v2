export interface Supplier {
  id_proveedor: string;
  nombre: string;
  granja: string;
  zona: string;
  estado: "Activo" | "Inactivo";
}
