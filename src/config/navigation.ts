import {
  LayoutDashboard,
  ShoppingCart,
  Layers,
  Truck,
  Briefcase,
  Users,
  Building2,
  Warehouse,
  Package,
  UploadCloud,
  TrendingUp,
  Fuel,
  MapPin,
  Compass,
  Scale,
  LucideIcon
} from "lucide-react";
import type { AppRole } from "../types";

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  roles: AppRole[];
}

export const navItems: NavItem[] = [
  {
    id: "dashboard",
    label: "Panel de Control",
    icon: LayoutDashboard,
    roles: ["administrator", "t1_programmer"]
  },
  {
    id: "compras",
    label: "Compras MP",
    icon: ShoppingCart,
    roles: ["administrator", "buyer", "t1_programmer"]
  },
  {
    id: "traslado",
    label: "Traslado T1",
    icon: Layers,
    roles: ["administrator", "t1_programmer"]
  },
  {
    id: "programacion",
    label: "Programación T1",
    icon: Truck,
    roles: ["administrator", "t1_programmer"]
  },
  {
    id: "administracion",
    label: "Gestión de Flota",
    icon: Briefcase,
    roles: ["administrator", "t1_programmer"]
  },
  {
    id: "choferes",
    label: "Choferes",
    icon: Users,
    roles: ["administrator", "t1_programmer"]
  },
  {
    id: "unidades",
    label: "Unidades",
    icon: Truck,
    roles: ["administrator", "t1_programmer"]
  },
  {
    id: "transportistas",
    label: "Transportistas",
    icon: Building2,
    roles: import.meta.env.VITE_AUTH_MODE === "supabase"
      ? ["administrator", "buyer", "t1_programmer"]
      : ["administrator", "t1_programmer"]
  },
  {
    id: "destinos",
    label: "Destinos",
    icon: MapPin,
    roles: ["administrator"]
  },
  {
    id: "origenes",
    label: "Orígenes",
    icon: Compass,
    roles: ["administrator"]
  },
  {
    id: "proveedores",
    label: "Proveedores",
    icon: Warehouse,
    roles: ["administrator", "buyer", "t1_programmer"]
  },
  {
    id: "productos",
    label: "Productos",
    icon: Package,
    roles: ["administrator", "t1_programmer", "buyer"]
  },
  {
    id: "chofer-carga",
    label: "Mi Carga",
    icon: UploadCloud,
    roles: ["driver"]
  },
  {
    id: "kilometraje-combustible",
    label: "Kilometraje y combustible",
    icon: Fuel,
    roles: ["administrator", "t1_programmer", "driver"]
  },
  {
    id: "powerbi",
    label: "Power BI",
    icon: TrendingUp,
    roles: ["administrator", "t1_programmer"]
  },
  {
    id: "users",
    label: "Usuarios",
    icon: Users,
    roles: ["administrator"]
  },
  ...(import.meta.env.VITE_ENABLE_T2_PRODUCTIVE_RPC === "true" && import.meta.env.VITE_AUTH_MODE === "supabase" && import.meta.env.VITE_QA_MODE !== "true" ? [{
    id: "operacion-t2", label: "Operación T2", icon: Scale,
    roles: ["administrator", "driver"] as AppRole[]
  }] : []),
  ...(import.meta.env.VITE_ENABLE_WAREHOUSE_T2_PREVIEW === "true" ? [{
    id: "almacen-t2-preview",
    label: "Almacén / Pesadas (Preview)",
    icon: Scale,
    roles: ["administrator", "qa_viewer"] as AppRole[]
  }] : [])
];
