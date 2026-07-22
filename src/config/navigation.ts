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
  LucideIcon
} from "lucide-react";
import { UserRole } from "../types";

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  roles: UserRole[];
}

export const navItems: NavItem[] = [
  {
    id: "dashboard",
    label: "Panel de Control",
    icon: LayoutDashboard,
    roles: ["Administrador", "Programador T1"]
  },
  {
    id: "compras",
    label: "Compras MP",
    icon: ShoppingCart,
    roles: ["Administrador", "Usuario Comprador"]
  },
  {
    id: "traslado",
    label: "Traslado T1",
    icon: Layers,
    roles: ["Administrador", "Programador T1"]
  },
  {
    id: "programacion",
    label: "Programación T1",
    icon: Truck,
    roles: ["Administrador", "Programador T1"]
  },
  {
    id: "administracion",
    label: "Gestión de Flota",
    icon: Briefcase,
    roles: ["Administrador", "Programador T1"]
  },
  {
    id: "choferes",
    label: "Choferes",
    icon: Users,
    roles: ["Administrador", "Programador T1"]
  },
  {
    id: "unidades",
    label: "Unidades",
    icon: Truck,
    roles: ["Administrador", "Programador T1"]
  },
  {
    id: "transportistas",
    label: "Transportistas",
    icon: Building2,
    roles: ["Administrador", "Programador T1"]
  },
  {
    id: "proveedores",
    label: "Proveedores",
    icon: Warehouse,
    roles: ["Administrador", "Usuario Comprador", "Programador T1"]
  },
  {
    id: "productos",
    label: "Productos",
    icon: Package,
    roles: ["Administrador", "Programador T1", "Usuario Comprador"]
  },
  {
    id: "chofer-carga",
    label: "Mi Carga",
    icon: UploadCloud,
    roles: ["Chofer"]
  },
  {
    id: "powerbi",
    label: "Power BI",
    icon: TrendingUp,
    roles: ["Administrador", "Programador T1"]
  }
];
