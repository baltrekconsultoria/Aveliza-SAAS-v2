import { useState, useEffect, Fragment } from "react";
import {
  LayoutDashboard,
  ShoppingCart,
  Truck,
  Users,
  TrendingUp,
  AlertTriangle,
  Search,
  Bell,
  ChevronRight,
  ChevronDown,
  Plus,
  Download,
  Info,
  RefreshCw,
  CheckCircle,
  Calendar,
  Clock,
  ArrowRight,
  UploadCloud,
  X,
  Phone,
  MapPin,
  Map,
  HelpCircle,
  Check,
  Briefcase,
  AlertOctagon,
  Layers,
  ChevronUp,
  Edit2,
  Trash2,
  Copy,
  FolderOpen,
  Lock,
  LogOut,
  Play,
  Package,
  Tag,
  Building2,
  Warehouse,
  Eye,
  EyeOff
} from "lucide-react";

// Types
interface ProductLine {
  productId: string;
  name: string;
  category: string;
  requested: number;
  jabas: number;
  density: number;
  selectedWeight: number;
  unit: string;
  price: number;
}

interface PurchaseOrder {
  id: string;
  date: string;
  provider: string;
  carrier: string;
  destination: string;
  status: "Parcial" | "Sin ruta" | "Programado" | "Completa" | "Borrador";
  products: ProductLine[];
  routesAsigned: string[];
  supplierId?: string;
  supplierName?: string;
  farmName?: string;
  supplierZone?: string;
}

interface Supplier {
  id_proveedor: string;
  nombre: string;
  granja: string;
  zona: string;
  estado: "Activo" | "Inactivo";
}

interface DriverAssignment {
  id: string;
  driverId?: string;
  name: string;
  license: string;
  dni: string;
  carrier: string;
  truck: string;
  trailer: string;
  status: "Activa" | "Vencida" | "Mantenimiento" | "Temporal" | "Inactiva";
  validFrom: string;
  validTo: string;
  isDefault: boolean;
  avatar: string;
}

interface Driver {
  id: string;
  fullName: string;
  dni: string;
  licenseNumber: string;
  licenseCategory: string;
  phone?: string;
  email?: string;
  carrier: string;
  carrierId?: string;
  carrierName?: string;
  status: "Activo" | "Inactivo" | "Suspendido" | "Licencia vencida";
  validFrom: string;
  validUntil?: string;
  observations?: string;
}

interface DriverVehicleAssignment {
  id: string;
  driverId: string;
  truckPlate: string;
  trailerPlate: string;
  status: string;
  isDefault: boolean;
  validFrom: string;
  validUntil?: string;
}

interface ProductMaster {
  id_producto: string;
  producto: string;
  descripcion: string;
  pesoMin: number;
  pesoMax: number;
  activo: boolean;
}

interface Carrier {
  id_transportista: string;
  nombre: string;
  estado: "Activo" | "Inactivo";
}

type PriceCategory = 0 | 1 | 2 | 3 | 4;

interface RouteLoadLine {
  productId?: string;
  productName: string;
  category: string;
  requestedJabas: number;
  alreadyAssignedBeforeRoute: number;
  pendingBeforeRoute: number;
  programmedJabas: number;
  realJabas: number;
  unit: string;
  density: number;
  priceKg: number;
  selectedWeight?: number;
  observation?: string;
}

interface Route {
  id: string;
  orderId: string;
  driverId?: string;
  driverName: string;
  truckPlate: string;
  trailerPlate: string;
  origin: string;
  loadPoint: string;
  destination: string;
  status: "Programada" | "En Movimiento" | "En Granja" | "En Carga" | "Retraso" | "Completada" | "Cancelada";
  eta: string;
  departureDate: string;
  departureTime: string;
  distanceKm: number;
  percentComplete: number;
  priceCategory: PriceCategory;
  loadLines: RouteLoadLine[];
  locked?: boolean;
  cargo?: string;
  observations?: string;
}

export function getRouteTotalProgrammed(route: Route): number {
  if (!route.loadLines || !Array.isArray(route.loadLines)) return 0;
  return route.loadLines.reduce((sum, line) => sum + (line.programmedJabas || 0), 0);
}

export function getRouteTotalReal(route: Route): number {
  if (!route.loadLines || !Array.isArray(route.loadLines)) return 0;
  return route.loadLines.reduce((sum, line) => sum + (line.realJabas || 0), 0);
}

export function getRouteDifference(route: Route): number {
  return getRouteTotalReal(route) - getRouteTotalProgrammed(route);
}

export function isRouteLocked(route: Route): boolean {
  return !!route.locked || route.status === "Completada" || route.status === "Cancelada";
}

export function getOrderAssignedJabasGlobal(orderId: string, routesList: Route[]): number {
  if (!Array.isArray(routesList)) return 0;
  return routesList
    .filter((r) => r.orderId === orderId)
    .reduce((sum, r) => sum + getRouteTotalProgrammed(r), 0);
}

export function getOrderPendingJabasGlobal(orderId: string, routesList: Route[], ordersList: PurchaseOrder[]): number {
  if (!Array.isArray(ordersList)) return 0;
  const order = ordersList.find((o) => o.id === orderId);
  if (!order) return 0;
  const totalRequested = order.products.reduce((sum, p) => sum + (p.jabas || 0), 0);
  const totalAssigned = getOrderAssignedJabasGlobal(orderId, routesList);
  return Math.max(0, totalRequested - totalAssigned);
}

export function normalizeRoutes(rawRoutes: any[]): Route[] {
  if (!Array.isArray(rawRoutes)) return [];
  return rawRoutes.map((r) => {
    const status = (r.status === "Programada" || r.status === "En Movimiento" || r.status === "En Granja" || r.status === "En Carga" || r.status === "Retraso" || r.status === "Completada" || r.status === "Cancelada")
      ? r.status
      : "Programada";
      
    const locked = r.locked !== undefined ? r.locked : (status === "Completada" || status === "Cancelada");
    
    const loadLines: RouteLoadLine[] = Array.isArray(r.loadLines) && r.loadLines.length > 0
      ? r.loadLines
      : [
          {
            productName: "Pollo Hembra",
            category: "Pollo",
            requestedJabas: 40,
            alreadyAssignedBeforeRoute: 0,
            pendingBeforeRoute: 40,
            programmedJabas: 40,
            realJabas: 40,
            unit: "Jabas",
            density: 0.85,
            priceKg: 1.20
          }
        ];

    const totalProgrammed = loadLines.reduce((sum, line) => sum + (line.programmedJabas || 0), 0);
    const cargo = r.cargo || `${loadLines.length} productos / ${totalProgrammed} Jabas`;

    return {
      id: r.id || "RT-NEW",
      orderId: r.orderId || "PED-UNKNOWN",
      driverId: r.driverId,
      driverName: r.driverName || "Sin asignar",
      truckPlate: r.truckPlate || "Sin placa",
      trailerPlate: r.trailerPlate || "Sin acoplado",
      origin: r.origin || "Planta Lurín",
      loadPoint: r.loadPoint || r.origin || "Granja Esperanza",
      destination: r.destination || "Planta Norte",
      status: status as Route["status"],
      eta: r.eta || "12:00 PM",
      departureDate: r.departureDate || "2026-07-15",
      departureTime: r.departureTime || "08:00",
      distanceKm: typeof r.distanceKm === "number" ? r.distanceKm : 100,
      percentComplete: typeof r.percentComplete === "number" ? r.percentComplete : 0,
      priceCategory: (r.priceCategory === 0 || r.priceCategory === 1 || r.priceCategory === 2 || r.priceCategory === 3 || r.priceCategory === 4) ? r.priceCategory : 0,
      loadLines,
      locked,
      cargo
    };
  });
}

export function normalizeProductCatalog(raw: any[]): ProductMaster[] {
  const result: ProductMaster[] = [];
  const initialWeights: { [key: string]: { min: number, max: number } } = {
    "pollo hembra": { min: 2.60, max: 3.00 },
    "pollo macho": { min: 2.70, max: 3.10 },
    "doble": { min: 2.80, max: 3.20 },
    "roja": { min: 2.40, max: 2.90 },
    "brasa": { min: 1.80, max: 2.30 },
    "brasa hembra": { min: 1.70, max: 2.20 },
    "brasa macho": { min: 1.90, max: 2.40 },
    "gallina": { min: 2.20, max: 2.80 },
    "gallo": { min: 2.80, max: 3.50 }
  };

  if (Array.isArray(raw)) {
    raw.forEach(p => {
      if (p && p.producto) {
        if (!result.some(existing => existing.producto.toLowerCase() === p.producto.toLowerCase())) {
          const key = p.producto.toLowerCase().trim();
          const defaultRange = initialWeights[key] || { min: 1.00, max: 5.00 };
          const minVal = p.pesoMin !== undefined ? Number(p.pesoMin) : defaultRange.min;
          const maxVal = p.pesoMax !== undefined ? Number(p.pesoMax) : defaultRange.max;
          result.push({
            id_producto: p.id_producto || `PROD-${String(result.length + 1).padStart(3, "0")}`,
            producto: p.producto,
            descripcion: p.descripcion || `Descripción de ${p.producto}`,
            pesoMin: isNaN(minVal) ? defaultRange.min : minVal,
            pesoMax: isNaN(maxVal) ? defaultRange.max : maxVal,
            activo: p.activo !== undefined ? p.activo : true
          });
        }
      }
    });
  }

  // Ensure standard products are in catalog
  const standardMain = [
    { name: "Pollo Hembra", desc: "Ave viva de sexo hembra destinada a traslado and procesamiento." },
    { name: "Pollo Macho", desc: "Ave viva de sexo macho destinada a traslado and procesamiento." },
    { name: "Doble", desc: "Producto avícola clasificado comercialmente como doble." },
    { name: "Roja", desc: "Producto avícola de categoría roja." },
    { name: "Brasa", desc: "Ave destinada a la categoría comercial brasa." },
    { name: "Brasa Hembra", desc: "Ave hembra destinada a la categoría comercial brasa." },
    { name: "Brasa Macho", desc: "Ave macho destinada a la categoría comercial brasa." }
  ];

  standardMain.forEach(std => {
    const exists = result.some(p => p.producto.toLowerCase() === std.name.toLowerCase());
    if (!exists) {
      const key = std.name.toLowerCase().trim();
      const defaultRange = initialWeights[key] || { min: 1.00, max: 5.00 };
      result.push({
        id_producto: `PROD-${String(result.length + 1).padStart(3, "0")}`,
        producto: std.name,
        descripcion: std.desc,
        pesoMin: defaultRange.min,
        pesoMax: defaultRange.max,
        activo: true
      });
    }
  });

  // Ensure legacy products are in catalog as inactive (LEGACY-001, LEGACY-002)
  const legacyItems = [
    { name: "Gallina", code: "LEGACY-001", desc: "Producto legacy inactivo de tipo Gallina" },
    { name: "Gallo", code: "LEGACY-002", desc: "Producto legacy inactivo de tipo Gallo" }
  ];

  legacyItems.forEach(item => {
    const exists = result.some(p => p.producto.toLowerCase() === item.name.toLowerCase());
    if (!exists) {
      const key = item.name.toLowerCase().trim();
      const defaultRange = initialWeights[key] || { min: 1.00, max: 5.00 };
      result.push({
        id_producto: item.code,
        producto: item.name,
        descripcion: item.desc,
        pesoMin: defaultRange.min,
        pesoMax: defaultRange.max,
        activo: false
      });
    }
  });

  return result;
}

export function normalizeProductLine(line: any, productCatalog: ProductMaster[]): ProductLine {
  if (!line) {
    return {
      productId: "LEGACY-999",
      name: "Desconocido",
      category: "General",
      requested: 0,
      jabas: 0,
      density: 10.0,
      selectedWeight: 1.00,
      unit: "Jabas",
      price: 1.0
    };
  }

  const name = line.name || line.productName || "Desconocido";
  const found = productCatalog.find(p => p.producto.toLowerCase() === name.toLowerCase());
  
  let productId = line.productId || line.id_producto || "";
  if (!productId) {
    if (found) {
      productId = found.id_producto;
    } else {
      productId = `LEGACY-${String(Math.random()).slice(2, 5)}`;
    }
  }

  const selectedWeight = typeof line.selectedWeight === "number"
    ? line.selectedWeight
    : (found ? found.pesoMin : 1.00);

  return {
    productId: productId,
    name: name,
    category: line.category || (found ? "Vivo" : "Legacy"),
    requested: typeof line.requested === "number" ? line.requested : (typeof line.requestedJabas === "number" ? line.requestedJabas : 0),
    jabas: typeof line.jabas === "number" ? line.jabas : (typeof line.requestedJabas === "number" ? line.requestedJabas : 0),
    density: typeof line.density === "number" ? line.density : 10.0,
    selectedWeight: selectedWeight,
    unit: line.unit || "Jabas",
    price: typeof line.price === "number" ? line.price : (typeof line.priceKg === "number" ? line.priceKg : 1.0)
  };
}

export function generateWeightOptions(min: number, max: number): number[] {
  const values: number[] = [];
  if (typeof min !== "number" || typeof max !== "number" || isNaN(min) || isNaN(max) || min <= 0) {
    return [1.00];
  }
  let current = Math.round(min * 100);
  const maxValue = Math.round(max * 100);

  while (current <= maxValue) {
    values.push(current / 100);
    current += 10;
  }

  if (values.length === 0 || values[values.length - 1] !== maxValue / 100) {
    values.push(maxValue / 100);
  }

  // Remove duplicates and sort just in case
  const uniqueValues = Array.from(new Set(values)).sort((a, b) => a - b);
  return uniqueValues;
}

export function normalizePurchaseOrders(rawOrders: any[], productCatalog: ProductMaster[]): PurchaseOrder[] {
  if (!Array.isArray(rawOrders)) return [];

  // Load suppliers from localStorage or default
  const savedSuppliers = localStorage.getItem("aveliza_suppliers_master");
  let suppliersList: Supplier[] = [];
  if (savedSuppliers) {
    try {
      suppliersList = JSON.parse(savedSuppliers);
    } catch {
      suppliersList = [];
    }
  }
  if (!Array.isArray(suppliersList) || suppliersList.length === 0) {
    suppliersList = [
      {
        id_proveedor: "PROV-001",
        nombre: "Granjas del Valle",
        granja: "Granja Esperanza",
        zona: "Galpón 4 - Zona Norte",
        estado: "Activo"
      },
      {
        id_proveedor: "PROV-002",
        nombre: "Granja San José",
        granja: "Granja San José",
        zona: "Sector Sur",
        estado: "Activo"
      }
    ];
    localStorage.setItem("aveliza_suppliers_master", JSON.stringify(suppliersList));
  }

  let legacyCounter = 1;

  const updatedOrders = rawOrders.map((o) => {
    const products = Array.isArray(o.products)
      ? o.products.map((p: any) => normalizeProductLine(p, productCatalog))
      : [];

    const providerName = o.provider || o.supplierName || "Proveedor Desconocido";

    // Try to find a supplier by supplierId
    let sId = o.supplierId;
    let sName = o.supplierName || o.provider || providerName;
    let fName = o.farmName;
    let sZone = o.supplierZone;

    let matchedSupplier = sId ? suppliersList.find(s => s.id_proveedor === sId) : null;
    if (!matchedSupplier) {
      // Find matching name (case insensitive, ignoring trimmed whitespace)
      matchedSupplier = suppliersList.find(s => s.nombre.trim().toLowerCase() === providerName.trim().toLowerCase());
    }

    if (matchedSupplier) {
      sId = matchedSupplier.id_proveedor;
      sName = matchedSupplier.nombre;
      fName = fName || matchedSupplier.granja;
      sZone = sZone || matchedSupplier.zona;
    } else {
      // Create automatically a legacy supplier
      const generatedId = `PROV-LEGACY-${String(legacyCounter++).padStart(3, "0")}`;
      matchedSupplier = {
        id_proveedor: generatedId,
        nombre: providerName,
        granja: "Sin definir",
        zona: "Sin definir",
        estado: "Inactivo"
      };
      suppliersList.push(matchedSupplier);
      // Save back to local storage
      localStorage.setItem("aveliza_suppliers_master", JSON.stringify(suppliersList));

      sId = matchedSupplier.id_proveedor;
      sName = matchedSupplier.nombre;
      fName = "Sin definir";
      sZone = "Sin definir";
    }

    return {
      id: o.id || "PED-UNKNOWN",
      date: o.date || "2026-07-15",
      provider: sName,
      carrier: o.carrier || "TransAveliza",
      destination: o.destination || "Planta Norte",
      status: o.status || "Sin ruta",
      products: products,
      routesAsigned: Array.isArray(o.routesAsigned) ? o.routesAsigned : [],
      supplierId: sId,
      supplierName: sName,
      farmName: fName,
      supplierZone: sZone
    };
  });

  return updatedOrders;
}

export function normalizeDriverAssignments(rawDrivers: any[], unidades: Unidad[]): DriverAssignment[] {
  if (!Array.isArray(rawDrivers)) return [];
  return rawDrivers.map((d) => {
    let truck = d.truck || "Sin unidad";
    let trailer = d.trailer || "Sin carreta";

    if (truck && truck !== "Sin unidad") {
      const truckPlate = extractTruckPlate(truck).toLowerCase().trim();
      const matchedUnit = unidades.find(u => extractTruckPlate(u.id).toLowerCase().trim() === truckPlate);
      if (matchedUnit) {
        truck = matchedUnit.id;
        if (matchedUnit.trailer) {
          trailer = matchedUnit.trailer;
        }
      }
    }

    return {
      id: d.id || `DRV-${String(Math.random()).slice(2, 5)}`,
      driverId: d.driverId || d.id || "",
      name: d.name || "Chofer Sin Nombre",
      license: d.license || "A-I",
      dni: d.dni || "00000000",
      carrier: d.carrier || "TransAveliza",
      truck: truck,
      trailer: trailer,
      status: d.status || "Activa",
      validFrom: d.validFrom || "2026-01-01",
      validTo: d.validTo || "Indefinido",
      isDefault: d.isDefault !== undefined ? d.isDefault : false,
      avatar: d.avatar || ""
    };
  });
}

export function normalizeRouteDriverReferences(rawRoutes: any[], drivers: DriverAssignment[]): any[] {
  if (!Array.isArray(rawRoutes)) return [];
  return rawRoutes.map((r) => {
    let driverId = r.driverId;
    let driverName = r.driverName || "Sin asignar";
    let truckPlate = r.truckPlate || "Sin placa";
    let trailerPlate = r.trailerPlate || "Sin acoplado";

    if (!driverId && r.driverName) {
      const foundDrv = drivers.find(d => d.name.toLowerCase().trim() === r.driverName.toLowerCase().trim());
      if (foundDrv) {
        driverId = foundDrv.id;
      }
    }

    if (r.status === "Programada" && driverId) {
      const foundDrv = drivers.find(d => d.id === driverId);
      if (foundDrv) {
        driverName = foundDrv.name;
        if (!truckPlate || truckPlate === "Sin placa" || truckPlate === "Sin unidad") {
          truckPlate = foundDrv.truck;
        }
        if (!trailerPlate || trailerPlate === "Sin acoplado" || trailerPlate === "Sin carreta") {
          trailerPlate = foundDrv.trailer;
        }
      }
    }

    return {
      ...r,
      driverId,
      driverName,
      truckPlate,
      trailerPlate
    };
  });
}

export function normalizeRouteProductReferences(rawRoutes: any[], productCatalog: ProductMaster[]): any[] {
  if (!Array.isArray(rawRoutes)) return [];
  return rawRoutes.map((r) => {
    const loadLines = Array.isArray(r.loadLines)
      ? r.loadLines.map((line: any) => {
          const name = line.productName || "Desconocido";
          const found = productCatalog.find(p => p.producto.toLowerCase() === name.toLowerCase());
          
          let productId = line.productId || line.id_producto || "";
          if (!productId) {
            if (found) {
              productId = found.id_producto;
            } else {
              productId = `LEGACY-${String(Math.random()).slice(2, 5)}`;
            }
          }

          return {
            ...line,
            productId: productId,
            productName: name,
            category: line.category || (found ? "Vivo" : "Legacy")
          };
        })
      : [];

    return {
      ...r,
      loadLines
    };
  });
}

interface Unidad {
  id: string; // Placa Camión / ID
  trailer: string; // Placa Carreta
}

// Default/mock datasets declared as module constants for safe fallback and synchronization
export const DEFAULT_DRIVERS: DriverAssignment[] = [
  {
    id: "DRV-001",
    name: "Ricardo Casales",
    license: "Fed-A1-4432",
    dni: "24.558.112",
    carrier: "TransAveliza",
    truck: "C-884-XJ (Tractor Volvo)",
    trailer: "R-002-YY (Remolque Frío)",
    status: "Activa",
    validFrom: "2026-01-01",
    validTo: "Indefinido",
    isDefault: true,
    avatar: "https://lh3.googleusercontent.com/aida-public/AB6AXuDqImcjOyaXYl_d36CHVfKHiooR7H_RNA35uf9Aet3soPwYLisrri08RZZwf7SRSmNhsD1G2BBQViP64uHvMa7vu9szEnVoTW7OYWsrV2NYlyvRYmKHW60rqIoh-AfoPkon7aNC8cFgLGkrEv7wbceFCnBmiLKJf29yLaRfK3UoyWE263lSOJlkTUHc9SH8QCVsPb1XmExNZJtWvA8-E-zadiDqfnNTpcvbvweooGeLdwu_hk4908Ws"
  },
  {
    id: "DRV-002",
    name: "Miguel Valadez",
    license: "Est-B2-8890",
    dni: "18.992.344",
    carrier: "LogiSwift",
    truck: "C-901-TR",
    trailer: "R-443-LL (Plataforma)",
    status: "Vencida",
    validFrom: "2025-10-12",
    validTo: "2026-05-15",
    isDefault: false,
    avatar: "https://lh3.googleusercontent.com/aida-public/AB6AXuAwJrwZSeYe11qMIUBAm8yWI5plNNj1rSD1XeQh6_UBwXV0_osJOG9FyVHlygkKuwU4HgJB5WYOnvSBmxpB5AwJD362RI6V2t2VZmKNo3mQQZDfkJFxrwyqlP3r32cl5L_27cDsfuYZWRgC5Mia5eB_XLIl8gmuKplfADrOWLKzOBnb4gaXxqk21vRN0rtgQOJSbWGBZeJo0hK-D4Oyy5AW3aCF2Lycb1UIKwd7eSjiMHjfsNeeRGro"
  },
  {
    id: "DRV-003",
    name: "Carlos Ortega",
    license: "Fed-A1-1122",
    dni: "21.005.671",
    carrier: "TransAveliza",
    truck: "C-111-MX (Kenworth)",
    trailer: "R-002-YY",
    status: "Mantenimiento",
    validFrom: "2026-03-15",
    validTo: "Indefinido",
    isDefault: true,
    avatar: "https://lh3.googleusercontent.com/aida-public/AB6AXuAtsLnS1OTouIlL7VrYPwf4ri2MQgd3SOEepJf2SBGOVXBP6YuxBaFAYc1A8_MtTpNgOVjT-IQZABJ4tzXUXGv3kwSnD7sZV0F38XrDvbXwRjLg78EX4X1gziUTU6QgMg70D797tIawaq13E30bJ-ZBhZpfq7AhFtu0JJVvldHVq0lK0huw7EOZabbyGsaqjM9JCpcMNyFBbsKagG7vvrskrrT8E6CiZl9kO22q-MRpbiP2qRsYg__A"
  },
  {
    id: "DRV-004",
    name: "Elena Sanchez",
    license: "Fed-B1-0098",
    dni: "30.122.551",
    carrier: "RutaNacional",
    truck: "C-552-RT",
    trailer: "Sin carreta",
    status: "Temporal",
    validFrom: "2026-05-20",
    validTo: "2026-05-25",
    isDefault: false,
    avatar: "https://lh3.googleusercontent.com/aida-public/AB6AXuADCobSJuYNHnxDHyt4n0Wi4JoOvHh34Eh-Bqqxodu3WLgnfDfOx0t76_5gPRxtGARUORRNfX3wsUiRwd9-6bBRJ6ZKN8KjXuJAKkX3CjZb2hIZ6m9yVJyIdeJYkTTkAKQVd3zQS9e1F-l6bnV8ZqLSMInknKAFtBqhg-agZPlP7XDYvNtrKsCPQkObMwE6ySTq7VjohlBvAU7BnSU7TheGXj_6tcBT7biv_T_U5IgswknBy-lfRN3b"
  },
  {
    id: "DRV-005",
    name: "Juan Pérez",
    license: "Est-B1-9922",
    dni: "27.114.009",
    carrier: "TransAveliza",
    truck: "Sin unidad",
    trailer: "Sin carreta",
    status: "Inactiva",
    validFrom: "-",
    validTo: "-",
    isDefault: false,
    avatar: ""
  }
];

export const DEFAULT_UNIDADES: Unidad[] = [
  { id: "C-884-XJ", trailer: "R-002-YY (Remolque Frío)" },
  { id: "C-111-MX", trailer: "R-443-LL (Plataforma)" },
  { id: "C-552-RT", trailer: "Sin carreta" },
  { id: "V4C-821", trailer: "R-002-YY (Remolque Frío)" },
  { id: "H2D-550", trailer: "R-443-LL (Plataforma)" },
  { id: "W8B-119", trailer: "R-119-RT" }
];

// Helper methods to read fallback arrays
function getStoredDrivers(): DriverAssignment[] {
  const saved = localStorage.getItem("aveliza_drivers");
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch {
      return DEFAULT_DRIVERS;
    }
  }
  return DEFAULT_DRIVERS;
}

function getStoredUnidades(): Unidad[] {
  const saved = localStorage.getItem("aveliza_unidades");
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch {
      return DEFAULT_UNIDADES;
    }
  }
  return DEFAULT_UNIDADES;
}

// Centralized helper functions
export function extractTruckPlate(value: string): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (trimmed.toLowerCase().startsWith("sin")) return "";
  const match = trimmed.match(/^([A-Z0-9-]+)/i);
  return match ? match[1] : trimmed;
}

export function extractTrailerPlate(value: string): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (trimmed.toLowerCase().startsWith("sin")) return "";
  const match = trimmed.match(/^([A-Z0-9-]+)/i);
  return match ? match[1] : trimmed;
}

export function getActiveDrivers(driversList?: DriverAssignment[]): DriverAssignment[] {
  const list = driversList || getStoredDrivers();
  return list.filter((d) => d.status === "Activa");
}

export function getDriverById(driverId: string, driversList?: DriverAssignment[]): DriverAssignment | null {
  const list = driversList || getStoredDrivers();
  return list.find((d) => d.id === driverId || d.driverId === driverId) || null;
}

export function getDriverByName(driverName: string, driversList?: DriverAssignment[]): DriverAssignment | null {
  const list = driversList || getStoredDrivers();
  const nameLower = driverName.toLowerCase().trim();
  return list.find((d) => d.name.toLowerCase().trim() === nameLower) || null;
}

export function getDefaultDriverAssignment(driverIdOrName: string, driversList?: DriverAssignment[]): DriverAssignment | null {
  const list = driversList || getStoredDrivers();
  const search = driverIdOrName.toLowerCase().trim();
  const activeAss = list.filter((d) => 
    (d.id.toLowerCase().trim() === search || 
     (d.driverId && d.driverId.toLowerCase().trim() === search) || 
     d.name.toLowerCase().trim() === search) &&
    d.status === "Activa"
  );
  if (activeAss.length === 0) return null;
  const defaultAss = activeAss.find((d) => d.isDefault);
  return defaultAss || activeAss[0];
}

export function getUnidadByPlate(truckPlate: string, unidadesList?: Unidad[]): Unidad | null {
  const list = unidadesList || getStoredUnidades();
  const cleanPlate = extractTruckPlate(truckPlate).toLowerCase().trim();
  if (!cleanPlate) return null;
  return list.find((u) => extractTruckPlate(u.id).toLowerCase().trim() === cleanPlate) || null;
}

export function resolveDriverVehicle(
  driverId: string, 
  driversList?: DriverAssignment[], 
  unidadesList?: Unidad[]
): {
  driver: DriverAssignment | null;
  truckPlate: string;
  trailerPlate: string;
  carrier: string;
  valid: boolean;
  warning?: string;
} {
  const dList = driversList || getStoredDrivers();

  // Find driver first by ID, driverId, or Name (for backwards compatibility with old routes)
  const driver = getDriverById(driverId, dList) || getDriverByName(driverId, dList);

  if (!driver) {
    return {
      driver: null,
      truckPlate: "",
      trailerPlate: "",
      carrier: "",
      valid: false,
      warning: "Chofer no encontrado en el sistema."
    };
  }

  // Find active assignment
  const activeAssignment = getDefaultDriverAssignment(driver.id, dList);

  if (!activeAssignment) {
    let statusMsg = "El chofer está inactivo, vencido o no tiene asignaciones activas.";
    if (driver.status === "Vencida") {
      statusMsg = "La asignación del chofer ha vencido.";
    } else if (driver.status === "Inactiva") {
      statusMsg = "El chofer se encuentra inactivo.";
    } else if (driver.status === "Mantenimiento") {
      statusMsg = "El chofer se encuentra en mantenimiento.";
    }
    return {
      driver,
      truckPlate: "",
      trailerPlate: "",
      carrier: driver.carrier || "",
      valid: false,
      warning: statusMsg
    };
  }

  const truckPlate = extractTruckPlate(activeAssignment.truck);
  const trailerPlate = extractTrailerPlate(activeAssignment.trailer);

  if (!truckPlate) {
    return {
      driver: activeAssignment,
      truckPlate: "",
      trailerPlate: trailerPlate,
      carrier: activeAssignment.carrier,
      valid: false,
      warning: `El chofer ${activeAssignment.name} no cuenta con una unidad de camión activa.`
    };
  }

  // Check if truck or trailer is in maintenance
  const isTruckInMaint = dList.some((d) => d.status === "Mantenimiento" && extractTruckPlate(d.truck) === truckPlate) || truckPlate === "C-111-MX";
  const isTrailerInMaint = trailerPlate ? dList.some((d) => d.status === "Mantenimiento" && extractTrailerPlate(d.trailer) === trailerPlate) : false;

  let warning: string | undefined = undefined;
  if (isTruckInMaint || isTrailerInMaint) {
    warning = "La unidad asignada (camión o carreta) se encuentra en mantenimiento.";
  }

  return {
    driver: activeAssignment,
    truckPlate,
    trailerPlate,
    carrier: activeAssignment.carrier,
    valid: true,
    warning
  };
}

export type UserRole = "Administrador" | "Usuario Comprador" | "Programador T1" | "Chofer";

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
}

export const mockUsers: AppUser[] = [
  {
    id: "USR-001",
    name: "Admin User",
    email: "admin@aveliza.com",
    role: "Administrador",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces"
  },
  {
    id: "USR-002",
    name: "Comprador MP",
    email: "compras@aveliza.com",
    role: "Usuario Comprador",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=faces"
  },
  {
    id: "USR-003",
    name: "Programador T1",
    email: "programador@aveliza.com",
    role: "Programador T1",
    avatar: "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=100&h=100&fit=crop&crop=faces"
  },
  {
    id: "USR-004",
    name: "Carlos Huamán",
    email: "chofer@aveliza.com",
    role: "Chofer",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop&crop=faces"
  }
];

export const navItems = [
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

const PUBLIC_POWER_BI_URL = "https://app.powerbi.com/view?r=eyJrIjoiMGMxNjAzYjctMzk1OC00MGFhLWFiZTMtZDQzMmI0NGJjNWMyIiwidCI6ImUyM2QxMDNmLWExYjAtNGUyOS1iZGU0LTQ5ZDFkNzU0NzAyMiJ9";


export default function App() {
  // Authentication states
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    const saved = localStorage.getItem("aveliza_current_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem("aveliza_current_user") !== null;
  });
  const [loginEmail, setLoginEmail] = useState<string>("");
  const [loginPassword, setLoginPassword] = useState<string>("");
  const [loginError, setLoginError] = useState<string>("");

  // State variables loaded from localStorage or initialized with premium mock data matching screenshots
  const [currentTab, setCurrentTab] = useState<string>("dashboard");

  const isAdmin = currentUser?.role === "Administrador";
  const isComprador = currentUser?.role === "Usuario Comprador";
  const isProgramador = currentUser?.role === "Programador T1";
  const isChofer = currentUser?.role === "Chofer";

  const canManageSuppliers = currentUser?.role === "Administrador";
  const canViewSuppliers =
    currentUser?.role === "Administrador" ||
    currentUser?.role === "Usuario Comprador" ||
    currentUser?.role === "Programador T1";

  const canAccessTab = (tabId: string): boolean => {
    if (!currentUser) return false;
    if (currentUser.role === "Administrador") return true;
    const item = navItems.find((n) => n.id === tabId);
    if (!item) return false;
    return item.roles.includes(currentUser.role);
  };

  useEffect(() => {
    if (isAuthenticated && currentUser) {
      if (!canAccessTab(currentTab)) {
        const allowedTab = navItems.find((item) => {
          if (currentUser.role === "Administrador") return true;
          return item.roles.includes(currentUser.role);
        });
        if (allowedTab) {
          setCurrentTab(allowedTab.id);
        }
      }
    }
  }, [currentUser, isAuthenticated, currentTab]);
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Helpers para la lógica de estado de pedidos y rutas
  const getOrderTotalJabas = (order: PurchaseOrder): number => {
    if (!order || !order.products) return 0;
    return order.products.reduce((acc, p) => acc + (p.jabas || p.requested || 0), 0);
  };

  const getOrderProgrammedJabas = (orderId: string): number => {
    return routes
      .filter((r) => r.orderId === orderId && r.status !== "Cancelada")
      .reduce((sum, r) => {
        if (!r.loadLines) return 0;
        return sum + r.loadLines.reduce((acc, l) => acc + (l.programmedJabas || 0), 0);
      }, 0);
  };

  const getOrderRealJabas = (orderId: string): number => {
    return routes
      .filter((r) => r.orderId === orderId && r.status !== "Programada" && r.status !== "Cancelada")
      .reduce((sum, r) => {
        if (!r.loadLines) return 0;
        return sum + r.loadLines.reduce((acc, l) => acc + (l.realJabas || 0), 0);
      }, 0);
  };

  const getOrderPendingToProgram = (order: PurchaseOrder): number => {
    const total = getOrderTotalJabas(order);
    const programmed = getOrderProgrammedJabas(order.id);
    return Math.max(0, total - programmed);
  };

  const getOrderPendingToCollect = (order: PurchaseOrder): number => {
    const total = getOrderTotalJabas(order);
    const real = getOrderRealJabas(order.id);
    return Math.max(0, total - real);
  };

  const getComputedOrderStatus = (order: PurchaseOrder): string => {
    const total = getOrderTotalJabas(order);
    const programmed = getOrderProgrammedJabas(order.id);
    const real = getOrderRealJabas(order.id);

    // Si hay rutas con diferencia (Completadas o confirmadas que tengan diferencia entre real y programado)
    const orderRoutes = routes.filter((r) => r.orderId === order.id && r.status !== "Cancelada");
    const hasDiff = orderRoutes.some((r) => {
      if (r.status === "Completada" || r.status === "En Carga" || r.status === "En Movimiento" || r.status === "En Granja" || r.status === "Retraso") {
        return (r.loadLines || []).some((l) => (l.realJabas ?? 0) !== (l.programmedJabas ?? 0));
      }
      return false;
    });

    if (hasDiff) return "Con diferencia";
    if (real >= total) return "Completado";
    if (programmed >= total && real < total) return "Programado";
    if (programmed > 0 && programmed < total) return "Parcial";
    return "Sin ruta";
  };

  // Product Catalog / Master States & Helpers
  const [unidades, setUnidades] = useState<Unidad[]>(() => {
    const saved = localStorage.getItem("aveliza_unidades");
    let result = DEFAULT_UNIDADES;
    if (saved) {
      try {
        result = JSON.parse(saved);
      } catch {
        result = DEFAULT_UNIDADES;
      }
    }
    localStorage.setItem("aveliza_unidades", JSON.stringify(result));
    return result;
  });

  useEffect(() => {
    localStorage.setItem("aveliza_unidades", JSON.stringify(unidades));
  }, [unidades]);

  const [productCatalog, setProductCatalog] = useState<ProductMaster[]>(() => {
    const saved = localStorage.getItem("aveliza_products_master");
    let raw = [];
    if (saved) {
      try {
        raw = JSON.parse(saved);
      } catch {
        raw = [];
      }
    } else {
      raw = [
        { id_producto: "PROD-001", producto: "Pollo Hembra", descripcion: "Ave viva de sexo hembra destinada a traslado and procesamiento.", activo: true },
        { id_producto: "PROD-002", producto: "Pollo Macho", descripcion: "Ave viva de sexo macho destinada a traslado and procesamiento.", activo: true },
        { id_producto: "PROD-003", producto: "Doble", descripcion: "Producto avícola clasificado comercialmente como doble.", activo: true },
        { id_producto: "PROD-004", producto: "Roja", descripcion: "Producto avícola de categoría roja.", activo: true },
        { id_producto: "PROD-005", producto: "Brasa", descripcion: "Ave destinada a la categoría comercial brasa.", activo: true },
        { id_producto: "PROD-006", producto: "Brasa Hembra", descripcion: "Ave hembra destinada a la categoría comercial brasa.", activo: true },
        { id_producto: "PROD-007", producto: "Brasa Macho", descripcion: "Ave macho destinada a la categoría comercial brasa.", activo: true }
      ];
    }
    const normalized = normalizeProductCatalog(raw);
    localStorage.setItem("aveliza_products_master", JSON.stringify(normalized));
    return normalized;
  });

  useEffect(() => {
    localStorage.setItem("aveliza_products_master", JSON.stringify(productCatalog));
  }, [productCatalog]);

  const getActiveProducts = (): ProductMaster[] => {
    return productCatalog.filter((p) => p.activo);
  };

  const getProductById = (idProducto: string): ProductMaster | undefined => {
    return productCatalog.find((p) => p.id_producto === idProducto);
  };

  const getProductByName = (productName: string): ProductMaster | undefined => {
    return productCatalog.find((p) => p.producto.toLowerCase() === productName.toLowerCase());
  };

  const isProductInactive = (productName: string): boolean => {
    const p = getProductByName(productName);
    return p ? !p.activo : false;
  };

  const generateProductId = (): string => {
    const currentIds = productCatalog.map((p) => {
      const match = p.id_producto.match(/PROD-(\d+)/);
      return match ? parseInt(match[1], 10) : 0;
    });
    const maxId = currentIds.length > 0 ? Math.max(...currentIds) : 0;
    const nextId = maxId + 1;
    return `PROD-${String(nextId).padStart(3, "0")}`;
  };

  const isProductUsed = (id: string): boolean => {
    const prod = productCatalog.find((p) => p.id_producto === id);
    if (!prod) return false;
    const productName = prod.producto;

    const usedInOrders = orders && orders.some((o) =>
      o.products?.some((p) => p.name.toLowerCase() === productName.toLowerCase())
    );
    if (usedInOrders) return true;

    const usedInRoutes = routes && routes.some((r) =>
      r.loadLines?.some((l) => l.productName.toLowerCase() === productName.toLowerCase())
    );
    return !!usedInRoutes;
  };

  const getOrderAssignedJabas = (orderId: string): number => {
    return getOrderProgrammedJabas(orderId);
  };

  const getOrderPendingJabas = (orderId: string): number => {
    const ord = orders.find((o) => o.id === orderId);
    return ord ? getOrderPendingToProgram(ord) : 0;
  };

  const [orders, setPurchaseOrders] = useState<PurchaseOrder[]>(() => {
    const saved = localStorage.getItem("aveliza_orders");
    let raw = [];
    if (saved) {
      try {
        raw = JSON.parse(saved);
      } catch {
        raw = [];
      }
    } else {
      raw = [
        {
          id: "PED-102933",
          date: "2026-07-24",
          provider: "Granjas del Valle",
          carrier: "TransAveliza",
          destination: "Planta Norte",
          status: "Parcial",
          routesAsigned: ["RT-1102", "RT-1103"],
          products: [
            { name: "Pollo Hembra", category: "Vivo", requested: 40, jabas: 40, density: 10.5, unit: "Jabas", price: 1.0 },
            { name: "Pollo Macho", category: "Vivo", requested: 60, jabas: 40, density: 11.0, unit: "Jabas", price: 1.0 },
            { name: "Gallina", category: "Vivo", requested: 10, jabas: 10, density: 8.0, unit: "Jabas", price: 0.9 },
            { name: "Gallo", category: "Vivo", requested: 5, jabas: 5, density: 9.5, unit: "Jabas", price: 0.95 }
          ]
        },
        {
          id: "PED-102934",
          date: "2026-07-24",
          provider: "Suministros Avícolas S.A.",
          carrier: "LogiSwift",
          destination: "Planta Sur",
          status: "Sin ruta",
          routesAsigned: [],
          products: [
            { name: "Pollo Macho", category: "Vivo", requested: 50, jabas: 50, density: 11.0, unit: "Jabas", price: 1.05 },
            { name: "Gallina", category: "Vivo", requested: 30, jabas: 30, density: 8.0, unit: "Jabas", price: 0.9 }
          ]
        },
        {
          id: "PED-102935",
          date: "2026-07-25",
          provider: "Granja San José",
          carrier: "RutaNacional",
          destination: "Planta Norte",
          status: "Programado",
          routesAsigned: ["RT-1104"],
          products: [
            { name: "Pollo Hembra", category: "Vivo", requested: 120, jabas: 120, density: 10.0, unit: "Jabas", price: 0.98 },
            { name: "Gallo", category: "Vivo", requested: 90, jabas: 90, density: 9.0, unit: "Jabas", price: 1.15 }
          ]
        }
      ];
    }
    const savedCatalog = localStorage.getItem("aveliza_products_master");
    let cat = [];
    if (savedCatalog) {
      try {
        cat = JSON.parse(savedCatalog);
      } catch {
        cat = [];
      }
    }
    const currentCatalog = normalizeProductCatalog(cat);
    const normalized = normalizePurchaseOrders(raw, currentCatalog);
    localStorage.setItem("aveliza_orders", JSON.stringify(normalized));
    return normalized;
  });

  useEffect(() => {
    localStorage.setItem("aveliza_orders", JSON.stringify(orders));
  }, [orders]);

  const [driversMaster, setDriversMaster] = useState<Driver[]>(() => {
    const saved = localStorage.getItem("aveliza_drivers_master_official");
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    const savedOld = localStorage.getItem("aveliza_drivers");
    let oldList = [];
    if (savedOld) {
      try { oldList = JSON.parse(savedOld); } catch {}
    }
    if (!oldList || oldList.length === 0) {
      oldList = DEFAULT_DRIVERS;
    }
    const migrated: Driver[] = oldList.map((d: any) => {
      let mappedStatus: "Activo" | "Inactivo" | "Suspendido" | "Licencia vencida" = "Activo";
      if (d.status === "Inactiva") mappedStatus = "Inactivo";
      else if (d.status === "Vencida") mappedStatus = "Licencia vencida";
      return {
        id: d.driverId || d.id || `DRV-${Math.floor(1000 + Math.random() * 9000)}`,
        fullName: d.name,
        dni: d.dni,
        licenseNumber: d.license,
        licenseCategory: d.license.includes("B1") ? "A-IIb" : d.license.includes("A1") ? "A-I" : "A-IIIc",
        phone: "+51 987 654 321",
        email: `${d.name.toLowerCase().replace(/\s+/g, '')}@aveliza.com`,
        carrier: d.carrier,
        status: mappedStatus,
        validFrom: d.validFrom === "-" ? "2026-01-01" : d.validFrom,
        validUntil: d.validTo === "Indefinido" || d.validTo === "-" ? undefined : d.validTo,
        observations: ""
      };
    });
    const unique: Driver[] = [];
    migrated.forEach(m => {
      if (!unique.some(u => u.dni === m.dni)) {
        unique.push(m);
      }
    });
    localStorage.setItem("aveliza_drivers_master_official", JSON.stringify(unique));
    return unique;
  });

  const [vehicleAssignments, setVehicleAssignments] = useState<DriverVehicleAssignment[]>(() => {
    const saved = localStorage.getItem("aveliza_driver_vehicle_assignments_official");
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    const savedOld = localStorage.getItem("aveliza_drivers");
    let oldList = [];
    if (savedOld) {
      try { oldList = JSON.parse(savedOld); } catch {}
    }
    if (!oldList || oldList.length === 0) {
      oldList = DEFAULT_DRIVERS;
    }
    const migrated: DriverVehicleAssignment[] = oldList.map((d: any) => {
      return {
        id: d.id || `ASS-${Math.floor(1000 + Math.random() * 9000)}`,
        driverId: d.driverId || d.id || `DRV-${Math.floor(1000 + Math.random() * 9000)}`,
        truckPlate: d.truck,
        trailerPlate: d.trailer,
        status: d.status,
        isDefault: d.isDefault !== undefined ? d.isDefault : false,
        validFrom: d.validFrom === "-" ? "2026-01-01" : d.validFrom,
        validUntil: d.validTo === "-" ? "Indefinido" : d.validTo
      };
    });
    localStorage.setItem("aveliza_driver_vehicle_assignments_official", JSON.stringify(migrated));
    return migrated;
  });

  const [drivers, setDrivers] = useState<DriverAssignment[]>([]);

  useEffect(() => {
    localStorage.setItem("aveliza_drivers_master_official", JSON.stringify(driversMaster));
  }, [driversMaster]);

  useEffect(() => {
    localStorage.setItem("aveliza_driver_vehicle_assignments_official", JSON.stringify(vehicleAssignments));
  }, [vehicleAssignments]);

  useEffect(() => {
    const computed: DriverAssignment[] = driversMaster.map(drv => {
      const activeAss = vehicleAssignments.find(a => a.driverId === drv.id && a.status === "Activa")
                    || vehicleAssignments.find(a => a.driverId === drv.id);
      return {
        id: activeAss?.id || `ASS-${drv.id}`,
        driverId: drv.id,
        name: drv.fullName,
        license: drv.licenseNumber,
        dni: drv.dni,
        carrier: drv.carrier,
        truck: activeAss?.truckPlate || "Sin unidad",
        trailer: activeAss?.trailerPlate || "Sin carreta",
        status: (activeAss?.status as any) || (drv.status === "Activo" ? "Activa" : "Inactiva"),
        validFrom: activeAss?.validFrom || drv.validFrom,
        validTo: activeAss?.validUntil || "Indefinido",
        isDefault: activeAss?.isDefault || false,
        avatar: ""
      };
    });
    setDrivers(computed);
    localStorage.setItem("aveliza_drivers", JSON.stringify(computed));
  }, [driversMaster, vehicleAssignments]);

  const [routes, setRoutes] = useState<Route[]>(() => {
    const saved = localStorage.getItem("aveliza_routes");
    let raw: any[] = [];
    if (saved) {
      try {
        raw = JSON.parse(saved);
      } catch {
        raw = [];
      }
    } else {
      raw = [
        {
          id: "RT-1102",
          orderId: "PED-102933",
          driverName: "Carlos Huamán",
          truckPlate: "V4C-821",
          trailerPlate: "R-002-YY",
          origin: "Planta Lurín",
          loadPoint: "Granja Esperanza",
          destination: "Planta Norte",
          status: "Programada",
          eta: "14:45 PM",
          departureDate: "2026-07-15",
          departureTime: "14:45",
          distanceKm: 124,
          percentComplete: 0,
          priceCategory: 1,
          loadLines: [
            {
              productName: "Pollo Hembra",
              category: "Pollo",
              requestedJabas: 40,
              alreadyAssignedBeforeRoute: 0,
              pendingBeforeRoute: 40,
              programmedJabas: 40,
              realJabas: 40,
              unit: "Jabas",
              density: 0.85,
              priceKg: 1.20
            },
            {
              productName: "Pollo Macho",
              category: "Pollo",
              requestedJabas: 60,
              alreadyAssignedBeforeRoute: 20,
              pendingBeforeRoute: 40,
              programmedJabas: 40,
              realJabas: 38,
              unit: "Jabas",
              density: 0.85,
              priceKg: 1.25
            },
            {
              productName: "Gallina",
              category: "Pollo",
              requestedJabas: 10,
              alreadyAssignedBeforeRoute: 0,
              pendingBeforeRoute: 10,
              programmedJabas: 10,
              realJabas: 10,
              unit: "Jabas",
              density: 0.80,
              priceKg: 0.95
            },
            {
              productName: "Gallo",
              category: "Pollo",
              requestedJabas: 5,
              alreadyAssignedBeforeRoute: 0,
              pendingBeforeRoute: 5,
              programmedJabas: 5,
              realJabas: 5,
              unit: "Jabas",
              density: 0.80,
              priceKg: 1.05
            }
          ],
          locked: false,
          cargo: "4 productos / 95 Jabas"
        },
        {
          id: "RT-1103",
          orderId: "PED-102933",
          driverName: "Jorge Salazar",
          truckPlate: "H2D-550",
          trailerPlate: "R-443-LL",
          origin: "Granja Santa Rosa",
          loadPoint: "Granja Santa Rosa",
          destination: "Despacho Sur",
          status: "En Granja",
          eta: "16:10 PM",
          departureDate: "2026-07-15",
          departureTime: "16:10",
          distanceKm: 98,
          percentComplete: 100,
          priceCategory: 2,
          loadLines: [
            {
              productName: "Pollo Macho",
              category: "Pollo",
              requestedJabas: 40,
              alreadyAssignedBeforeRoute: 0,
              pendingBeforeRoute: 40,
              programmedJabas: 40,
              realJabas: 40,
              unit: "Jabas",
              density: 0.85,
              priceKg: 1.25
            },
            {
              productName: "Gallina",
              category: "Pollo",
              requestedJabas: 20,
              alreadyAssignedBeforeRoute: 0,
              pendingBeforeRoute: 20,
              programmedJabas: 20,
              realJabas: 20,
              unit: "Jabas",
              density: 0.80,
              priceKg: 0.95
            }
          ],
          locked: false,
          cargo: "2 productos / 60 Jabas"
        },
        {
          id: "RT-1104",
          orderId: "PED-102935",
          driverName: "Manuel Ruiz",
          truckPlate: "W8B-119",
          trailerPlate: "R-119-RT",
          origin: "Centro Distribución",
          loadPoint: "Centro Distribución",
          destination: "Planta Chilca",
          status: "Retraso",
          eta: "--:--",
          departureDate: "2026-07-15",
          departureTime: "08:00",
          distanceKm: 145,
          percentComplete: 15,
          priceCategory: 1,
          loadLines: [
            {
              productName: "Alimento Concentrado",
              category: "Alimento",
              requestedJabas: 50,
              alreadyAssignedBeforeRoute: 0,
              pendingBeforeRoute: 50,
              programmedJabas: 50,
              realJabas: 50,
              unit: "Sacos",
              density: 1.0,
              priceKg: 0.85
            }
          ],
          locked: false,
          cargo: "Concentrado / 50 Sacos"
        }
      ];
    }
    const savedCatalog = localStorage.getItem("aveliza_products_master");
    let cat = [];
    if (savedCatalog) {
      try {
        cat = JSON.parse(savedCatalog);
      } catch {
        cat = [];
      }
    }
    const currentCatalog = normalizeProductCatalog(cat);

    const savedDrivers = localStorage.getItem("aveliza_drivers");
    let drvs = [];
    if (savedDrivers) {
      try {
        drvs = JSON.parse(savedDrivers);
      } catch {
        drvs = [];
      }
    }
    const savedUnits = localStorage.getItem("aveliza_unidades");
    let units = DEFAULT_UNIDADES;
    if (savedUnits) {
      try {
        units = JSON.parse(savedUnits);
      } catch {
        units = DEFAULT_UNIDADES;
      }
    }
    const currentDrivers = normalizeDriverAssignments(drvs, units);

    const normalizedRoutesList = normalizeRoutes(raw);
    const step1 = normalizeRouteDriverReferences(normalizedRoutesList, currentDrivers);
    const step2 = normalizeRouteProductReferences(step1, currentCatalog);
    localStorage.setItem("aveliza_routes", JSON.stringify(step2));
    return step2;
  });

  useEffect(() => {
    localStorage.setItem("aveliza_routes", JSON.stringify(routes));
  }, [routes]);

  // ================================== ESTADOS Y HELPERS: TRANSPORTISTAS ==================================
  const [carriers, setCarriers] = useState<Carrier[]>(() => {
    const saved = localStorage.getItem("aveliza_carriers_master");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch {}
    }
    return [
      { id_transportista: "TR-001", nombre: "TransAveliza", estado: "Activo" },
      { id_transportista: "TR-002", nombre: "LogiSwift", estado: "Activo" },
      { id_transportista: "TR-003", nombre: "RutaNacional", estado: "Activo" }
    ];
  });

  useEffect(() => {
    localStorage.setItem("aveliza_carriers_master", JSON.stringify(carriers));
  }, [carriers]);

  useEffect(() => {
    // Normalización de conductores existentes (Legacy)
    let carriersUpdated = false;
    let driversUpdated = false;
    
    let currentCarriers = [...carriers];
    const currentDrivers = [...driversMaster];

    const updatedDrivers = currentDrivers.map(d => {
      if (d.carrierId && d.carrierName) {
        return d;
      }

      const carrierNameRaw = d.carrier || d.carrierName || "TransAveliza";
      const cleanName = carrierNameRaw.trim();
      
      let foundCarrier = currentCarriers.find(c => c.nombre.trim().toLowerCase() === cleanName.toLowerCase());
      
      if (!foundCarrier) {
        const nextIdNum = currentCarriers.map(c => {
          const match = c.id_transportista.match(/^TR-(\d+)$/);
          return match ? parseInt(match[1], 10) : null;
        }).filter((id): id is number => id !== null && !isNaN(id));
        const nextId = nextIdNum.length > 0 ? Math.max(...nextIdNum) + 1 : 1;
        const generatedId = `TR-${String(nextId).padStart(3, "0")}`;
        
        foundCarrier = {
          id_transportista: generatedId,
          nombre: cleanName,
          estado: "Activo"
        };
        currentCarriers.push(foundCarrier);
        carriersUpdated = true;
      }

      driversUpdated = true;
      return {
        ...d,
        carrierId: foundCarrier.id_transportista,
        carrierName: foundCarrier.nombre,
        carrier: foundCarrier.nombre
      };
    });

    if (carriersUpdated) {
      setCarriers(currentCarriers);
      localStorage.setItem("aveliza_carriers_master", JSON.stringify(currentCarriers));
    }
    if (driversUpdated) {
      setDriversMaster(updatedDrivers);
      localStorage.setItem("aveliza_drivers_master_official", JSON.stringify(updatedDrivers));
    }
  }, []);

  const [showCarrierModal, setShowCarrierModal] = useState<boolean>(false);
  const [editingCarrier, setEditingCarrier] = useState<Carrier | null>(null);
  const [carrierFormId, setCarrierFormId] = useState<string>("");
  const [carrierFormName, setCarrierFormName] = useState<string>("");
  const [carrierFormStatus, setCarrierFormStatus] = useState<"Activo" | "Inactivo">("Activo");
  const [carrierSearch, setCarrierSearch] = useState<string>("");
  const [carrierStatusFilter, setCarrierStatusFilter] = useState<"Todos" | "Activo" | "Inactivo">("Todos");
  const [carrierError, setCarrierError] = useState<string>("");

  const getActiveCarriers = () => {
    return carriers.filter(c => c.estado === "Activo");
  };

  const getCarrierById = (idTransportista: string) => {
    return carriers.find(c => c.id_transportista === idTransportista);
  };

  const getCarrierByName = (nombre: string) => {
    const clean = nombre.trim().toLowerCase();
    return carriers.find(c => c.nombre.trim().toLowerCase() === clean);
  };

  const generateCarrierId = () => {
    const numericIds = carriers
      .map(c => {
        const match = c.id_transportista.match(/^TR-(\d+)$/);
        return match ? parseInt(match[1], 10) : null;
      })
      .filter((id): id is number => id !== null && !isNaN(id));
    const nextId = numericIds.length > 0 ? Math.max(...numericIds) + 1 : 1;
    return `TR-${String(nextId).padStart(3, "0")}`;
  };

  const isCarrierUsed = (idTransportista: string) => {
    const carrierObj = getCarrierById(idTransportista);
    if (!carrierObj) return false;
    const nameNorm = carrierObj.nombre.toLowerCase().trim();

    // 1. Drivers in driversMaster using this carrier
    const usedInDrivers = driversMaster.some(
      d => d.carrierId === idTransportista || d.carrierName?.toLowerCase().trim() === nameNorm || d.carrier?.toLowerCase().trim() === nameNorm
    );
    if (usedInDrivers) return true;

    // 2. Orders using this carrier
    const usedInOrders = orders.some(
      o => o.carrier?.toLowerCase().trim() === nameNorm
    );
    if (usedInOrders) return true;

    // 3. Routes with drivers of this carrier
    const usedInRoutes = routes.some(r => {
      if (r.driverName?.toLowerCase().trim() === "sin asignar") return false;
      const drvObj = driversMaster.find(d => d.fullName.toLowerCase().trim() === r.driverName?.toLowerCase().trim());
      if (drvObj) {
        return drvObj.carrierId === idTransportista || drvObj.carrierName?.toLowerCase().trim() === nameNorm;
      }
      return false;
    });
    if (usedInRoutes) return true;

    return false;
  };

  const openCreateCarrierModal = () => {
    setEditingCarrier(null);
    setCarrierFormId(generateCarrierId());
    setCarrierFormName("");
    setCarrierFormStatus("Activo");
    setCarrierError("");
    setShowCarrierModal(true);
  };

  const openEditCarrierModal = (carrier: Carrier) => {
    setEditingCarrier(carrier);
    setCarrierFormId(carrier.id_transportista);
    setCarrierFormName(carrier.nombre);
    setCarrierFormStatus(carrier.estado);
    setCarrierError("");
    setShowCarrierModal(true);
  };

  const handleSaveCarrier = () => {
    setCarrierError("");
    if (!carrierFormName.trim()) {
      setCarrierError("El nombre del transportista es obligatorio.");
      return;
    }

    const normName = carrierFormName.trim().toLowerCase().replace(/\s+/g, "");
    const duplicateName = carriers.find(
      c => c.nombre.trim().toLowerCase().replace(/\s+/g, "") === normName &&
           c.id_transportista !== carrierFormId
    );
    if (duplicateName) {
      setCarrierError(`El nombre del transportista "${carrierFormName}" ya existe.`);
      return;
    }

    const duplicateId = carriers.find(
      c => c.id_transportista === carrierFormId &&
           (!editingCarrier || editingCarrier.id_transportista !== carrierFormId)
    );
    if (duplicateId) {
      setCarrierError(`El ID de transportista "${carrierFormId}" ya está registrado.`);
      return;
    }

    if (editingCarrier) {
      if (editingCarrier.estado === "Activo" && carrierFormStatus === "Inactivo") {
        const confirmResult = window.confirm("¿Está seguro que desea desactivar este transportista? Al desactivarlo, no estará disponible para nuevos registros.");
        if (!confirmResult) return;
      }

      const updated = carriers.map(c => {
        if (c.id_transportista === editingCarrier.id_transportista) {
          return {
            ...c,
            nombre: carrierFormName.trim(),
            estado: carrierFormStatus
          };
        }
        return c;
      });
      setCarriers(updated);
    } else {
      const newCarrier: Carrier = {
        id_transportista: carrierFormId,
        nombre: carrierFormName.trim(),
        estado: carrierFormStatus
      };
      setCarriers([...carriers, newCarrier]);
    }
    setShowCarrierModal(false);
    setEditingCarrier(null);
  };

  const handleDeleteCarrier = (idTransportista: string) => {
    const carrierObj = getCarrierById(idTransportista);
    if (!carrierObj) return;

    if (isCarrierUsed(idTransportista)) {
      alert("No se puede eliminar este transportista porque tiene registros asociados (conductores, rutas o asignaciones). Puede cambiarlo a Inactivo.");
      return;
    }

    const confirmResult = window.confirm(`¿Está seguro de que desea eliminar permanentemente al transportista "${carrierObj.nombre}"?`);
    if (confirmResult) {
      setCarriers(carriers.filter(c => c.id_transportista !== idTransportista));
    }
  };

  const handleToggleCarrierStatus = (idTransportista: string) => {
    const carrierObj = getCarrierById(idTransportista);
    if (!carrierObj) return;

    const newStatus = carrierObj.estado === "Activo" ? "Inactivo" : "Activo";
    if (newStatus === "Inactivo") {
      const confirmResult = window.confirm(`¿Está seguro de que desea desactivar al transportista "${carrierObj.nombre}"?`);
      if (!confirmResult) return;
    }

    setCarriers(carriers.map(c => {
      if (c.id_transportista === idTransportista) {
        return {
          ...c,
          estado: newStatus
        };
      }
      return c;
    }));
  };

  // ================================== ESTADOS Y HELPERS: PROVEEDORES ==================================
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => {
    const saved = localStorage.getItem("aveliza_suppliers_master");

    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch {
        return [];
      }
    }

    return [
      {
        id_proveedor: "PROV-001",
        nombre: "Granjas del Valle",
        granja: "Granja Esperanza",
        zona: "Galpón 4 - Zona Norte",
        estado: "Activo"
      },
      {
        id_proveedor: "PROV-002",
        nombre: "Granja San José",
        granja: "Granja San José",
        zona: "Sector Sur",
        estado: "Activo"
      }
    ];
  });

  useEffect(() => {
    localStorage.setItem("aveliza_suppliers_master", JSON.stringify(suppliers));
  }, [suppliers]);

  const [showSupplierModal, setShowSupplierModal] = useState<boolean>(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [supplierFormId, setSupplierFormId] = useState<string>("");
  const [supplierFormName, setSupplierFormName] = useState<string>("");
  const [supplierFormFarm, setSupplierFormFarm] = useState<string>("");
  const [supplierFormZone, setSupplierFormZone] = useState<string>("");
  const [supplierFormStatus, setSupplierFormStatus] = useState<"Activo" | "Inactivo">("Activo");
  const [supplierSearch, setSupplierSearch] = useState<string>("");
  const [supplierStatusFilter, setSupplierStatusFilter] = useState<"Todos" | "Activo" | "Inactivo">("Todos");
  const [supplierError, setSupplierError] = useState<string>("");

  // Confirmation modal state
  const [showSupplierConfirmModal, setShowSupplierConfirmModal] = useState<boolean>(false);
  const [supplierConfirmId, setSupplierConfirmId] = useState<string>("");
  const [supplierConfirmAction, setSupplierConfirmAction] = useState<"delete" | "toggle">("delete");
  const [supplierConfirmMessage, setSupplierConfirmMessage] = useState<string>("");

  const getActiveSuppliers = () => {
    return suppliers.filter(s => s.estado === "Activo");
  };

  const getSupplierById = (idProveedor: string) => {
    return suppliers.find(s => s.id_proveedor === idProveedor);
  };

  const getSupplierByName = (nombre: string) => {
    const clean = nombre.trim().toLowerCase();
    return suppliers.find(s => s.nombre.trim().toLowerCase() === clean);
  };

  const generateSupplierId = () => {
    const numericIds = suppliers
      .map(s => {
        const match = s.id_proveedor.match(/^PROV-(\d+)$/);
        return match ? parseInt(match[1], 10) : null;
      })
      .filter((id): id is number => id !== null && !isNaN(id));
    const nextId = numericIds.length > 0 ? Math.max(...numericIds) + 1 : 1;
    return `PROV-${String(nextId).padStart(3, "0")}`;
  };

  const isSupplierUsed = (idProveedor: string) => {
    const sObj = getSupplierById(idProveedor);
    if (!sObj) return false;
    const nameNorm = sObj.nombre.toLowerCase().trim();
    return orders.some(o => 
      o.supplierId === idProveedor || 
      o.provider?.toLowerCase().trim() === nameNorm ||
      o.supplierName?.toLowerCase().trim() === nameNorm
    );
  };

  const openCreateSupplierModal = () => {
    if (!canManageSuppliers) {
      alert("No tienes permisos para modificar proveedores.");
      return;
    }
    setEditingSupplier(null);
    setSupplierFormId(generateSupplierId());
    setSupplierFormName("");
    setSupplierFormFarm("");
    setSupplierFormZone("");
    setSupplierFormStatus("Activo");
    setSupplierError("");
    setShowSupplierModal(true);
  };

  const openEditSupplierModal = (supplier: Supplier) => {
    if (!canManageSuppliers) {
      alert("No tienes permisos para modificar proveedores.");
      return;
    }
    setEditingSupplier(supplier);
    setSupplierFormId(supplier.id_proveedor);
    setSupplierFormName(supplier.nombre);
    setSupplierFormFarm(supplier.granja);
    setSupplierFormZone(supplier.zona);
    setSupplierFormStatus(supplier.estado);
    setSupplierError("");
    setShowSupplierModal(true);
  };

  const handleSaveSupplier = () => {
    if (!canManageSuppliers) {
      alert("No tienes permisos para modificar proveedores.");
      return;
    }
    setSupplierError("");
    if (!supplierFormName.trim()) {
      setSupplierError("El nombre del proveedor es obligatorio.");
      return;
    }
    if (!supplierFormFarm.trim()) {
      setSupplierError("La granja es obligatoria.");
      return;
    }
    if (!supplierFormZone.trim()) {
      setSupplierError("La zona es obligatoria.");
      return;
    }

    const normName = supplierFormName.trim().toLowerCase();
    const duplicateName = suppliers.find(
      s => s.nombre.trim().toLowerCase() === normName &&
           s.id_proveedor !== supplierFormId
    );
    if (duplicateName) {
      setSupplierError(`El nombre de proveedor "${supplierFormName}" ya existe.`);
      return;
    }

    const duplicateId = suppliers.find(
      s => s.id_proveedor === supplierFormId &&
           (!editingSupplier || editingSupplier.id_proveedor !== supplierFormId)
    );
    if (duplicateId) {
      setSupplierError(`El ID de proveedor "${supplierFormId}" ya está registrado.`);
      return;
    }

    if (editingSupplier) {
      const updated = suppliers.map(s => {
        if (s.id_proveedor === editingSupplier.id_proveedor) {
          return {
            ...s,
            nombre: supplierFormName.trim(),
            granja: supplierFormFarm.trim(),
            zona: supplierFormZone.trim(),
            estado: supplierFormStatus
          };
        }
        return s;
      });
      setSuppliers(updated);
    } else {
      const newSupplier: Supplier = {
        id_proveedor: supplierFormId,
        nombre: supplierFormName.trim(),
        granja: supplierFormFarm.trim(),
        zona: supplierFormZone.trim(),
        estado: supplierFormStatus
      };
      setSuppliers([...suppliers, newSupplier]);
    }
    setShowSupplierModal(false);
    setEditingSupplier(null);
  };

  const handleDeleteSupplier = (idProveedor: string) => {
    if (!canManageSuppliers) {
      alert("No tienes permisos para modificar proveedores.");
      return;
    }
    const sObj = getSupplierById(idProveedor);
    if (!sObj) return;

    if (isSupplierUsed(idProveedor)) {
      setSupplierConfirmId("");
      setSupplierConfirmAction("delete");
      setSupplierConfirmMessage("No se puede eliminar este proveedor porque tiene registros asociados (pedidos o rutas). Puede cambiarlo a Inactivo.");
      setShowSupplierConfirmModal(true);
      return;
    }

    setSupplierConfirmId(idProveedor);
    setSupplierConfirmAction("delete");
    setSupplierConfirmMessage(`¿Está seguro de que desea eliminar permanentemente al proveedor "${sObj.nombre}"?`);
    setShowSupplierConfirmModal(true);
  };

  const handleToggleSupplierStatus = (idProveedor: string) => {
    if (!canManageSuppliers) {
      alert("No tienes permisos para modificar proveedores.");
      return;
    }
    const sObj = getSupplierById(idProveedor);
    if (!sObj) return;

    const newStatus = sObj.estado === "Activo" ? "Inactivo" : "Activo";
    setSupplierConfirmId(idProveedor);
    setSupplierConfirmAction("toggle");
    setSupplierConfirmMessage(`¿Está seguro de que desea cambiar el estado del proveedor "${sObj.nombre}" a ${newStatus}?`);
    setShowSupplierConfirmModal(true);
  };

  const confirmSupplierAction = () => {
    if (!canManageSuppliers) {
      alert("No tienes permisos para modificar proveedores.");
      return;
    }
    if (supplierConfirmAction === "delete" && supplierConfirmId) {
      setSuppliers(suppliers.filter(s => s.id_proveedor !== supplierConfirmId));
    } else if (supplierConfirmAction === "toggle" && supplierConfirmId) {
      setSuppliers(suppliers.map(s => {
        if (s.id_proveedor === supplierConfirmId) {
          return { ...s, estado: s.estado === "Activo" ? "Inactivo" : "Activo" };
        }
        return s;
      }));
    }
    setShowSupplierConfirmModal(false);
    setSupplierConfirmId("");
  };

  // CRUD states for Choferes
  const [showDriverCrudModal, setShowDriverCrudModal] = useState<boolean>(false);
  const [editingDriver, setEditingDriver] = useState<DriverAssignment | null>(null);
  const [editingDriverMaster, setEditingDriverMaster] = useState<Driver | null>(null);

  // Form states for Choferes
  const [driverFormDni, setDriverFormDni] = useState<string>("");
  const [driverFormName, setDriverFormName] = useState<string>("");
  const [driverFormLicense, setDriverFormLicense] = useState<string>("");
  const [driverFormLicenseCategory, setDriverFormLicenseCategory] = useState<string>("A-I");
  const [driverFormPhone, setDriverFormPhone] = useState<string>("");
  const [driverFormEmail, setDriverFormEmail] = useState<string>("");
  const [driverFormCarrier, setDriverFormCarrier] = useState<string>("TransAveliza");
  const [driverFormTruck, setDriverFormTruck] = useState<string>("");
  const [driverFormTrailer, setDriverFormTrailer] = useState<string>("Sin carreta");
  const [driverFormStatus, setDriverFormStatus] = useState<"Activa" | "Vencida" | "Mantenimiento" | "Temporal" | "Inactiva">("Activa");
  const [driverFormStatusMaster, setDriverFormStatusMaster] = useState<"Activo" | "Inactivo" | "Suspendido" | "Licencia vencida">("Activo");
  const [driverFormValidFrom, setDriverFormValidFrom] = useState<string>("2026-07-15");
  const [driverFormValidTo, setDriverFormValidTo] = useState<string>("Indefinido");
  const [driverFormValidUntil, setDriverFormValidUntil] = useState<string>("");
  const [driverFormObservations, setDriverFormObservations] = useState<string>("");
  const [driverFormIsDefault, setDriverFormIsDefault] = useState<boolean>(false);
  const [driverError, setDriverError] = useState<string>("");
  const [assignmentError, setAssignmentError] = useState<string>("");

  // CRUD states for Unidades
  const [showUnidadCrudModal, setShowUnidadCrudModal] = useState<boolean>(false);
  const [editingUnidad, setEditingUnidad] = useState<Unidad | null>(null);

  // Form states for Unidades
  const [unidadFormPlaca, setUnidadFormPlaca] = useState<string>("");
  const [unidadFormTrailer, setUnidadFormTrailer] = useState<string>("Sin carreta");

  // Product Master CRUD States & Handlers
  const [showProductModal, setShowProductModal] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<ProductMaster | null>(null);
  const [productFormId, setProductFormId] = useState<string>("");
  const [productFormName, setProductFormName] = useState<string>("");
  const [productFormDescription, setProductFormDescription] = useState<string>("");
  const [productFormPesoMin, setProductFormPesoMin] = useState<string>("");
  const [productFormPesoMax, setProductFormPesoMax] = useState<string>("");
  const [productFormActive, setProductFormActive] = useState<boolean>(true);
  const [productFormError, setProductFormError] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState<string>("");
  const [productStatusFilter, setProductStatusFilter] = useState<"Todos" | "Activos" | "Inactivos">("Todos");
  const [productFeedback, setProductFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const showProductFeedback = (type: "success" | "error", message: string) => {
    setProductFeedback({ type, message });
    setTimeout(() => {
      setProductFeedback(null);
    }, 4000);
  };

  const openCreateProductModal = () => {
    setEditingProduct(null);
    setProductFormId(generateProductId());
    setProductFormName("");
    setProductFormDescription("");
    setProductFormPesoMin("");
    setProductFormPesoMax("");
    setProductFormActive(true);
    setProductFormError(null);
    setShowProductModal(true);
  };

  const openEditProductModal = (prod: ProductMaster) => {
    setEditingProduct(prod);
    setProductFormId(prod.id_producto);
    setProductFormName(prod.producto);
    setProductFormDescription(prod.descripcion);
    setProductFormPesoMin(prod.pesoMin !== undefined ? String(prod.pesoMin) : "");
    setProductFormPesoMax(prod.pesoMax !== undefined ? String(prod.pesoMax) : "");
    setProductFormActive(prod.activo);
    setProductFormError(null);
    setShowProductModal(true);
  };

  const handleSaveProduct = () => {
    setProductFormError(null);
    const trimmedName = productFormName.trim();
    const trimmedDesc = productFormDescription.trim();

    if (!trimmedName) {
      setProductFormError("El nombre del producto no puede estar vacío.");
      return;
    }

    if (!trimmedDesc) {
      setProductFormError("La descripción del producto es obligatoria.");
      return;
    }

    // Rule: "No permitir dos productos activos con el mismo nombre ignorando mayúsculas/minúsculas."
    if (productFormActive) {
      const duplicateName = productCatalog.some((p) => {
        if (editingProduct && p.id_producto === editingProduct.id_producto) {
          return false;
        }
        return p.activo && p.producto.toLowerCase() === trimmedName.toLowerCase();
      });

      if (duplicateName) {
        setProductFormError("Ya existe un producto activo con este mismo nombre.");
        return;
      }
    }

    if (editingProduct) {
      // Edit mode
      const minWeight = parseFloat(productFormPesoMin);
      const maxWeight = parseFloat(productFormPesoMax);

      if (isNaN(minWeight) || minWeight <= 0) {
        setProductFormError("El peso mínimo debe ser mayor que 0.");
        return;
      }
      if (isNaN(maxWeight)) {
        setProductFormError("El peso máximo es obligatorio.");
        return;
      }
      if (maxWeight < minWeight) {
        setProductFormError("El peso máximo no puede ser menor que el peso mínimo.");
        return;
      }

      const finalMinWeight = Math.round(minWeight * 100) / 100;
      const finalMaxWeight = Math.round(maxWeight * 100) / 100;

      const updated = productCatalog.map((p) => {
        if (p.id_producto === editingProduct.id_producto) {
          return {
            ...p,
            producto: trimmedName,
            descripcion: trimmedDesc,
            pesoMin: finalMinWeight,
            pesoMax: finalMaxWeight,
            activo: productFormActive
          };
        }
        return p;
      });
      setProductCatalog(updated);
      showProductFeedback("success", `Producto "${trimmedName}" actualizado exitosamente.`);
    } else {
      // Create mode
      if (productCatalog.some((p) => p.id_producto === productFormId)) {
        setProductFormError("El ID del producto ya existe.");
        return;
      }

      const minWeight = parseFloat(productFormPesoMin);
      const maxWeight = parseFloat(productFormPesoMax);

      if (isNaN(minWeight) || minWeight <= 0) {
        setProductFormError("El peso mínimo debe ser mayor que 0.");
        return;
      }
      if (isNaN(maxWeight)) {
        setProductFormError("El peso máximo es obligatorio.");
        return;
      }
      if (maxWeight < minWeight) {
        setProductFormError("El peso máximo no puede ser menor que el peso mínimo.");
        return;
      }

      const finalMinWeight = Math.round(minWeight * 100) / 100;
      const finalMaxWeight = Math.round(maxWeight * 100) / 100;

      const newProduct: ProductMaster = {
        id_producto: productFormId,
        producto: trimmedName,
        descripcion: trimmedDesc,
        pesoMin: finalMinWeight,
        pesoMax: finalMaxWeight,
        activo: productFormActive
      };
      setProductCatalog([...productCatalog, newProduct]);
      showProductFeedback("success", `Producto "${trimmedName}" creado exitosamente.`);
    }

    setShowProductModal(false);
    setEditingProduct(null);
  };

  const handleToggleProductStatus = (id: string) => {
    const prod = productCatalog.find((p) => p.id_producto === id);
    if (!prod) return;

    // Rule: "No permitir dos productos activos con el mismo nombre ignorando mayúsculas/minúsculas."
    if (!prod.activo) {
      const duplicateName = productCatalog.some(
        (p) => p.id_producto !== id && p.activo && p.producto.toLowerCase() === prod.producto.toLowerCase()
      );
      if (duplicateName) {
        showProductFeedback("error", `No se puede activar "${prod.producto}" porque ya existe otro producto activo con ese mismo nombre.`);
        return;
      }
    }

    const updated = productCatalog.map((p) => {
      if (p.id_producto === id) {
        return { ...p, activo: !p.activo };
      }
      return p;
    });
    setProductCatalog(updated);
    const newStatus = !prod.activo ? "activado" : "desactivado";
    showProductFeedback("success", `Producto "${prod.producto}" ${newStatus} exitosamente.`);
  };

  const handleDeleteProduct = (id: string) => {
    const prod = productCatalog.find((p) => p.id_producto === id);
    if (!prod) return;

    if (isProductUsed(id)) {
      showProductFeedback("error", `No se puede eliminar "${prod.producto}" porque está en uso en pedidos o rutas. Solo se permite desactivarlo.`);
      return;
    }

    const confirmDelete = window.confirm(`¿Está seguro de que desea eliminar permanentemente el producto "${prod.producto}"? Esta acción no se puede deshacer.`);
    if (confirmDelete) {
      setProductCatalog(productCatalog.filter((p) => p.id_producto !== id));
      showProductFeedback("success", `Producto "${prod.producto}" eliminado exitosamente.`);
    }
  };

  // CRUD states for Routes (Traslado T1)
  const [showRouteCrudModal, setShowRouteCrudModal] = useState<boolean>(false);
  const [editingRoute, setEditingRoute] = useState<Route | null>(null);
  const [routeFormOrderId, setRouteFormOrderId] = useState<string>("");
  const [routeFormDriverName, setRouteFormDriverName] = useState<string>("");
  const [routeFormTruckPlate, setRouteFormTruckPlate] = useState<string>("");
  const [routeFormTrailerPlate, setRouteFormTrailerPlate] = useState<string>("");
  const [routeFormOrigin, setRouteFormOrigin] = useState<string>("Planta Lurín");
  const [routeFormLoadPoint, setRouteFormLoadPoint] = useState<string>("");
  const [routeFormDestination, setRouteFormDestination] = useState<string>("");
  const [routeFormDepartureDate, setRouteFormDepartureDate] = useState<string>("2026-07-24");
  const [routeFormDepartureTime, setRouteFormDepartureTime] = useState<string>("14:30");
  const [routeFormEta, setRouteFormEta] = useState<string>("16:45");
  const [routeFormPriceCategory, setRouteFormPriceCategory] = useState<PriceCategory>(0);
  const [routeFormDistanceKm, setRouteFormDistanceKm] = useState<number>(100);
  const [routeFormObservations, setRouteFormObservations] = useState<string>("");
  const [routeFormLoadLines, setRouteFormLoadLines] = useState<RouteLoadLine[]>([]);
  const [showValidationTriggered, setShowValidationTriggered] = useState<boolean>(false);
  const [routeFilterOrderId, setRouteFilterOrderId] = useState<string>("");

  // Delete route confirmation modal states
  const [routeToDeleteObj, setRouteToDeleteObj] = useState<Route | null>(null);
  const [showDeleteRouteModal, setShowDeleteRouteModal] = useState<boolean>(false);
  const [deleteRouteError, setDeleteRouteError] = useState<string | null>(null);

  const isRouteLocked = (r: Route | null) => {
    if (!r) return false;
    return r.status === "Completada" || r.status === "Cancelada" || r.locked;
  };

  const getAlreadyAssignedBeforeCurrentRoute = (productName: string, orderId: string, currentRouteId?: string): number => {
    return routes
      .filter((r) => r.orderId === orderId && r.id !== currentRouteId && r.status !== "Cancelada")
      .flatMap((r) => r.loadLines || [])
      .filter((l) => l.productName === productName)
      .reduce((sum, l) => sum + (l.programmedJabas || 0), 0);
  };

  const getPendingJabasBeforeCurrentRoute = (productName: string, orderId: string, currentRouteId?: string): number => {
    const foundOrder = orders.find((o) => o.id === orderId);
    if (!foundOrder) return 0;
    const product = foundOrder.products?.find((p) => p.name === productName);
    if (!product) return 0;

    const assignedBefore = getAlreadyAssignedBeforeCurrentRoute(productName, orderId, currentRouteId);
    return Math.max(0, product.jabas - assignedBefore);
  };

  const getRouteValidationErrors = (): string[] => {
    const errors: string[] = [];
    if (!routeFormOrderId) {
      errors.push("Debe asociar un pedido.");
    }
    if (!routeFormDriverName.trim() || routeFormDriverName === "Sin asignar") {
      errors.push("Debe especificar un chofer.");
    } else {
      // Validate active assignment
      const activeDriver = drivers.find(d => d.name === routeFormDriverName && d.status === "Activa");
      const isHistorical = editingRoute && editingRoute.driverName === routeFormDriverName;
      if (!activeDriver && !isHistorical) {
        errors.push("El chofer seleccionado debe tener una asignación activa.");
      } else if (activeDriver) {
        const cleanTruck = extractTruckPlate(activeDriver.truck);
        if (!cleanTruck || cleanTruck === "Sin unidad" || cleanTruck === "Sin placa") {
          errors.push("La asignación del chofer no contiene un camión válido.");
        }
      }
    }
    if (!routeFormTruckPlate.trim() || routeFormTruckPlate === "Sin placa") {
      errors.push("Debe especificar la placa de la unidad/camión.");
    }
    if (!routeFormLoadPoint.trim()) {
      errors.push("Debe especificar el punto de carga.");
    }
    if (!routeFormDestination.trim()) {
      errors.push("Debe especificar el destino de la ruta.");
    }
    if (routeFormLoadLines.length === 0) {
      errors.push("Debe programar al menos una línea de carga.");
    }

    routeFormLoadLines.forEach((line) => {
      const isOrderProduct = routeFormOrderId && orders.find((o) => o.id === routeFormOrderId)?.products?.some((p) => p.name === line.productName);
      if (isOrderProduct) {
        const pending = getPendingJabasBeforeCurrentRoute(line.productName, routeFormOrderId, editingRoute?.id);
        if (line.programmedJabas > pending) {
          errors.push(`La carga programada de "${line.productName}" (${line.programmedJabas} Jabas) excede el pendiente antes de esta ruta (${pending} Jabas).`);
        }
      }
    });

    if (routeFormPriceCategory < 0 || routeFormPriceCategory > 4) {
      errors.push("La categoría de precio debe estar entre 0 y 4.");
    }

    return errors;
  };


  // Operational states & view helpers
  const [selectedRouteId, setSelectedRouteId] = useState<string>("RT-1102");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>("PED-102933");
  const [trasladoTab, setTrasladoTab] = useState<string>("pedidos");

  // Filter states
  const [driverSearch, setDriverSearch] = useState<string>("");
  const [driverStatusFilter, setDriverStatusFilter] = useState<string>("Todos");
  const [driverCarrierFilter, setDriverCarrierFilter] = useState<string>("Todos");
  const [unidadSearch, setUnidadSearch] = useState<string>("");

  // Creation forms and models
  const [showOrderModal, setShowOrderModal] = useState<boolean>(false);
  const [editingOrder, setEditingOrder] = useState<PurchaseOrder | null>(null);
  const [showAssignmentModal, setShowAssignmentModal] = useState<boolean>(false);
  const [showCargaRealModal, setShowCargaRealModal] = useState<boolean>(false);

  // New Order Form values
  const [newOrderDate, setNewOrderDate] = useState<string>("2026-07-24");
  const [newOrderProvider, setNewOrderProvider] = useState<string>("Granjas del Valle");
  const [newOrderCarrier, setNewOrderCarrier] = useState<string>("TransAveliza");
  const [newOrderDestination, setNewOrderDestination] = useState<string>("Planta Norte");
  const [newOrderLines, setNewOrderLines] = useState<ProductLine[]>([
    { name: "Pollo Hembra", category: "Vivo", requested: 40, jabas: 40, density: 0.85, unit: "Jabas", price: 1.2 },
    { name: "Pollo Macho", category: "Vivo", requested: 60, jabas: 60, density: 0.85, unit: "Jabas", price: 1.25 },
    { name: "Gallina", category: "Vivo", requested: 10, jabas: 10, density: 0.80, unit: "Jabas", price: 0.95 }
  ]);
  const [newOrderSupplierId, setNewOrderSupplierId] = useState<string>("");
  const [newOrderSupplierName, setNewOrderSupplierName] = useState<string>("");
  const [newOrderFarmName, setNewOrderFarmName] = useState<string>("");
  const [newOrderSupplierZone, setNewOrderSupplierZone] = useState<string>("");

  useEffect(() => {
    if (showOrderModal) {
      if (!editingOrder) {
        // Find first active supplier
        const activeSuppliers = suppliers.filter(s => s.estado === "Activo");
        if (activeSuppliers.length > 0) {
          const first = activeSuppliers[0];
          setNewOrderSupplierId(first.id_proveedor);
          setNewOrderSupplierName(first.nombre);
          setNewOrderFarmName(first.granja);
          setNewOrderSupplierZone(first.zona);
          setNewOrderProvider(first.nombre);
        } else {
          setNewOrderSupplierId("");
          setNewOrderSupplierName("");
          setNewOrderFarmName("");
          setNewOrderSupplierZone("");
          setNewOrderProvider("");
        }
      } else {
        // Editing an existing order
        // Find supplier by supplierId or supplierName
        let sObj = editingOrder.supplierId ? suppliers.find(s => s.id_proveedor === editingOrder.supplierId) : null;
        if (!sObj && editingOrder.provider) {
          sObj = suppliers.find(s => s.nombre.toLowerCase().trim() === editingOrder.provider.toLowerCase().trim());
        }
        if (sObj) {
          setNewOrderSupplierId(sObj.id_proveedor);
          setNewOrderSupplierName(sObj.nombre);
          setNewOrderFarmName(editingOrder.farmName || sObj.granja);
          setNewOrderSupplierZone(editingOrder.supplierZone || sObj.zona);
          setNewOrderProvider(sObj.nombre);
        } else {
          setNewOrderSupplierId(editingOrder.supplierId || "PROV-LEGACY-001");
          setNewOrderSupplierName(editingOrder.supplierName || editingOrder.provider || "Proveedor Desconocido");
          setNewOrderFarmName(editingOrder.farmName || "Sin definir");
          setNewOrderSupplierZone(editingOrder.supplierZone || "Sin definir");
          setNewOrderProvider(editingOrder.provider || "Proveedor Desconocido");
        }
      }
    }
  }, [showOrderModal, editingOrder, suppliers]);

  // New Assignment Form values
  const [newAssignDriver, setNewAssignDriver] = useState<string>("");
  const [newAssignCarrier, setNewAssignCarrier] = useState<string>("TransAveliza");
  const [newAssignTruck, setNewAssignTruck] = useState<string>("");
  const [newAssignTrailer, setNewAssignTrailer] = useState<string>("Sin carreta");
  const [newAssignValidFrom, setNewAssignFrom] = useState<string>("2026-07-14");
  const [newAssignValidTo, setNewAssignTo] = useState<string>("");
  const [newAssignIsDefault, setNewAssignIsDefault] = useState<boolean>(false);
  const [newAssignMaintWarning, setNewAssignMaintWarning] = useState<boolean>(false);
  const [newAssignObs, setNewAssignObs] = useState<string>("");

  // Register real load state
  const [selectedLoadOrder, setSelectedLoadOrder] = useState<PurchaseOrder | null>(null);
  const [selectedRouteForLoad, setSelectedRouteForLoad] = useState<Route | null>(null);
  const [modalLoadLines, setModalLoadLines] = useState<RouteLoadLine[]>([]);
  const [realLoads, setRealLoads] = useState<{ [key: string]: number }>({});
  const [realPrices, setRealPrices] = useState<{ [key: string]: number }>({});
  const [realObservations, setRealObservations] = useState<{ [key: string]: string }>({});
  const [evidencePhotos, setEvidencePhotos] = useState<{ [key: string]: string }>({});

  // Power BI module states
  const [pbiRefreshKey, setPbiRefreshKey] = useState<number>(0);
  const [showPbiFallback, setShowPbiFallback] = useState<boolean>(false);
  const [pbiLoading, setPbiLoading] = useState<boolean>(false);

  // User dropdown menu state
  const [showUserDropdown, setShowUserDropdown] = useState<boolean>(false);

  // Derived KPIs for Compras tab
  const totalOrdersCount = orders.length;
  const totalProductsCount = orders.reduce((sum, o) => sum + o.products.length, 0);
  const totalEstimatedAmount = orders.reduce((sum, o) => {
    return sum + o.products.reduce((sub, p) => sub + ((p.jabas || p.requested || 0) * (p.density || 1) * (p.price || 0)), 0);
  }, 0);
  const incompleteOrdersCount = orders.filter((o) => getComputedOrderStatus(o) !== "Completado").length;
  const readyForRouteCount = orders.filter((o) => {
    const status = getComputedOrderStatus(o);
    return status === "Programado" || status === "Parcial";
  }).length;

  // Trigger maintenance warning based on selected truck
  const handleAssignTruckChange = (val: string) => {
    setNewAssignTruck(val);
    if (val.includes("C-111-MX")) {
      setNewAssignMaintWarning(true);
    } else {
      setNewAssignMaintWarning(false);
    }
  };

  // Create or Edit order handler
  const handleCreateOrder = () => {
    if (newOrderLines.length === 0) {
      alert("Debe agregar al menos un producto al pedido.");
      return;
    }

    // Validate each line
    for (let i = 0; i < newOrderLines.length; i++) {
      const line = newOrderLines[i];
      if (!line.productId) {
        alert(`La línea ${i + 1} no tiene un producto seleccionado.`);
        return;
      }
      if (line.jabas <= 0) {
        alert(`La cantidad de jabas para el producto "${line.name}" debe ser mayor que 0.`);
        return;
      }
      if (line.density <= 0) {
        alert(`Ingresa una densidad válida para "${line.name}".`);
        return;
      }
      if (line.price < 0) {
        alert(`El precio unitario para el producto "${line.name}" no puede ser negativo.`);
        return;
      }

      // Check product range
      const prod = productCatalog.find(p => p.id_producto === line.productId);
      if (!prod) {
        alert(`El producto "${line.name}" no existe en el catálogo.`);
        return;
      }

      const hasValidRange = prod.pesoMin !== undefined && prod.pesoMax !== undefined && prod.pesoMin > 0 && prod.pesoMax >= prod.pesoMin;
      if (!hasValidRange) {
        alert(`Este producto ("${line.name}") no tiene un rango de peso configurado.`);
        return;
      }

      if (line.selectedWeight === undefined || isNaN(line.selectedWeight) || line.selectedWeight <= 0) {
        alert(`Selecciona un peso dentro del rango configurado para "${line.name}".`);
        return;
      }

      // Round to 2 decimals to avoid floating point issues
      const roundedMin = Math.round(prod.pesoMin * 100) / 100;
      const roundedMax = Math.round(prod.pesoMax * 100) / 100;
      const roundedSel = Math.round(line.selectedWeight * 100) / 100;

      if (roundedSel < roundedMin || roundedSel > roundedMax) {
        alert(`El peso seleccionado no corresponde al rango del producto "${line.name}". Rango permitido: ${roundedMin.toFixed(2)} kg – ${roundedMax.toFixed(2)} kg.`);
        return;
      }
    }

    if (!newOrderSupplierId) {
      alert("Debe seleccionar un proveedor para el pedido.");
      return;
    }

    const sObj = suppliers.find(s => s.id_proveedor === newOrderSupplierId);
    if (!editingOrder && sObj && sObj.estado === "Inactivo") {
      alert("No se puede crear un pedido con un proveedor inactivo.");
      return;
    }

    if (!newOrderFarmName) {
      alert("Falta definir la granja.");
      return;
    }

    if (!newOrderSupplierZone) {
      alert("Falta definir la zona.");
      return;
    }

    if (!newOrderDestination) {
      alert("Falta definir el destino.");
      return;
    }

    if (editingOrder) {
      // Edit existing order
      const updated = orders.map((o) => {
        if (o.id === editingOrder.id) {
          return {
            ...o,
            date: newOrderDate,
            provider: newOrderSupplierName,
            carrier: newOrderCarrier,
            destination: newOrderDestination,
            products: [...newOrderLines],
            supplierId: newOrderSupplierId,
            supplierName: newOrderSupplierName,
            farmName: newOrderFarmName,
            supplierZone: newOrderSupplierZone
          };
        }
        return o;
      });
      setPurchaseOrders(updated);
      localStorage.setItem("aveliza_orders", JSON.stringify(updated));
      setShowOrderModal(false);
      setEditingOrder(null);
      setExpandedOrderId(editingOrder.id);
    } else {
      // Create new order
      const newId = `PED-${102900 + orders.length + 1}`;
      const newOrder: PurchaseOrder = {
        id: newId,
        date: newOrderDate,
        provider: newOrderSupplierName,
        carrier: newOrderCarrier,
        destination: newOrderDestination,
        status: "Sin ruta",
        routesAsigned: [],
        products: [...newOrderLines],
        supplierId: newOrderSupplierId,
        supplierName: newOrderSupplierName,
        farmName: newOrderFarmName,
        supplierZone: newOrderSupplierZone
      };
      const updated = [newOrder, ...orders];
      setPurchaseOrders(updated);
      localStorage.setItem("aveliza_orders", JSON.stringify(updated));
      setShowOrderModal(false);
      setExpandedOrderId(newId);
    }
    setCurrentTab("compras");
  };

  // Authentication Handlers
  const handleLogin = () => {
    setLoginError("");
    if (!loginEmail.trim()) {
      setLoginError("Por favor, ingrese su correo electrónico.");
      return;
    }
    if (!loginPassword.trim()) {
      setLoginError("La contraseña no puede estar vacía.");
      return;
    }

    const foundUser = mockUsers.find(
      (u) => u.email.toLowerCase() === loginEmail.trim().toLowerCase()
    );

    if (!foundUser) {
      setLoginError("El correo electrónico ingresado no corresponde a ningún usuario registrado.");
      return;
    }

    // Accept any non-empty password
    setCurrentUser(foundUser);
    setIsAuthenticated(true);
    localStorage.setItem("aveliza_current_user", JSON.stringify(foundUser));
    
    // Redirect to default landing tab per role:
    if (foundUser.role === "Administrador") {
      setCurrentTab("dashboard");
    } else if (foundUser.role === "Usuario Comprador") {
      setCurrentTab("compras");
    } else if (foundUser.role === "Programador T1") {
      setCurrentTab("traslado");
    } else if (foundUser.role === "Chofer") {
      setCurrentTab("chofer-carga");
    }

    // Clear inputs and error
    setLoginEmail("");
    setLoginPassword("");
    setLoginError("");
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setIsAuthenticated(false);
    localStorage.removeItem("aveliza_current_user");
  };

  // Helper to check if a driver is used in routes or assignments
  const isDriverUsedInRoutesOrAssignments = (drv: Driver) => {
    const inRoutes = routes.some(r => r.driverId === drv.id || r.driverName === drv.fullName);
    const inAssignments = vehicleAssignments.some(a => a.driverId === drv.id && a.truckPlate && a.truckPlate !== "Sin unidad");
    return inRoutes || inAssignments;
  };

  // Create new driver assignment handler (Gestión de Flota)
  const handleCreateAssignment = () => {
    setAssignmentError("");
    if (!newAssignDriver) {
      setAssignmentError("Debe seleccionar un chofer.");
      return;
    }

    const selectedDriverObj = driversMaster.find(d => d.fullName === newAssignDriver);
    if (selectedDriverObj && (selectedDriverObj.status === "Inactivo" || selectedDriverObj.status === "Licencia vencida")) {
      setAssignmentError("No se puede crear una asignación para un chofer inactivo o con licencia vencida.");
      return;
    }

    const cleanTruck = extractTruckPlate(newAssignTruck);
    if (!cleanTruck || cleanTruck === "Sin unidad" || cleanTruck === "Unidad Libre") {
      setAssignmentError("Debe asignar una unidad de camión activa.");
      return;
    }

    // "Un chofer no puede tener dos asignaciones activas predeterminadas."
    let updatedAssList = [...vehicleAssignments];
    if (newAssignIsDefault) {
      updatedAssList = updatedAssList.map((a) => {
        if (a.driverId === selectedDriverObj?.id && a.status === "Activa") {
          return { ...a, isDefault: false };
        }
        return a;
      });
    }

    // "Una unidad no puede estar asignada como predeterminada a dos choferes activos."
    if (newAssignIsDefault) {
      const alreadyAssignedAsDefault = updatedAssList.find(a => 
        a.status === "Activa" && 
        a.isDefault && 
        extractTruckPlate(a.truckPlate) === cleanTruck
      );
      if (alreadyAssignedAsDefault) {
        const assignedDriverName = driversMaster.find(d => d.id === alreadyAssignedAsDefault.driverId)?.fullName || "Otro conductor";
        setAssignmentError(`La unidad ${cleanTruck} ya está asignada como predeterminada al chofer activo ${assignedDriverName}.`);
        return;
      }
    }

    let finalIsDefault = newAssignIsDefault;
    const hasActiveDefault = updatedAssList.some(a => 
      a.driverId === selectedDriverObj?.id && a.status === "Activa" && a.isDefault
    );
    if (!hasActiveDefault) {
      finalIsDefault = true;
    }

    const newId = `ASS-${Date.now()}`;
    const newAss: DriverVehicleAssignment = {
      id: newId,
      driverId: selectedDriverObj?.id || `DRV-${Date.now()}`,
      truckPlate: newAssignTruck,
      trailerPlate: newAssignTrailer,
      status: "Activa",
      isDefault: finalIsDefault,
      validFrom: newAssignValidFrom,
      validUntil: newAssignValidTo || "Indefinido"
    };
    setVehicleAssignments([newAss, ...updatedAssList]);
    setShowAssignmentModal(false);
  };

  // Save or update driver master handler (Gestión de Choferes)
  const handleSaveDriverMaster = () => {
    setDriverError("");
    if (!driverFormName.trim()) {
      setDriverError("El nombre completo es obligatorio.");
      return;
    }
    if (!driverFormDni.trim()) {
      setDriverError("El DNI / ID es obligatorio.");
      return;
    }
    if (!driverFormLicense.trim()) {
      setDriverError("El número de licencia de conducir es obligatorio.");
      return;
    }
    if (!driverFormLicenseCategory) {
      setDriverError("La categoría de licencia es obligatoria.");
      return;
    }
    if (!driverFormCarrier) {
      setDriverError("El transportista es obligatorio.");
      return;
    }
    const selectedCarrierObj = getCarrierById(driverFormCarrier);
    if (!selectedCarrierObj) {
      setDriverError("El transportista seleccionado no es válido.");
      return;
    }
    if (!driverFormStatusMaster) {
      setDriverError("El estado del conductor es obligatorio.");
      return;
    }
    if (!driverFormValidFrom) {
      setDriverError("La fecha de vigencia desde es obligatoria.");
      return;
    }

    // Unique validations
    const duplicateDni = driversMaster.find(d => d.dni.trim() === driverFormDni.trim() && d.id !== (editingDriverMaster?.id || ""));
    if (duplicateDni) {
      setDriverError(`El DNI ${driverFormDni} ya está registrado para el conductor ${duplicateDni.fullName}.`);
      return;
    }

    const duplicateLicense = driversMaster.find(d => d.licenseNumber.trim() === driverFormLicense.trim() && d.id !== (editingDriverMaster?.id || ""));
    if (duplicateLicense) {
      setDriverError(`El número de licencia ${driverFormLicense} ya está registrado para el conductor ${duplicateLicense.fullName}.`);
      return;
    }

    if (editingDriverMaster) {
      // Editing
      const isUsed = isDriverUsedInRoutesOrAssignments(editingDriverMaster);
      const updated = driversMaster.map((d) => {
        if (d.id === editingDriverMaster.id) {
          return {
            ...d,
            fullName: driverFormName.trim(),
            dni: isUsed ? d.dni : driverFormDni.trim(), // Don't permit changing DNI if used
            licenseNumber: driverFormLicense.trim(),
            licenseCategory: driverFormLicenseCategory,
            phone: driverFormPhone.trim(),
            email: driverFormEmail.trim(),
            carrierId: selectedCarrierObj.id_transportista,
            carrierName: selectedCarrierObj.nombre,
            carrier: selectedCarrierObj.nombre,
            status: driverFormStatusMaster,
            validFrom: driverFormValidFrom,
            validUntil: driverFormValidUntil || undefined,
            observations: driverFormObservations.trim()
          };
        }
        return d;
      });
      setDriversMaster(updated);
    } else {
      // Creating
      const newId = `DRV-${Date.now()}`;
      const newDriver: Driver = {
        id: newId,
        fullName: driverFormName.trim(),
        dni: driverFormDni.trim(),
        licenseNumber: driverFormLicense.trim(),
        licenseCategory: driverFormLicenseCategory,
        phone: driverFormPhone.trim(),
        email: driverFormEmail.trim(),
        carrierId: selectedCarrierObj.id_transportista,
        carrierName: selectedCarrierObj.nombre,
        carrier: selectedCarrierObj.nombre,
        status: driverFormStatusMaster,
        validFrom: driverFormValidFrom,
        validUntil: driverFormValidUntil || undefined,
        observations: driverFormObservations.trim()
      };
      setDriversMaster([newDriver, ...driversMaster]);
    }
    setShowDriverCrudModal(false);
    setEditingDriverMaster(null);
  };

  // Delete driver handler (Gestión de Choferes)
  const handleDeleteDriverMaster = (id: string) => {
    const drv = driversMaster.find(d => d.id === id);
    if (!drv) return;
    if (isDriverUsedInRoutesOrAssignments(drv)) {
      alert("No se puede eliminar este conductor porque tiene rutas o asignaciones de flota registradas.");
      return;
    }
    setDriversMaster(driversMaster.filter((d) => d.id !== id));
  };

  // Open driver modal for creating (Gestión de Choferes)
  const openCreateDriverModal = () => {
    setEditingDriverMaster(null);
    setDriverFormDni("");
    setDriverFormName("");
    setDriverFormLicense("");
    setDriverFormLicenseCategory("A-I");
    setDriverFormPhone("");
    setDriverFormEmail("");
    const activeCarriers = getActiveCarriers();
    const defaultCarrierId = activeCarriers.length > 0 ? activeCarriers[0].id_transportista : "";
    setDriverFormCarrier(defaultCarrierId);
    setDriverFormStatusMaster("Activo");
    setDriverFormValidFrom("2026-07-15");
    setDriverFormValidUntil("");
    setDriverFormObservations("");
    setDriverError("");
    setShowDriverCrudModal(true);
  };

  // Open driver modal for editing (Gestión de Choferes)
  const openEditDriverModal = (drv: Driver) => {
    setEditingDriverMaster(drv);
    setDriverFormDni(drv.dni);
    setDriverFormName(drv.fullName);
    setDriverFormLicense(drv.licenseNumber);
    setDriverFormLicenseCategory(drv.licenseCategory || "A-I");
    setDriverFormPhone(drv.phone || "");
    setDriverFormEmail(drv.email || "");
    
    let resolvedCarrierId = drv.carrierId;
    if (!resolvedCarrierId) {
      const match = getCarrierByName(drv.carrierName || drv.carrier);
      if (match) {
        resolvedCarrierId = match.id_transportista;
      }
    }
    setDriverFormCarrier(resolvedCarrierId || "");
    setDriverFormStatusMaster(drv.status);
    setDriverFormValidFrom(drv.validFrom);
    setDriverFormValidUntil(drv.validUntil || "");
    setDriverFormObservations(drv.observations || "");
    setDriverError("");
    setShowDriverCrudModal(true);
  };

  // Save or update unit handler
  const handleSaveUnidad = () => {
    if (editingUnidad) {
      // Editing
      const updatedUnidades = unidades.map((u) => {
        if (u.id === editingUnidad.id) {
          return {
            ...u,
            id: unidadFormPlaca,
            trailer: unidadFormTrailer,
          };
        }
        return u;
      });
      setUnidades(updatedUnidades);
    } else {
      // Creating
      const newUnidad: Unidad = {
        id: unidadFormPlaca || "C-" + Math.floor(100 + Math.random() * 899) + "-XX",
        trailer: unidadFormTrailer || "Sin carreta",
      };
      setUnidades([newUnidad, ...unidades]);
    }
    setShowUnidadCrudModal(false);
    setEditingUnidad(null);
  };

  // Delete unit handler
  const handleDeleteUnidad = (id: string) => {
    setUnidades(unidades.filter((u) => u.id !== id));
  };

  // Open unit modal for creating
  const openCreateUnidadModal = () => {
    setEditingUnidad(null);
    setUnidadFormPlaca("");
    setUnidadFormTrailer("Sin carreta");
    setShowUnidadCrudModal(true);
  };

  // Open unit modal for editing
  const openEditUnidadModal = (u: Unidad) => {
    setEditingUnidad(u);
    setUnidadFormPlaca(u.id);
    setUnidadFormTrailer(u.trailer);
    setShowUnidadCrudModal(true);
  };


  // Open load modal for specific order
  const openCargaRealModal = (ord: PurchaseOrder) => {
    setSelectedLoadOrder(ord);
    const initialLoads: { [key: string]: number } = {};
    const initialPrices: { [key: string]: number } = {};
    const initialObs: { [key: string]: string } = {};
    ord.products.forEach((p, idx) => {
      initialLoads[idx] = p.jabas; // defaults to programmed
      initialPrices[idx] = p.price;
      initialObs[idx] = "";
    });
    setRealLoads(initialLoads);
    setRealPrices(initialPrices);
    setRealObservations(initialObs);
    setShowCargaRealModal(true);
  };

  // Open load modal for specific route
  const openRouteLoadModal = (route: Route) => {
    setSelectedRouteForLoad(route);
    setModalLoadLines(route.loadLines ? JSON.parse(JSON.stringify(route.loadLines)) : []);
  };

  // Confirm real load update
  const handleConfirmRealLoad = () => {
    if (!selectedLoadOrder) return;
    const updatedProducts = selectedLoadOrder.products.map((p, idx) => {
      const realVal = realLoads[idx] !== undefined ? realLoads[idx] : p.jabas;
      return {
        ...p,
        jabas: realVal, // updates load dynamically
        price: realPrices[idx] || p.price
      };
    });

    const updatedOrders = orders.map((o) => {
      if (o.id === selectedLoadOrder.id) {
        return {
          ...o,
          products: updatedProducts,
          status: "Completa" as const
        };
      }
      return o;
    });

    setPurchaseOrders(updatedOrders);
    setShowCargaRealModal(false);
  };

  const handleMarkArrival = (routeId: string) => {
    const updated = routes.map((r) => {
      if (r.id === routeId) {
        return {
          ...r,
          status: "En Granja" as const,
          percentComplete: 100
        };
      }
      return r;
    });
    setRoutes(updated);
    localStorage.setItem("aveliza_routes", JSON.stringify(updated));
  };

  const handleMarkRouteCompleted = (routeId: string, orderId: string, customRoutes?: Route[]) => {
    const activeRoutes = customRoutes || routes;
    // Update Route status to Completada, progress to 100%, and lock it
    const updatedRoutes = activeRoutes.map((r) => {
      if (r.id === routeId) {
        return {
          ...r,
          status: "Completada" as const,
          percentComplete: 100,
          locked: true
        };
      }
      return r;
    });
    setRoutes(updatedRoutes);
    localStorage.setItem("aveliza_routes", JSON.stringify(updatedRoutes));

    // Update corresponding Order status based on all routes' real loads
    const order = orders.find((o) => o.id === orderId);
    if (order) {
      const orderRoutes = updatedRoutes.filter((r) => r.orderId === orderId);
      
      // Calculate if all products of the order are fully fulfilled across all routes
      let allProductsFulfilled = true;
      order.products.forEach((p) => {
        const totalRealJabas = orderRoutes.reduce((sum, r) => {
          const line = r.loadLines?.find((l) => l.productName === p.name);
          return sum + (line ? (line.realJabas ?? 0) : 0);
        }, 0);
        if (totalRealJabas < p.jabas) {
          allProductsFulfilled = false;
        }
      });

      let nextStatus: "Parcial" | "Sin ruta" | "Programado" | "Completa" | "Borrador" = order.status;
      if (allProductsFulfilled) {
        nextStatus = "Completa";
      } else if (orderRoutes.some((r) => r.status === "Completada" || r.status === "En Movimiento" || r.status === "En Carga" || r.status === "En Granja")) {
        nextStatus = "Parcial";
      }

      const updatedOrders = orders.map((o) => {
        if (o.id === orderId) {
          return {
            ...o,
            status: nextStatus
          };
        }
        return o;
      });
      setPurchaseOrders(updatedOrders);
      localStorage.setItem("aveliza_orders", JSON.stringify(updatedOrders));
    }
  };

  const openCreateRouteModal = (order?: PurchaseOrder) => {
    if (order) {
      setEditingRoute(null);
      setRouteFormOrderId(order.id);
      setRouteFormDriverName("");
      setRouteFormTruckPlate("");
      setRouteFormTrailerPlate("");
      setRouteFormOrigin("Planta Lurín");
      setRouteFormLoadPoint(order.provider || "");
      setRouteFormDestination(order.destination || "");
      setRouteFormDepartureDate("2026-07-24");
      setRouteFormDepartureTime("14:30");
      setRouteFormEta("16:45");
      setRouteFormPriceCategory(0);
      setRouteFormDistanceKm(100);
      setRouteFormObservations("");

      const loadLines: RouteLoadLine[] = (order.products || []).map((p) => {
        const alreadyAssigned = routes
          .filter((r) => r.orderId === order.id)
          .flatMap((r) => r.loadLines || [])
          .filter((l) => l.productName === p.name)
          .reduce((sum, l) => sum + (l.programmedJabas || 0), 0);
        
        const pending = Math.max(0, p.jabas - alreadyAssigned);
        const masterProd = getProductByName(p.name);
        const productId = p.productId || masterProd?.id_producto || "";

        return {
          productId: productId,
          productName: p.name,
          category: p.category || "General",
          requestedJabas: p.jabas,
          alreadyAssignedBeforeRoute: alreadyAssigned,
          pendingBeforeRoute: pending,
          programmedJabas: pending,
          realJabas: pending,
          unit: p.unit || "Jabas",
          density: p.density || 0.85,
          priceKg: p.price || 0,
          selectedWeight: p.selectedWeight ?? masterProd?.pesoMin ?? 1.00,
        };
      });
      setRouteFormLoadLines(loadLines);
    } else {
      setEditingRoute(null);
      setRouteFormOrderId("");
      setRouteFormDriverName("");
      setRouteFormTruckPlate("");
      setRouteFormTrailerPlate("");
      setRouteFormOrigin("Planta Lurín");
      setRouteFormLoadPoint("");
      setRouteFormDestination("");
      setRouteFormDepartureDate("2026-07-24");
      setRouteFormDepartureTime("14:30");
      setRouteFormEta("16:45");
      setRouteFormPriceCategory(0);
      setRouteFormDistanceKm(100);
      setRouteFormObservations("");
      setRouteFormLoadLines([]);
    }
    setShowRouteCrudModal(true);
    setShowValidationTriggered(false);
  };

  const openEditRouteModal = (route: Route) => {
    setEditingRoute(route);
    setRouteFormOrderId(route.orderId || "");
    setRouteFormDriverName(route.driverName || "");
    setRouteFormTruckPlate(route.truckPlate || "");
    setRouteFormTrailerPlate(route.trailerPlate || "");
    setRouteFormOrigin(route.origin || "Planta Lurín");
    setRouteFormLoadPoint(route.loadPoint || "");
    setRouteFormDestination(route.destination || "");
    setRouteFormDepartureDate(route.departureDate || "2026-07-24");
    setRouteFormDepartureTime(route.departureTime || "14:30");
    setRouteFormEta(route.eta || "16:45");
    setRouteFormPriceCategory(route.priceCategory !== undefined ? route.priceCategory : 0);
    setRouteFormDistanceKm(route.distanceKm || 100);
    setRouteFormObservations(route.observations || "");
    setRouteFormLoadLines(route.loadLines || []);
    setShowRouteCrudModal(true);
    setShowValidationTriggered(false);
  };

  const handleSaveRoute = () => {
    const errors = getRouteValidationErrors();
    if (errors.length > 0) {
      setShowValidationTriggered(true);
      return;
    }

    const totalProgrammed = routeFormLoadLines.reduce((sum, l) => sum + (l.programmedJabas || 0), 0);
    const cargoStr = `${routeFormLoadLines.length} productos / ${totalProgrammed} Jabas`;

    let targetRouteId = "";
    let updatedRoutes: Route[] = [];

    if (editingRoute) {
      targetRouteId = editingRoute.id;
      updatedRoutes = routes.map((r) => {
        if (r.id === editingRoute.id) {
          return {
            ...r,
            orderId: routeFormOrderId,
            driverName: routeFormDriverName || "Sin asignar",
            truckPlate: routeFormTruckPlate || "Sin placa",
            trailerPlate: routeFormTrailerPlate || "Sin acoplado",
            origin: routeFormOrigin,
            loadPoint: routeFormLoadPoint || routeFormOrigin,
            destination: routeFormDestination,
            departureDate: routeFormDepartureDate,
            departureTime: routeFormDepartureTime,
            eta: routeFormEta,
            priceCategory: routeFormPriceCategory,
            distanceKm: routeFormDistanceKm,
            observations: routeFormObservations,
            loadLines: routeFormLoadLines,
            cargo: cargoStr
          };
        }
        return r;
      });
    } else {
      const numericIds = routes
        .map((r) => parseInt(r.id.replace("RT-", ""), 10))
        .filter((id) => !isNaN(id));
      const maxId = numericIds.length > 0 ? Math.max(...numericIds) : 1104;
      targetRouteId = `RT-${maxId + 1}`;

      const newRoute: Route = {
        id: targetRouteId,
        orderId: routeFormOrderId,
        driverName: routeFormDriverName || "Sin asignar",
        truckPlate: routeFormTruckPlate || "Sin placa",
        trailerPlate: routeFormTrailerPlate || "Sin acoplado",
        origin: routeFormOrigin,
        loadPoint: routeFormLoadPoint || routeFormOrigin,
        destination: routeFormDestination,
        status: "Programada",
        eta: routeFormEta,
        departureDate: routeFormDepartureDate,
        departureTime: routeFormDepartureTime,
        distanceKm: routeFormDistanceKm,
        percentComplete: 0,
        priceCategory: routeFormPriceCategory,
        observations: routeFormObservations,
        loadLines: routeFormLoadLines,
        locked: false,
        cargo: cargoStr
      };
      updatedRoutes = [...routes, newRoute];
    }

    setRoutes(updatedRoutes);
    localStorage.setItem("aveliza_routes", JSON.stringify(updatedRoutes));

    // Actualizar routesAsigned del pedido asociado si corresponde
    const updatedOrders = orders.map((o) => {
      let assigned = [...(o.routesAsigned || [])];

      if (editingRoute && editingRoute.orderId === o.id && routeFormOrderId !== o.id) {
        assigned = assigned.filter((id) => id !== editingRoute.id);
      }

      if (o.id === routeFormOrderId) {
        if (!assigned.includes(targetRouteId)) {
          assigned.push(targetRouteId);
        }
      }

      return {
        ...o,
        routesAsigned: assigned
      };
    });

    setPurchaseOrders(updatedOrders);
    localStorage.setItem("aveliza_orders", JSON.stringify(updatedOrders));

    setShowRouteCrudModal(false);
    setEditingRoute(null);
  };

  const handleDeleteRoute = (routeId: string) => {
    const routeToDelete = routes.find((r) => r.id === routeId);
    if (!routeToDelete) return;

    setRouteToDeleteObj(routeToDelete);
    if (routeToDelete.status !== "Programada") {
      setDeleteRouteError("Esta ruta ya inició o fue cerrada. No puede eliminarse.");
    } else {
      setDeleteRouteError(null);
    }
    setShowDeleteRouteModal(true);
  };

  const confirmDeleteRoute = (routeId: string) => {
    const updatedRoutes = routes.filter((r) => r.id !== routeId);
    setRoutes(updatedRoutes);
    localStorage.setItem("aveliza_routes", JSON.stringify(updatedRoutes));

    // Si se elimina una ruta, quitar su id del routesAsigned del pedido asociado
    const updatedOrders = orders.map((o) => {
      if (o.routesAsigned && o.routesAsigned.includes(routeId)) {
        return {
          ...o,
          routesAsigned: o.routesAsigned.filter((id) => id !== routeId)
        };
      }
      return o;
    });

    setPurchaseOrders(updatedOrders);
    localStorage.setItem("aveliza_orders", JSON.stringify(updatedOrders));

    // Cerrar modals
    setShowDeleteRouteModal(false);
    setRouteToDeleteObj(null);
    setDeleteRouteError(null);
    setShowRouteCrudModal(false);
    setEditingRoute(null);

    // Mantener al usuario en la pestaña Rutas Programadas
    setCurrentTab("traslado");
    setTrasladoTab("programadas");
  };

  const handleStartRoute = (routeId: string) => {
    const updated = routes.map((r) => {
      if (r.id === routeId) {
        return {
          ...r,
          status: "En Movimiento" as const,
          percentComplete: 15
        };
      }
      return r;
    });
    setRoutes(updated);
    localStorage.setItem("aveliza_routes", JSON.stringify(updated));
  };

  const handleCancelRoute = (routeId: string) => {
    const routeToCancel = routes.find((r) => r.id === routeId);
    if (!routeToCancel) return;

    if (routeToCancel.status === "Completada") {
      alert("No se permite cancelar una ruta Completada.");
      return;
    }

    const updated = routes.map((r) => {
      if (r.id === routeId) {
        return {
          ...r,
          status: "Cancelada" as const,
          locked: true
        };
      }
      return r;
    });
    setRoutes(updated);
    localStorage.setItem("aveliza_routes", JSON.stringify(updated));
  };

  const selectedRoute = routes.find((r) => r.id === selectedRouteId) || routes[0];

  if (!isAuthenticated || !currentUser) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 h-screen w-screen bg-[#f9f9fc] font-sans overflow-hidden">
        {/* Left Column: Brand Block */}
        <div className="hidden md:flex flex-col justify-between p-12 bg-gradient-to-br from-[#76005a] to-[#3b002c] text-white relative overflow-hidden select-none">
          {/* Soft abstract brand gradients in the background to look polished */}
          <div className="absolute top-[-20%] left-[-20%] w-96 h-96 bg-white/5 rounded-full blur-3xl"></div>
          <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] bg-[#971d75]/20 rounded-full blur-3xl"></div>

          {/* Top Logo */}
          <div className="flex items-center gap-3 z-10">
            <div className="w-10 h-10 bg-white/10 backdrop-blur-md rounded-xl flex items-center justify-center border border-white/20 shadow-lg">
              <Layers className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-black tracking-wider text-white">AVELIZA ERP</span>
          </div>

          {/* Main visual messaging */}
          <div className="space-y-6 z-10 max-w-lg my-auto">
            <div className="space-y-3">
              <h1 className="text-4xl font-extrabold tracking-tight text-white leading-tight">
                AVELIZA
              </h1>
              <p className="text-lg font-medium text-white/90">
                Gestión Logística & Abastecimiento
              </p>
              <p className="text-sm text-white/70 leading-relaxed">
                Control de pedidos, rutas T1, flota y sincronización de carga.
              </p>
            </div>

            {/* Visual indicators */}
            <div className="grid grid-cols-2 gap-4 pt-6">
              <div className="p-4 bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl flex items-center gap-3 shadow-sm hover:bg-white/10 transition-all">
                <div className="p-2 bg-[#971d75] rounded-lg">
                  <ShoppingCart className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Compras MP</p>
                  <p className="text-[10px] text-white/60">Abastecimiento</p>
                </div>
              </div>

              <div className="p-4 bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl flex items-center gap-3 shadow-sm hover:bg-white/10 transition-all">
                <div className="p-2 bg-[#971d75] rounded-lg">
                  <Truck className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Traslado T1</p>
                  <p className="text-[10px] text-white/60">Distribución T1</p>
                </div>
              </div>

              <div className="p-4 bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl flex items-center gap-3 shadow-sm hover:bg-white/10 transition-all">
                <div className="p-2 bg-[#971d75] rounded-lg">
                  <Briefcase className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Gestión de Flota</p>
                  <p className="text-[10px] text-white/60">Flota y Choferes</p>
                </div>
              </div>

              <div className="p-4 bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl flex items-center gap-3 shadow-sm hover:bg-white/10 transition-all">
                <div className="p-2 bg-[#971d75] rounded-lg">
                  <TrendingUp className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Power BI</p>
                  <p className="text-[10px] text-white/60">Análisis y KPIs</p>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="text-xs text-white/40 z-10 flex justify-between items-center border-t border-white/10 pt-4">
            <span>© 2026 Aveliza S.A.</span>
            <span>v2.4.0</span>
          </div>
        </div>

        {/* Right Column: Login Form */}
        <div className="flex items-center justify-center bg-[#f9f9fc] p-6 sm:p-12 h-screen w-full overflow-y-auto">
          <div className="w-full max-w-md bg-white border border-[#e2e2e5] rounded-2xl shadow-sm p-8 sm:p-10 space-y-8 animate-scaleUp">
            {/* Mobile Brand Header */}
            <div className="md:hidden flex flex-col items-center text-center space-y-2 mb-2">
              <div className="w-12 h-12 bg-gradient-to-br from-[#76005a] to-[#3b002c] rounded-2xl flex items-center justify-center shadow-md">
                <Layers className="w-6 h-6 text-white" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-800">
                AVELIZA<span className="text-[#971d75]">ERP</span>
              </h2>
              <p className="text-xs text-slate-500">
                Gestión Logística & Abastecimiento
              </p>
            </div>

            {/* Form Title */}
            <div className="text-left space-y-1.5">
              <h2 className="text-2xl font-bold text-slate-800 tracking-tight">
                Iniciar sesión
              </h2>
              <p className="text-xs text-slate-500">
                Accede con tu rol operativo
              </p>
            </div>

            {/* Error notification if applicable */}
            {loginError && (
              <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2.5 animate-shake">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-600" />
                <span>{loginError}</span>
              </div>
            )}

            {/* Form Inputs */}
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
                  Correo Electrónico
                </label>
                <div className="relative">
                  <Users className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    placeholder="ejemplo@aveliza.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleLogin();
                    }}
                    className="w-full bg-slate-50 border border-[#e2e2e5] focus:border-[#971d75] focus:bg-white text-slate-800 rounded-xl py-3 pl-10 pr-4 text-xs focus:outline-none transition-all placeholder-slate-400"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    placeholder="••••••••"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleLogin();
                    }}
                    className="w-full bg-slate-50 border border-[#e2e2e5] focus:border-[#971d75] focus:bg-white text-slate-800 rounded-xl py-3 pl-10 pr-4 text-xs focus:outline-none transition-all placeholder-slate-400"
                  />
                </div>
              </div>

              <button
                onClick={handleLogin}
                className="w-full py-3.5 bg-[#971d75] hover:bg-[#801460] active:scale-[0.99] text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-md shadow-[#971d75]/15 cursor-pointer mt-2"
              >
                Ingresar
              </button>
            </div>

            {/* Quick demo users / visual help */}
            <div className="pt-5 border-t border-slate-100 space-y-3">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center">
                Perfiles de Prueba (Clic para rellenar)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {mockUsers.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => {
                      setLoginEmail(u.email);
                      setLoginPassword("demo123");
                      setLoginError("");
                    }}
                    className="p-2.5 bg-slate-50 hover:bg-[#fcf3f8]/50 border border-slate-200 hover:border-[#971d75]/30 rounded-xl text-left transition-all group cursor-pointer"
                  >
                    <p className="text-[11px] font-bold text-slate-700 group-hover:text-[#971d75] truncate">
                      {u.role}
                    </p>
                    <p className="text-[9px] text-slate-400 truncate mt-0.5">{u.email}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-slate-950 text-slate-200 overflow-hidden font-sans">
      {/* Top Navigation Bar */}
      <nav className="h-16 border-b border-slate-800 bg-slate-900 flex items-center justify-between px-8 flex-shrink-0 z-40 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shadow-sm">
            <Layers className="w-5 h-5 text-white" />
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-200">
            AVELIZA<span className="text-blue-600">CORE</span>
          </span>
          <span className="hidden sm:inline px-2 py-0.5 text-[10px] bg-slate-850 text-slate-400 rounded-full font-semibold border border-slate-800">
            Logística & Abastecimiento
          </span>
        </div>

        <div className="flex items-center gap-6">
          <div className="relative w-72 hidden md:block">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={
                currentUser?.role === "Administrador"
                  ? "Buscar pedido, chofer, ruta o unidad…"
                  : currentUser?.role === "Usuario Comprador"
                  ? "Buscar pedido o proveedor…"
                  : currentUser?.role === "Programador T1"
                  ? "Buscar ruta, chofer o unidad…"
                  : currentUser?.role === "Chofer"
                  ? "Buscar en mi carga…"
                  : "Buscar..."
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-850 border border-slate-800 rounded-full py-1.5 pl-9 pr-4 text-xs text-slate-200 focus:outline-none focus:border-blue-600/50 focus:ring-1 focus:ring-blue-600/20 transition-all placeholder:text-slate-500"
            />
          </div>

          <div className="flex items-center gap-4">
            <button className="relative p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-850 rounded-full transition-all">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-blue-500 rounded-full"></span>
            </button>

            <div className="h-8 w-[1px] bg-slate-800"></div>

            <div className="relative">
              <button
                onClick={() => setShowUserDropdown(!showUserDropdown)}
                className="flex items-center gap-3 p-1 px-2 hover:bg-slate-850 rounded-xl transition-all cursor-pointer text-left border border-transparent hover:border-slate-800"
              >
                <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-800 shadow-inner flex-shrink-0 bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-300">
                  {currentUser.avatar ? (
                    <img
                      src={currentUser.avatar}
                      alt={currentUser.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    currentUser.name.substring(0, 2).toUpperCase()
                  )}
                </div>
                <div className="hidden lg:flex flex-col items-start gap-0.5 leading-none pr-1">
                  <p className="text-xs font-bold text-slate-200">{currentUser.name}</p>
                  {currentUser.role === "Administrador" && (
                    <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-pink-950/80 text-pink-300 border border-pink-700/50">
                      Administrador
                    </span>
                  )}
                  {currentUser.role === "Usuario Comprador" && (
                    <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-emerald-950 text-emerald-400 border border-emerald-800/60">
                      Comprador
                    </span>
                  )}
                  {currentUser.role === "Programador T1" && (
                    <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-fuchsia-950/45 text-fuchsia-300 border border-fuchsia-800/30">
                      Programador T1
                    </span>
                  )}
                  {currentUser.role === "Chofer" && (
                    <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-orange-950/40 text-orange-300 border border-orange-900/30">
                      Chofer
                    </span>
                  )}
                </div>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${showUserDropdown ? "rotate-180" : ""}`} />
              </button>

              {showUserDropdown && (
                <>
                  {/* Backdrop to close dropdown */}
                  <div
                    className="fixed inset-0 z-50 cursor-default"
                    onClick={() => setShowUserDropdown(false)}
                  ></div>

                  {/* Dropdown Container */}
                  <div className="absolute right-0 mt-2 w-64 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl p-4 flex flex-col gap-3.5 z-55 animate-fadeIn">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-800 bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-300 flex-shrink-0">
                        {currentUser.avatar ? (
                          <img
                            src={currentUser.avatar}
                            alt={currentUser.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          currentUser.name.substring(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="overflow-hidden">
                        <h4 className="text-xs font-bold text-slate-200 truncate">{currentUser.name}</h4>
                        <p className="text-[10px] text-slate-500 truncate">{currentUser.email || "usuario@aveliza.com"}</p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <div className="flex justify-between items-center text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                        <span>Rol de Acceso</span>
                        {currentUser.role === "Administrador" && (
                          <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-pink-950/80 text-pink-300 border border-pink-700/50">
                            Administrador
                          </span>
                        )}
                        {currentUser.role === "Usuario Comprador" && (
                          <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-emerald-950 text-emerald-400 border border-emerald-800/60">
                            Comprador
                          </span>
                        )}
                        {currentUser.role === "Programador T1" && (
                          <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-fuchsia-950/45 text-fuchsia-300 border border-fuchsia-800/30">
                            Programador T1
                          </span>
                        )}
                        {currentUser.role === "Chofer" && (
                          <span className="px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase bg-orange-950/40 text-orange-300 border border-orange-900/30">
                            Chofer
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-slate-800/60"></div>

                    <button
                      onClick={() => {
                        setShowUserDropdown(false);
                        handleLogout();
                      }}
                      className="w-full px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 border border-red-500/20 hover:border-red-500/30 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Cerrar sesión
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Main Workspace Split Layout */}
      <div className="flex flex-1 min-h-0">
        {/* Sidebar Nav */}
        <aside className="w-64 border-r border-slate-800 bg-slate-900 flex flex-col justify-between py-6 flex-shrink-0 z-30 shadow-sm">
          <div className="space-y-6">
            {currentUser && (currentUser.role === "Administrador" || currentUser.role === "Usuario Comprador") && (
              <div className="px-6">
                <button
                  onClick={() => {
                    setEditingOrder(null);
                    setNewOrderLines([
                      normalizeProductLine({ name: "Pollo Hembra", category: "Vivo", requested: 40, jabas: 40, density: 0.85, unit: "Jabas", price: 1.2 }, productCatalog),
                      normalizeProductLine({ name: "Pollo Macho", category: "Vivo", requested: 60, jabas: 60, density: 0.85, unit: "Jabas", price: 1.25 }, productCatalog)
                    ]);
                    setShowOrderModal(true);
                  }}
                  className="w-full bg-blue-600 hover:bg-blue-600/90 text-white py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 text-xs font-bold transition-all shadow-md active:scale-[0.98]"
                >
                  <Plus className="w-4 h-4" />
                  Nueva Solicitud
                </button>
              </div>
            )}

            <div className="space-y-1">
              {navItems
                .filter((item) => canAccessTab(item.id))
                .map((item) => {
                  const Icon = item.icon;
                  const active = currentTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setCurrentTab(item.id)}
                      className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-semibold transition-all relative ${
                        active
                          ? "text-blue-600 bg-blue-600/5 border-l-4 border-blue-600 font-bold"
                          : "text-slate-400 hover:text-blue-600 hover:bg-slate-850"
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${active ? "text-blue-600" : "text-slate-500"}`} />
                      {item.label}
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="px-6 space-y-4">
            <div className="bg-slate-850 border border-slate-800 p-4 rounded-xl text-center shadow-inner">
              <HelpCircle className="w-5 h-5 text-slate-500 mx-auto mb-2" />
              <p className="text-[11px] font-bold text-slate-200">Sistemas Online</p>
              <p className="text-[9px] text-slate-500 mt-1">Monitoreo activo de GPS & Cargas en vivo.</p>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-slate-500 font-medium justify-center">
              <span>V2.4.1-STABLE</span>
              <span>•</span>
              <span>AVELIZA S.A.</span>
            </div>
          </div>
        </aside>

        {/* Main Stage Panel Container */}
        <main className="flex-1 p-8 overflow-y-auto flex flex-col gap-8 min-w-0">
          {/* ================================== TAB 1: DASHBOARD ================================== */}
          {currentTab === "dashboard" && (
            <div className="flex flex-col gap-8 animate-fadeIn">
              {/* Header */}
              <div className="flex justify-between items-end">
                <div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-200">Panel de Control</h1>
                  <p className="text-slate-400 text-sm mt-1">
                    Estado operativo de compras, rutas e inventario en tiempo real.
                  </p>
                </div>
                <div className="flex gap-3">
                  <button className="px-4 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-slate-200 hover:bg-slate-850 transition-all flex items-center gap-2">
                    <Download className="w-4 h-4" />
                    Exportar
                  </button>
                  <button className="px-4 py-2 bg-blue-600 hover:bg-blue-600/90 transition-colors text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-md">
                    <RefreshCw className="w-4 h-4" />
                    Refrescar
                  </button>
                </div>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl relative overflow-hidden group hover:border-slate-700 transition-all shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Compras Pendientes</p>
                  <div className="flex items-baseline justify-between mt-2">
                    <p className="text-3xl font-bold text-slate-200">42</p>
                    <span className="text-[9px] font-bold text-blue-600 px-1.5 py-0.5 bg-blue-600/5 border border-blue-600/10 rounded">
                      15 por aprobar
                    </span>
                  </div>
                  <div className="mt-4 h-1 bg-slate-850 rounded-full overflow-hidden">
                    <div className="h-full w-[80%] bg-blue-600"></div>
                  </div>
                  <p className="text-[10px] text-blue-600 mt-2 font-medium flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" />
                    +12% vs sem. pasada
                  </p>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl relative overflow-hidden group hover:border-slate-700 transition-all shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Rutas Activas</p>
                  <div className="flex items-baseline justify-between mt-2">
                    <p className="text-3xl font-bold text-slate-200">128</p>
                    <span className="text-[9px] font-bold text-emerald-500 px-1.5 py-0.5 bg-emerald-500/5 border border-emerald-500/10 rounded">
                      En tiempo
                    </span>
                  </div>
                  <div className="mt-4 h-1 bg-slate-850 rounded-full overflow-hidden">
                    <div className="h-full w-[92%] bg-emerald-500"></div>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2 font-medium">Eficiencia combustible: 92%</p>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl relative overflow-hidden group hover:border-slate-700 transition-all shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Pedidos Listos</p>
                  <div className="flex items-baseline justify-between mt-2">
                    <p className="text-3xl font-bold text-slate-200">15</p>
                    <span className="text-[9px] font-bold text-amber-500 px-1.5 py-0.5 bg-amber-500/5 border border-amber-500/10 rounded">
                      Por asignar
                    </span>
                  </div>
                  <div className="mt-4 h-1 bg-slate-850 rounded-full overflow-hidden">
                    <div className="h-full w-[35%] bg-amber-500"></div>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2 font-medium">En espera de unidad T1</p>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl relative overflow-hidden group hover:border-slate-700 transition-all shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-red-500">Alertas Críticas</p>
                  <div className="flex items-baseline justify-between mt-2">
                    <p className="text-3xl font-bold text-red-500">08</p>
                    <AlertTriangle className="w-4 h-4 text-red-500" />
                  </div>
                  <div className="mt-4 h-1 bg-slate-850 rounded-full overflow-hidden">
                    <div className="h-full w-[8%] bg-red-500"></div>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2 font-medium">Atención inmediata requerida</p>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl relative overflow-hidden group hover:border-slate-700 transition-all shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Inventario Bajo</p>
                  <div className="flex items-baseline justify-between mt-2">
                    <p className="text-3xl font-bold text-slate-200">04</p>
                    <span className="text-[9px] font-bold text-red-500 px-1.5 py-0.5 bg-red-500/5 border border-red-500/10 rounded">
                      Stock crítico
                    </span>
                  </div>
                  <div className="mt-4 h-1 bg-slate-850 rounded-full overflow-hidden">
                    <div className="h-full w-[5%] bg-red-500"></div>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2 font-medium">Materiales por agotar ( &lt; 5% )</p>
                </div>
              </div>

              {/* Central Section */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Despachos Table */}
                <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col shadow-sm">
                  <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex justify-between items-center">
                    <h3 className="font-bold text-sm text-slate-200">Despachos y Rutas Próximas</h3>
                    <button
                      onClick={() => setCurrentTab("programacion")}
                      className="text-xs text-blue-600 hover:text-blue-500 font-semibold"
                    >
                      Ver historial completo &rarr;
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-950/40 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                          <th className="px-6 py-3">ID</th>
                          <th className="px-6 py-3">Tipo</th>
                          <th className="px-6 py-3">Destino</th>
                          <th className="px-6 py-3">Estado</th>
                          <th className="px-6 py-3">ETA</th>
                          <th className="px-6 py-3 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/50 text-xs">
                        <tr className="hover:bg-slate-800/30 transition-colors">
                          <td className="px-6 py-4 font-bold text-blue-400">#RT-4421</td>
                          <td className="px-6 py-4 text-slate-300">Ruta T1</td>
                          <td className="px-6 py-4 text-slate-400">Centro Distribución Norte</td>
                          <td className="px-6 py-4">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                              En Tránsito
                            </span>
                          </td>
                          <td className="px-6 py-4 font-medium text-slate-300">12:30 PM</td>
                          <td className="px-6 py-4 text-right">
                            <button
                              onClick={() => {
                                setSelectedRouteId("RT-1102");
                                setCurrentTab("programacion");
                              }}
                              className="text-blue-400 hover:underline font-bold text-[10px] uppercase"
                            >
                              Ver detalle
                            </button>
                          </td>
                        </tr>
                        <tr className="hover:bg-slate-800/30 transition-colors">
                          <td className="px-6 py-4 font-bold text-blue-400">#PD-9902</td>
                          <td className="px-6 py-4 text-slate-300">Pedido</td>
                          <td className="px-6 py-4 text-slate-400">Planta Alimentos B</td>
                          <td className="px-6 py-4">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                              Cargando
                            </span>
                          </td>
                          <td className="px-6 py-4 font-medium text-slate-300">15:15 PM</td>
                          <td className="px-6 py-4 text-right">
                            <button
                              onClick={() => setCurrentTab("compras")}
                              className="text-blue-400 hover:underline font-bold text-[10px] uppercase"
                            >
                              Ver detalle
                            </button>
                          </td>
                        </tr>
                        <tr className="hover:bg-slate-800/30 transition-colors">
                          <td className="px-6 py-4 font-bold text-blue-400">#RT-4425</td>
                          <td className="px-6 py-4 text-slate-300">Ruta T1</td>
                          <td className="px-6 py-4 text-slate-400">Almacén de Granos</td>
                          <td className="px-6 py-4">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/10 text-red-400 border border-red-500/20">
                              Retrasado
                            </span>
                          </td>
                          <td className="px-6 py-4 font-bold text-red-400">11:00 AM</td>
                          <td className="px-6 py-4 text-right">
                            <button
                              onClick={() => {
                                setSelectedRouteId("RT-1104");
                                setCurrentTab("programacion");
                              }}
                              className="text-blue-400 hover:underline font-bold text-[10px] uppercase"
                            >
                              Ver detalle
                            </button>
                          </td>
                        </tr>
                        <tr className="hover:bg-slate-800/30 transition-colors">
                          <td className="px-6 py-4 font-bold text-blue-400">#PD-9910</td>
                          <td className="px-6 py-4 text-slate-300">Pedido</td>
                          <td className="px-6 py-4 text-slate-400">Puerto Veracruz</td>
                          <td className="px-6 py-4">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
                              Validando
                            </span>
                          </td>
                          <td className="px-6 py-4 font-medium text-slate-300">--:--</td>
                          <td className="px-6 py-4 text-right">
                            <button
                              onClick={() => setCurrentTab("compras")}
                              className="text-blue-400 hover:underline font-bold text-[10px] uppercase"
                            >
                              Ver detalle
                            </button>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Quick Actions / Critical Alerts Right Panel */}
                <div className="flex flex-col gap-6">
                  <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl flex flex-col shadow-sm">
                    <h4 className="font-bold text-sm text-slate-200 mb-4">Accesos Rápidos</h4>
                     <div className="flex flex-col gap-2">
                      {/* Nuevo pedido: ONLY Admin and Comprador */}
                      {(isAdmin || isComprador) ? (
                        <button
                          onClick={() => {
                            setEditingOrder(null);
                            setNewOrderLines([
                              normalizeProductLine({ name: "Pollo Hembra", category: "Vivo", requested: 40, jabas: 40, density: 0.85, unit: "Jabas", price: 1.2 }, productCatalog),
                              normalizeProductLine({ name: "Pollo Macho", category: "Vivo", requested: 60, jabas: 60, density: 0.85, unit: "Jabas", price: 1.25 }, productCatalog)
                            ]);
                            setShowOrderModal(true);
                          }}
                          className="w-full py-2.5 bg-blue-600 hover:bg-blue-600/90 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          Nuevo pedido
                        </button>
                      ) : (
                        <div className="w-full py-2.5 border border-slate-800/50 bg-slate-950/20 text-slate-500 font-semibold rounded-xl text-xs flex items-center justify-center gap-2 select-none" title="Acción restringida para tu rol">
                          <Plus className="w-4 h-4 text-slate-600" />
                          Nuevo pedido (Restringido)
                        </div>
                      )}

                      {/* Crear ruta: ONLY Admin and Programador */}
                      {(isAdmin || isProgramador) ? (
                        <button
                          onClick={() => setCurrentTab("traslado")}
                          className="w-full py-2.5 border border-slate-800 text-slate-300 font-bold rounded-xl text-xs hover:bg-slate-850 hover:text-slate-200 transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Truck className="w-4 h-4" />
                          Crear ruta
                        </button>
                      ) : (
                        <div className="w-full py-2.5 border border-slate-800/50 bg-slate-950/20 text-slate-500 font-semibold rounded-xl text-xs flex items-center justify-center gap-2 select-none" title="Acción restringida para tu rol">
                          <Truck className="w-4 h-4 text-slate-600" />
                          Crear ruta (Restringido)
                        </div>
                      )}

                      {/* Ver asignaciones de chofer: ONLY Admin and Programador */}
                      {(isAdmin || isProgramador) ? (
                        <button
                          onClick={() => setCurrentTab("administracion")}
                          className="w-full py-2.5 border border-slate-800 text-slate-300 font-bold rounded-xl text-xs hover:bg-slate-850 hover:text-slate-200 transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Users className="w-4 h-4" />
                          Ver asignaciones de chofer
                        </button>
                      ) : (
                        <div className="w-full py-2.5 border border-slate-800/50 bg-slate-950/20 text-slate-500 font-semibold rounded-xl text-xs flex items-center justify-center gap-2 select-none" title="Acción restringida para tu rol">
                          <Users className="w-4 h-4 text-slate-600" />
                          Ver asignaciones (Restringido)
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl flex flex-col shadow-sm">
                    <div className="flex justify-between items-center mb-4">
                      <h4 className="font-bold text-sm text-slate-200">Acciones Críticas</h4>
                      <span className="bg-red-500 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full">3</span>
                    </div>
                    <div className="space-y-3">
                      <div className="p-3 bg-red-500/10 border-l-4 border-red-500 rounded-lg flex gap-3">
                        <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                        <div>
                           <p className="text-xs font-bold text-slate-200">Aprobación Pendiente</p>
                           <p className="text-[10px] text-slate-500 mt-0.5">Factura #F-8822 requiere firma del gerente.</p>
                        </div>
                      </div>
                      <div className="p-3 bg-amber-500/10 border-l-4 border-amber-500 rounded-lg flex gap-3">
                        <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-slate-200">Stock Bajo: Maíz Tipo A</p>
                          <p className="text-[10px] text-slate-500 mt-0.5">Quedan 2 toneladas. Reordenar pronto.</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Operating Performance Flow Chart */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col shadow-sm">
                <div className="flex justify-between items-center mb-6">
                  <div>
                    <h3 className="font-bold text-sm text-slate-200">Rendimiento Operativo</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">Rutas completadas vs entregas MP de esta semana.</p>
                  </div>
                  <div className="flex gap-4">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-blue-600"></div>
                      <span className="text-[10px] font-bold text-slate-500">Rutas T1</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-500"></div>
                      <span className="text-[10px] font-bold text-slate-500">Entregas MP</span>
                    </div>
                  </div>
                </div>

                {/* Chart bar layout matching requested theme mockup */}
                <div className="h-44 flex items-end justify-between gap-4 px-4 border-b border-slate-800">
                  {[
                    { day: "Lun", t1: 60, mp: 40 },
                    { day: "Mar", t1: 85, mp: 70 },
                    { day: "Mie", t1: 45, mp: 90 },
                    { day: "Jue", t1: 70, mp: 60 },
                    { day: "Vie", t1: 95, mp: 85 },
                    { day: "Sab", t1: 80, mp: 45 },
                    { day: "Dom", t1: 50, mp: 30 }
                  ].map((d, index) => (
                    <div key={index} className="flex-1 flex flex-col items-center gap-1 group h-full justify-end relative">
                      <div className="w-full flex gap-1 items-end h-[100%] justify-center">
                        {/* T1 Bar */}
                        <div
                          style={{ height: `${d.t1}%` }}
                          className="w-3 bg-blue-600/40 group-hover:bg-blue-600 transition-all rounded-t-sm"
                        ></div>
                        {/* MP Bar */}
                        <div
                          style={{ height: `${d.mp}%` }}
                          className="w-3 bg-emerald-500/40 group-hover:bg-emerald-500 transition-all rounded-t-sm"
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between mt-3 text-[10px] font-bold text-slate-500 px-4 uppercase tracking-wider">
                  <span>Lun</span>
                  <span>Mar</span>
                  <span>Mie</span>
                  <span>Jue</span>
                  <span>Vie</span>
                  <span>Sab</span>
                  <span>Dom</span>
                </div>
              </div>
            </div>
          )}

          {/* ================================== TAB 2: COMPRAS ================================== */}
          {currentTab === "compras" && (
            <div className="flex flex-col gap-8 animate-fadeIn">
                {/* Header */}
                <div className="flex justify-between items-end">
                  <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-200">Materia Prima</h1>
                    <p className="text-slate-400 text-sm mt-1">
                      Gestión de pedidos de abastecimiento y preparación para rutas.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setEditingOrder(null);
                      setNewOrderLines([
                        normalizeProductLine({ name: "Pollo Hembra", category: "Vivo", requested: 40, jabas: 40, density: 0.85, unit: "Jabas", price: 1.2 }, productCatalog),
                        normalizeProductLine({ name: "Pollo Macho", category: "Vivo", requested: 60, jabas: 60, density: 0.85, unit: "Jabas", price: 1.25 }, productCatalog)
                      ]);
                      setShowOrderModal(true);
                    }}
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-600/90 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-md cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>NUEVO PEDIDO</span>
                  </button>
                </div>

                {/* KPIs Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between shadow-sm">
                    <div>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Pedidos del Día</p>
                      <p className="text-2xl font-bold text-slate-200 mt-1">{totalOrdersCount}</p>
                    </div>
                    <Calendar className="w-5 h-5 text-blue-600" />
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between shadow-sm">
                    <div>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Productos Solicitados</p>
                      <p className="text-2xl font-bold text-slate-200 mt-1">{totalProductsCount}</p>
                    </div>
                    <Layers className="w-5 h-5 text-blue-600" />
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between shadow-sm">
                    <div>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Monto Estimado</p>
                      <p className="text-lg font-bold text-emerald-600 mt-1">${totalEstimatedAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                    </div>
                    <TrendingUp className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between border-l-4 border-l-red-500 shadow-sm">
                    <div>
                      <p className="text-[10px] font-bold text-red-500 uppercase tracking-widest">Pedidos Incompletos</p>
                      <p className="text-2xl font-bold text-red-500 mt-1">{incompleteOrdersCount}</p>
                    </div>
                    <AlertOctagon className="w-5 h-5 text-red-500" />
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between border-l-4 border-l-emerald-500 shadow-sm">
                    <div>
                      <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">Listos para Ruta</p>
                      <p className="text-2xl font-bold text-emerald-600 mt-1">{readyForRouteCount}</p>
                    </div>
                    <Truck className="w-5 h-5 text-emerald-500" />
                  </div>
                </div>

              {/* Search & Filters */}
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-wrap gap-4 items-center justify-between shadow-sm">
                <div className="flex-1 min-w-[240px] relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Buscar por proveedor o destino..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex gap-3">
                  <select className="bg-slate-950 border border-slate-800 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500">
                    <option>Estado: Todos</option>
                    <option>Parcial</option>
                    <option>Sin ruta</option>
                    <option>Programado</option>
                    <option>Completa</option>
                  </select>
                  <button className="px-4 py-2 border border-slate-800 text-xs font-semibold rounded-xl text-slate-400 hover:text-white transition-all">
                    Resetear Filtros
                  </button>
                </div>
              </div>

              {/* Data Table */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                      <th className="px-6 py-4">Pedido</th>
                      <th className="px-6 py-4">Despacho</th>
                      <th className="px-6 py-4">Proveedor</th>
                      <th className="px-6 py-4">Destino</th>
                      <th className="px-6 py-4 text-center">Productos</th>
                      <th className="px-6 py-4 text-center">Estado</th>
                      <th className="px-6 py-4 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-xs">
                    {orders
                      .filter(
                        (o) =>
                          o.provider.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          o.destination.toLowerCase().includes(searchQuery.toLowerCase())
                      )
                      .map((ord) => {
                        const isExpanded = expandedOrderId === ord.id;
                        const computedStatus = getComputedOrderStatus(ord);
                        return (
                          <Fragment key={ord.id}>
                            <tr
                              onClick={() => setExpandedOrderId(isExpanded ? null : ord.id)}
                              className={`cursor-pointer transition-colors ${
                                isExpanded ? "bg-blue-600/5" : "hover:bg-slate-850"
                              }`}
                            >
                              <td className="px-6 py-4 font-bold text-blue-600 flex items-center gap-2">
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4 text-blue-600" />
                                ) : (
                                  <ChevronRight className="w-4 h-4 text-slate-400" />
                                )}
                                {ord.id}
                              </td>
                              <td className="px-6 py-4 text-slate-600">{ord.date}</td>
                              <td className="px-6 py-4 text-slate-700 font-medium">{ord.provider}</td>
                              <td className="px-6 py-4 text-slate-500">{ord.destination}</td>
                              <td className="px-6 py-4 text-center text-slate-700 font-semibold">
                                {ord.products.length}
                              </td>
                              <td className="px-6 py-4 text-center">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                    computedStatus === "Completado"
                                      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/20"
                                      : computedStatus === "Programado"
                                      ? "bg-blue-500/15 text-blue-400 border-blue-500/20"
                                      : computedStatus === "Parcial"
                                      ? "bg-amber-500/15 text-amber-400 border-amber-500/20"
                                      : computedStatus === "Con diferencia"
                                      ? "bg-rose-500/15 text-rose-400 border-rose-500/20"
                                      : "bg-slate-500/15 text-slate-400 border-slate-500/20"
                                  }`}
                                >
                                  {computedStatus}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <div className="flex justify-end items-center gap-2">
                                  {/* Edit button */}
                                  {(isAdmin || isComprador) && (
                                    <button
                                      disabled={computedStatus !== "Sin ruta" && ord.status !== "Borrador"}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingOrder(ord);
                                        setNewOrderDate(ord.date);
                                        setNewOrderProvider(ord.provider);
                                        setNewOrderCarrier(ord.carrier);
                                        setNewOrderDestination(ord.destination);
                                        setNewOrderLines([...ord.products]);
                                        setShowOrderModal(true);
                                      }}
                                      className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all flex items-center gap-1 cursor-pointer ${
                                        (computedStatus === "Sin ruta" || ord.status === "Borrador")
                                          ? "bg-slate-800 hover:bg-slate-700 text-blue-500 hover:text-blue-400 border border-slate-700"
                                          : "bg-slate-900 text-slate-600 border border-slate-800 cursor-not-allowed opacity-50"
                                      }`}
                                      title={
                                        (computedStatus === "Sin ruta" || ord.status === "Borrador")
                                          ? "Editar Pedido"
                                          : `No editable en estado ${computedStatus}`
                                      }
                                    >
                                      <Edit2 className="w-3 h-3" />
                                      {computedStatus !== "Sin ruta" && ord.status !== "Borrador" ? "Bloqueado" : "Editar"}
                                    </button>
                                  )}

                                  {/* Sync load button (Registrar Carga) */}
                                  {(isAdmin || isProgramador) ? (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openCargaRealModal(ord);
                                      }}
                                      className="bg-blue-600 hover:bg-blue-600/90 text-white font-bold text-[10px] px-3 py-1.5 rounded-lg uppercase transition-all shadow-sm cursor-pointer"
                                    >
                                      Sincronizar Carga
                                    </button>
                                  ) : (
                                    isComprador && (
                                      <span className="text-[9px] text-slate-500 italic bg-slate-950 px-2 py-1 rounded border border-slate-850">
                                        No disponible para Compras
                                      </span>
                                    )
                                  )}
                                </div>
                              </td>
                            </tr>

                            {/* Expandable Product detail matching screen mockup */}
                            {isExpanded && (
                              <tr className="bg-slate-950">
                                <td colSpan={7} className="px-8 py-6 border-b border-slate-800">
                                  <div className="bg-slate-900 rounded-xl p-6 border border-slate-800 shadow-inner">
                                    <h4 className="font-bold text-xs uppercase text-blue-600 tracking-wider mb-4">
                                      Detalle de Productos
                                    </h4>
                                    <table className="w-full text-left text-xs border-collapse">
                                      <thead>
                                        <tr className="border-b border-slate-800 text-[10px] font-bold text-slate-500 uppercase">
                                          <th className="py-2">Producto / Ave</th>
                                          <th className="py-2">Tipo</th>
                                          <th className="py-2 text-right">Cantidad (Jabas)</th>
                                          <th className="py-2">Unidad</th>
                                          <th className="py-2 text-center">Densidad</th>
                                          <th className="py-2 text-right">Precio unitario</th>
                                          <th className="py-2 text-right">Subtotal</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-800 text-slate-600">
                                        {ord.products.map((p, idx) => (
                                          <tr key={idx}>
                                            <td className="py-3 font-semibold text-slate-200">{p.name}</td>
                                            <td className="py-3 text-slate-500">{p.category}</td>
                                            <td className="py-3 text-right font-bold text-slate-700">{p.jabas}</td>
                                            <td className="py-3 text-slate-500">{p.unit}</td>
                                            <td className="py-3 text-center text-slate-500">
                                              {p.density} aves/jaba
                                            </td>
                                            <td className="py-3 text-right text-slate-500">${p.price.toFixed(2)}</td>
                                            <td className="py-3 text-right font-bold text-slate-200">
                                              ${(p.jabas * p.density * p.price).toFixed(2)}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
               {/* ================================== TAB 3: PROGRAMACION ================================== */}
          {currentTab === "programacion" && (
            <div className="flex flex-col gap-8 animate-fadeIn">
              {/* Header */}
              <div className="flex justify-between items-end">
                <div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-200">Programación T1</h1>
                  <p className="text-slate-400 text-sm mt-1">
                    Seguimiento operativo de rutas, cargas, transportistas y despachos.
                  </p>
                </div>
              </div>

              {/* Split Workspace */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Routes list (8cols) */}
                <div className="lg:col-span-8 space-y-6">
                  {/* KPI Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center shadow-sm">
                      <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">Rutas Activas</p>
                      <p className="text-xl font-bold text-slate-200 mt-1">42</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center shadow-sm">
                      <p className="text-[9px] font-bold text-blue-600 uppercase tracking-wider">En movimiento</p>
                      <p className="text-xl font-bold text-blue-600 mt-1">18</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center shadow-sm">
                      <p className="text-[9px] font-bold text-purple-600 uppercase tracking-wider">En granja</p>
                      <p className="text-xl font-bold text-purple-600 mt-1">07</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center shadow-sm">
                      <p className="text-[9px] font-bold text-amber-600 uppercase tracking-wider">Pendientes</p>
                      <p className="text-xl font-bold text-amber-600 mt-1">12</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center border-l-4 border-l-red-500 shadow-sm">
                      <p className="text-[9px] font-bold text-red-500 uppercase tracking-wider">Con Alerta</p>
                      <p className="text-xl font-bold text-red-500 mt-1">03</p>
                    </div>
                  </div>

                  {/* Routes Table */}
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                          <th className="px-4 py-3">Ruta</th>
                          <th className="px-4 py-3">Chofer</th>
                          <th className="px-4 py-3">Unidad / Carreta</th>
                          <th className="px-4 py-3">Trayecto</th>
                          <th className="px-4 py-3 text-center">Cat. Precio</th>
                          <th className="px-4 py-3">Carga</th>
                          <th className="px-4 py-3 text-center">Estado</th>
                          <th className="px-4 py-3 text-right">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 text-xs">
                        {routes.map((r) => (
                          <tr
                            key={r.id}
                            onClick={() => setSelectedRouteId(r.id)}
                            className={`cursor-pointer transition-colors ${
                              selectedRouteId === r.id ? "bg-blue-600/5" : "hover:bg-slate-850"
                            }`}
                          >
                            <td className="px-4 py-4 font-bold text-blue-600">{r.id}</td>
                            <td className="px-4 py-4 text-slate-700 font-semibold">{r.driverName}</td>
                            <td className="px-4 py-4 text-slate-500">
                              <p className="font-mono text-slate-600">{r.truckPlate}</p>
                              <p className="text-[10px] text-slate-400">{r.trailerPlate}</p>
                            </td>
                            <td className="px-4 py-4 text-slate-500">
                              <p className="font-bold text-slate-600">{r.origin}</p>
                              <p className="text-[10px] text-slate-400">&rarr; {r.destination}</p>
                            </td>
                            <td className="px-4 py-4 text-center">
                              <span className="px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded font-bold font-mono">
                                {r.priceCategory}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-slate-600 font-medium">{r.cargo}</td>
                            <td className="px-4 py-4 text-center">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                  r.status === "En Movimiento"
                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                    : r.status === "En Granja"
                                    ? "bg-purple-50 text-purple-700 border-purple-200"
                                    : "bg-red-50 text-red-700 border-red-200"
                                }`}
                              >
                                {r.status}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-right">
                              <button className="text-blue-600 hover:underline font-bold text-[10px] uppercase cursor-pointer">
                                Detalle
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Route detail side-panel (4cols) */}
                <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col gap-6 shadow-sm relative">
                  <div className="flex justify-between items-start border-b border-slate-800 pb-4">
                    <div>
                      <h3 className="font-bold text-lg text-slate-200">{selectedRoute.id}</h3>
                      <div className="flex gap-2 items-center mt-1 flex-wrap">
                        <span className="text-[10px] uppercase font-bold text-blue-600">
                          {selectedRoute.status}
                        </span>
                        <span className="text-slate-400 text-xs">•</span>
                        <span className="text-xs text-slate-500 font-medium">ETA {selectedRoute.eta}</span>
                        <span className="text-slate-400 text-xs">•</span>
                        <span className="px-1.5 py-0.5 bg-slate-800 text-[10px] text-slate-300 font-bold rounded font-mono" title="Categoría de Precio de la ruta">
                          Cat {selectedRoute.priceCategory}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                      <p className="text-[10px] text-slate-500 uppercase tracking-wider">Chofer asignado</p>
                      <p className="font-bold text-slate-200 mt-1">{selectedRoute.driverName}</p>
                    </div>
                    <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                      <p className="text-[10px] text-slate-500 uppercase tracking-wider">Camión/Carreta</p>
                      <p className="font-bold text-slate-200 mt-1 font-mono">
                        {selectedRoute.truckPlate} / {selectedRoute.trailerPlate}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="font-bold text-xs uppercase text-slate-500 tracking-wider">Resumen de trayecto</h4>
                    <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 flex flex-col gap-4">
                      <div className="flex justify-between items-center text-xs">
                        <div>
                          <p className="text-[10px] text-slate-500">Origen</p>
                          <p className="font-bold text-slate-200">{selectedRoute.origin}</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-blue-600" />
                        <div className="text-right">
                          <p className="text-[10px] text-slate-500">Destino</p>
                          <p className="font-bold text-slate-200">{selectedRoute.destination}</p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold">
                          <span className="text-slate-500">Carga: {selectedRoute.cargo}</span>
                          <span className="text-blue-600">{selectedRoute.percentComplete}% completado</span>
                        </div>
                        <div className="w-full bg-slate-850 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-blue-600 h-full rounded-full"
                            style={{ width: `${selectedRoute.percentComplete}%` }}
                          ></div>
                        </div>
                      </div>

                      <div className="flex justify-between items-center pt-2 border-t border-slate-800">
                        <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-emerald-600" /> GPS Activo
                        </span>
                        <button className="px-3 py-1 bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 border border-blue-500/20 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer">
                          Ver Mapa
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="font-bold text-xs uppercase text-slate-500 tracking-wider">Historial de Ruta</h4>
                    <div className="relative space-y-4 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-slate-800 pl-8">
                      <div className="relative flex flex-col gap-1 text-xs">
                        <div className="absolute -left-[27px] top-0.5 w-3.5 h-3.5 bg-emerald-500 rounded-full flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 text-white" />
                        </div>
                        <p className="font-bold text-slate-200">Salida Planta</p>
                        <p className="text-[10px] text-slate-500">08:15 AM - Pesaje completado 28.4T</p>
                      </div>
                      <div className="relative flex flex-col gap-1 text-xs">
                        <div className="absolute -left-[27px] top-0.5 w-3.5 h-3.5 bg-emerald-500 rounded-full flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 text-white" />
                        </div>
                        <p className="font-bold text-slate-200">Llegada Granja</p>
                        <p className="text-[10px] text-slate-500">11:30 AM - Ingreso a control de acceso</p>
                      </div>
                      <div className="relative flex flex-col gap-1 text-xs">
                        <div className="absolute -left-[27px] top-0.5 w-3.5 h-3.5 bg-blue-600 rounded-full flex items-center justify-center animate-pulse"></div>
                        <p className="font-bold text-blue-600">Cargando unidades</p>
                        <p className="text-[10px] text-slate-500">En proceso de embarque en Galpón 4</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-auto pt-4 border-t border-slate-800 flex gap-2">
                    <button className="flex-1 py-2 bg-blue-600 hover:bg-blue-600/90 text-white font-bold rounded-xl text-xs uppercase transition-all cursor-pointer">
                      Sincronizar Tracking
                    </button>
                    <button className="px-3 py-2 border border-slate-800 text-slate-500 hover:text-slate-200 hover:bg-slate-850 rounded-xl transition-all cursor-pointer">
                      <Phone className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================== TAB 4: TRASLADO T1 ================================== */}
          {currentTab === "traslado" && (
            <div className="flex flex-col gap-8 animate-fadeIn">
              {/* Header */}
              <div className="flex justify-between items-end">
                <div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-200">Traslado T1</h1>
                  <p className="text-slate-400 text-sm mt-1">
                    Planificación de rutas para pedidos listos de materia prima.
                  </p>
                </div>
                <button
                  onClick={() => openCreateRouteModal()}
                  className="px-4 py-2 bg-[#971d75] hover:bg-[#801862] text-white text-xs font-bold uppercase rounded-lg transition-all flex items-center gap-2 cursor-pointer shadow-sm border border-transparent"
                >
                  <Plus className="w-4 h-4" />
                  Asignar Ruta
                </button>
              </div>

              {/* Sub-Tabs Selector */}
              <div className="flex border-b border-slate-800">
                {[
                  { id: "pedidos", label: "Pedidos Pendientes" },
                  { id: "programadas", label: "Rutas Programadas" },
                  { id: "curso", label: "Rutas en Curso" }
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTrasladoTab(t.id)}
                    className={`px-6 py-3 text-xs font-bold transition-all relative cursor-pointer ${
                      trasladoTab === t.id ? "text-blue-600" : "text-slate-500 hover:text-slate-200"
                    }`}
                  >
                    {t.label}
                    {trasladoTab === t.id && (
                      <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-blue-600"></div>
                    )}
                  </button>
                ))}
              </div>

              {/* Tab: Pedidos Pendientes */}
              {trasladoTab === "pedidos" && (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                        <th className="px-6 py-4">Pedido</th>
                        <th className="px-6 py-4">Fecha</th>
                        <th className="px-6 py-4">Proveedor</th>
                        <th className="px-6 py-4">Destino</th>
                        <th className="px-6 py-4">Total pedido</th>
                        <th className="px-6 py-4">Ya programado</th>
                        <th className="px-6 py-4">Pendiente</th>
                        <th className="px-6 py-4">Rutas asignadas</th>
                        <th className="px-6 py-4 text-center">Estado</th>
                        <th className="px-6 py-4 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-xs">
                      {orders.map((ord) => {
                        const totalRequested = getOrderTotalJabas(ord);
                        const alreadyProgrammed = getOrderProgrammedJabas(ord.id);
                        const pendingToProgram = getOrderPendingToProgram(ord);
                        const realRecogido = getOrderRealJabas(ord.id);
                        const pendingToCollect = getOrderPendingToCollect(ord);
                        const orderDerivedStatus = getComputedOrderStatus(ord);
                        const assignedRoutes = routes.filter((r) => r.orderId === ord.id && r.status !== "Cancelada");
                        const assignedRouteIdsStr = assignedRoutes.map((r) => r.id).join(", ");

                        return (
                          <tr key={ord.id} className="hover:bg-slate-850 transition-colors">
                            <td className="px-6 py-4 font-bold text-blue-600">{ord.id}</td>
                            <td className="px-6 py-4 text-slate-500">{ord.date}</td>
                            <td className="px-6 py-4 text-slate-200 font-semibold">{ord.provider}</td>
                            <td className="px-6 py-4 text-slate-400">{ord.destination}</td>
                            <td className="px-6 py-4 font-bold text-slate-200">
                              {totalRequested} Jabas
                            </td>
                            <td className="px-6 py-4 font-semibold text-slate-300">
                              {alreadyProgrammed} Jabas
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex flex-col">
                                <span className={`font-bold ${pendingToProgram > 0 ? "text-amber-500" : "text-slate-500"}`}>
                                  {pendingToProgram} Jabas (Prog.)
                                </span>
                                <span className={`text-[10px] ${pendingToCollect > 0 ? "text-emerald-500" : "text-slate-500"}`}>
                                  {pendingToCollect} Jabas (Recog.)
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-slate-400 font-mono">
                              {assignedRouteIdsStr ? (
                                <div className="flex flex-wrap gap-1">
                                  {assignedRoutes.map((r) => (
                                    <span
                                      key={r.id}
                                      onClick={() => {
                                        setRouteFilterOrderId(ord.id);
                                        setTrasladoTab("programadas");
                                      }}
                                      className="px-1.5 py-0.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/20 rounded text-[9px] font-bold cursor-pointer transition-all"
                                      title="Filtrar por esta ruta"
                                    >
                                      {r.id}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-slate-600 font-bold">-</span>
                              )}
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                  orderDerivedStatus === "Completado"
                                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/20"
                                    : orderDerivedStatus === "Programado"
                                    ? "bg-blue-500/15 text-blue-400 border-blue-500/20"
                                    : orderDerivedStatus === "Parcial"
                                    ? "bg-amber-500/15 text-amber-400 border-amber-500/20"
                                    : orderDerivedStatus === "Con diferencia"
                                    ? "bg-rose-500/15 text-rose-400 border-rose-500/20"
                                    : "bg-slate-500/15 text-slate-400 border-slate-500/20"
                                }`}
                              >
                                {orderDerivedStatus}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              {alreadyProgrammed === 0 ? (
                                <button
                                  onClick={() => openCreateRouteModal(ord)}
                                  className="px-3 py-1.5 bg-[#971d75] hover:bg-[#801862] text-white rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer shadow-sm border border-transparent"
                                >
                                  Asignar ruta
                                </button>
                              ) : pendingToProgram > 0 ? (
                                <button
                                  onClick={() => openCreateRouteModal(ord)}
                                  className="px-3 py-1.5 bg-[#971d75]/10 hover:bg-[#971d75]/20 text-slate-200 border border-[#971d75]/30 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer"
                                >
                                  Programar saldo
                                </button>
                              ) : (
                                <button
                                  onClick={() => {
                                    setRouteFilterOrderId(ord.id);
                                    setTrasladoTab("programadas");
                                  }}
                                  className="px-3 py-1.5 bg-slate-850 hover:bg-slate-800 text-slate-300 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer border border-slate-700/50"
                                >
                                  Ver rutas
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab: Rutas Programadas */}
              {trasladoTab === "programadas" && (() => {
                const programadasRoutes = routes.filter(
                  (rt) => rt.status === "Programada" && (!routeFilterOrderId || rt.orderId === routeFilterOrderId)
                );

                return (
                  <div className="space-y-4">
                    {routeFilterOrderId && (
                      <div className="flex items-center justify-between p-3 bg-pink-500/10 border border-pink-500/20 rounded-xl text-xs">
                        <span className="text-slate-300 font-medium">
                          Mostrando rutas asociadas al pedido <strong className="text-pink-400 font-bold">{routeFilterOrderId}</strong>
                        </span>
                        <button
                          onClick={() => setRouteFilterOrderId("")}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[10px] font-bold uppercase cursor-pointer border border-slate-700/50 transition-all"
                        >
                          Mostrar todas
                        </button>
                      </div>
                    )}

                    {programadasRoutes.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 px-4 bg-slate-900 border border-slate-800 rounded-2xl text-center">
                        <Truck className="w-12 h-12 text-[#971d75]/50 mb-3 animate-pulse" />
                        <h3 className="text-sm font-bold text-slate-300">No hay rutas programadas</h3>
                        <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">
                          No se encontraron rutas con estado "Programada" para ser despachadas en este momento.
                        </p>
                        <button
                          onClick={() => openCreateRouteModal()}
                          className="mt-5 px-4 py-2 bg-[#971d75] hover:bg-[#801862] text-white text-xs font-bold uppercase rounded-lg transition-all flex items-center gap-2 cursor-pointer shadow-sm"
                        >
                          <Plus className="w-4 h-4" />
                          Asignar Ruta
                        </button>
                      </div>
                    ) : (
                      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-sm overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[1200px]">
                          <thead>
                            <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                              <th className="px-4 py-3.5">Ruta</th>
                              <th className="px-4 py-3.5">Pedido</th>
                              <th className="px-4 py-3.5">Chofer</th>
                              <th className="px-4 py-3.5">Unidad</th>
                              <th className="px-4 py-3.5">Origen</th>
                              <th className="px-4 py-3.5">Punto de carga</th>
                              <th className="px-4 py-3.5">Destino</th>
                              <th className="px-4 py-3.5 text-center">Cat. Precio</th>
                              <th className="px-4 py-3.5">Carga programada</th>
                              <th className="px-4 py-3.5">Fecha salida</th>
                              <th className="px-4 py-3.5 text-center">Estado</th>
                              <th className="px-4 py-3.5 text-right">Acciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800 text-xs">
                            {programadasRoutes.map((rt) => (
                              <tr key={rt.id} className="hover:bg-slate-850 transition-colors">
                                <td className="px-4 py-4 font-bold text-[#971d75] font-mono">{rt.id}</td>
                                <td className="px-4 py-4 font-semibold text-slate-400 font-mono">{rt.orderId || "-"}</td>
                                <td className="px-4 py-4 text-slate-200 font-semibold">{rt.driverName}</td>
                                <td className="px-4 py-4 text-slate-400 font-mono">{rt.truckPlate}</td>
                                <td className="px-4 py-4 text-slate-400">{rt.origin}</td>
                                <td className="px-4 py-4 text-slate-400">{rt.loadPoint || "-"}</td>
                                <td className="px-4 py-4 text-slate-400">{rt.destination}</td>
                                <td className="px-4 py-4 text-center font-bold text-slate-300">{rt.priceCategory}</td>
                                <td className="px-4 py-4 text-slate-300 font-medium">{rt.cargo}</td>
                                <td className="px-4 py-4 text-slate-500 whitespace-nowrap">
                                  {rt.departureDate} {rt.departureTime}
                                </td>
                                <td className="px-4 py-4 text-center">
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-amber-500/10 text-amber-400 border-amber-500/20">
                                    {rt.status}
                                  </span>
                                </td>
                                <td className="px-4 py-4 text-right">
                                  <div className="flex justify-end gap-1.5 whitespace-nowrap">
                                    <button
                                      onClick={() => {
                                        handleStartRoute(rt.id);
                                        setTrasladoTab("curso");
                                      }}
                                      className="p-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 text-[10px] font-bold"
                                      title="Iniciar Ruta"
                                    >
                                      <Play className="w-3 h-3" />
                                      <span>Iniciar</span>
                                    </button>
                                    <button
                                      onClick={() => openEditRouteModal(rt)}
                                      className="p-1.5 bg-[#971d75]/10 hover:bg-[#971d75]/20 text-[#971d75] border border-[#971d75]/20 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 text-[10px] font-bold"
                                      title="Editar Ruta"
                                    >
                                      <Edit2 className="w-3 h-3" />
                                      <span>Editar</span>
                                    </button>
                                    <button
                                      onClick={() => handleDeleteRoute(rt.id)}
                                      className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 text-[10px] font-bold"
                                      title="Eliminar Ruta"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Eliminar</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Tab: Rutas en Curso */}
              {trasladoTab === "curso" && (() => {
                const cursoRoutes = routes.filter((rt) =>
                  rt.status === "En Movimiento" ||
                  rt.status === "En Granja" ||
                  rt.status === "En Carga" ||
                  rt.status === "Retraso"
                );

                return (
                  <div className="space-y-4">
                    {cursoRoutes.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 px-4 bg-slate-900 border border-slate-800 rounded-2xl text-center">
                        <Truck className="w-12 h-12 text-[#971d75]/50 mb-3 animate-pulse" />
                        <h3 className="text-sm font-bold text-slate-300">No hay rutas en curso</h3>
                        <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">
                          No se encontraron rutas con estado "En Movimiento", "En Granja", "En Carga" o "Retraso".
                        </p>
                      </div>
                    ) : (
                      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-sm overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[1200px]">
                          <thead>
                            <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                              <th className="px-4 py-3.5">Ruta</th>
                              <th className="px-4 py-3.5">Pedido</th>
                              <th className="px-4 py-3.5">Chofer</th>
                              <th className="px-4 py-3.5">Unidad</th>
                              <th className="px-4 py-3.5">Punto de carga</th>
                              <th className="px-4 py-3.5">Destino</th>
                              <th className="px-4 py-3.5 text-center">Cat. Precio</th>
                              <th className="px-4 py-3.5 text-right">Programado</th>
                              <th className="px-4 py-3.5 text-right">Real recogido</th>
                              <th className="px-4 py-3.5 text-center">Diferencia</th>
                              <th className="px-4 py-3.5 text-center">Estado</th>
                              <th className="px-4 py-3.5 text-right">Acción</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800 text-xs">
                            {cursoRoutes.map((rt) => {
                              const programmed = rt.loadLines ? rt.loadLines.reduce((acc, line) => acc + (line.programmedJabas || 0), 0) : 0;
                              const real = rt.loadLines ? rt.loadLines.reduce((acc, line) => acc + (line.realJabas || 0), 0) : 0;
                              const diff = real - programmed;

                              return (
                                <tr key={rt.id} className="hover:bg-slate-850 transition-colors">
                                  <td className="px-4 py-4 font-bold text-[#971d75] font-mono">{rt.id}</td>
                                  <td className="px-4 py-4 font-semibold text-slate-400 font-mono">{rt.orderId || "-"}</td>
                                  <td className="px-4 py-4 text-slate-200 font-semibold">{rt.driverName}</td>
                                  <td className="px-4 py-4 text-slate-400 font-mono">{rt.truckPlate}</td>
                                  <td className="px-4 py-4 text-slate-400">{rt.loadPoint || "-"}</td>
                                  <td className="px-4 py-4 text-slate-400">{rt.destination}</td>
                                  <td className="px-4 py-4 text-center">
                                    <span className="px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded font-bold font-mono">
                                      {rt.priceCategory}
                                    </span>
                                  </td>
                                  <td className="px-4 py-4 text-right text-slate-300 font-medium">{programmed}</td>
                                  <td className="px-4 py-4 text-right text-slate-300 font-medium">{real}</td>
                                  <td className="px-4 py-4 text-center">
                                    {diff === 0 ? (
                                      <span className="text-slate-500 font-semibold">0</span>
                                    ) : diff < 0 ? (
                                      <span className="px-2 py-0.5 bg-red-500/10 text-red-400 border border-red-500/20 rounded-full text-[10px] font-bold">
                                        {diff}
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full text-[10px] font-bold">
                                        +{diff}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-4 text-center">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                        rt.status === "Retraso"
                                          ? "bg-red-500/15 text-red-400 border-red-500/20"
                                          : rt.status === "En Carga"
                                          ? "bg-amber-500/15 text-amber-400 border-amber-500/20"
                                          : rt.status === "En Granja"
                                          ? "bg-purple-500/15 text-purple-400 border-purple-500/20"
                                          : "bg-blue-500/15 text-blue-400 border-blue-500/20 animate-pulse"
                                      }`}
                                    >
                                      {rt.status}
                                    </span>
                                  </td>
                                  <td className="px-4 py-4 text-right">
                                    <div className="flex justify-end gap-1.5 whitespace-nowrap">
                                      <button
                                        onClick={() => openRouteLoadModal(rt)}
                                        className="p-1.5 bg-[#971d75]/10 hover:bg-[#971d75]/20 text-[#971d75] border border-[#971d75]/20 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 text-[10px] font-bold"
                                        title="Sincronizar carga"
                                      >
                                        <RefreshCw className="w-3 h-3" />
                                        <span>Sincronizar carga</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* ================================== TAB 5: GESTION DE FLOTA ================================== */}
          {currentTab === "administracion" && (
            <div className="flex flex-col gap-8 animate-fadeIn">
              {/* Header */}
              <div className="flex justify-between items-end">
                <div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-200">Asignación de Unidad a Chofer</h1>
                  <p className="text-slate-400 text-sm mt-1">
                    Administre la relación operativa activa entre choferes, camiones y carretas.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setNewAssignDriver("");
                    setNewAssignTruck("");
                    setNewAssignTrailer("Sin carreta");
                    setNewAssignMaintWarning(false);
                    setShowAssignmentModal(true);
                  }}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-600/90 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Nueva Asignación
                </button>
              </div>

              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Choferes Activos</p>
                  <p className="text-2xl font-bold text-slate-200 mt-1">142</p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Unidades Asignadas</p>
                  <p className="text-2xl font-bold text-slate-200 mt-1">128</p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Camiones sin Chofer</p>
                  <p className="text-2xl font-bold text-slate-200 mt-1">12</p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Carretas sin Asignar</p>
                  <p className="text-2xl font-bold text-slate-200 mt-1">8</p>
                </div>
                <div className="bg-red-50 border border-red-200 p-4 rounded-xl border-l-4 border-l-red-500 shadow-sm">
                  <p className="text-[10px] font-bold text-red-500 uppercase tracking-widest">Asignaciones Vencidas</p>
                  <p className="text-2xl font-bold text-red-500 mt-1">4</p>
                </div>
              </div>

              {/* Filters Bar */}
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-wrap gap-4 items-center justify-between shadow-sm">
                <div className="flex-1 min-w-[240px] relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Buscar por nombre de chofer..."
                    value={driverSearch}
                    onChange={(e) => setDriverSearch(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-blue-600 placeholder-slate-500"
                  />
                </div>
                <div className="flex gap-3">
                  <select
                    value={driverStatusFilter}
                    onChange={(e) => setDriverStatusFilter(e.target.value)}
                    className="bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-600 cursor-pointer"
                  >
                    <option value="Todos">Estado: Todos</option>
                    <option value="Activa">Activa</option>
                    <option value="Vencida">Vencida</option>
                    <option value="Mantenimiento">Mantenimiento</option>
                    <option value="Temporal">Temporal</option>
                  </select>
                  <select
                    value={driverCarrierFilter}
                    onChange={(e) => setDriverCarrierFilter(e.target.value)}
                    className="bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-[#971d75] cursor-pointer"
                  >
                    <option value="Todos">Transportista: Todos</option>
                    {carriers.map(c => (
                      <option key={c.id_transportista} value={c.nombre}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Drivers Table */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                      <th className="px-6 py-4">Chofer</th>
                      <th className="px-6 py-4">DNI / ID</th>
                      <th className="px-6 py-4">Transportista</th>
                      <th className="px-6 py-4">Unidad (Camión/Carreta)</th>
                      <th className="px-6 py-4 text-center">Estado</th>
                      <th className="px-6 py-4">Vigencia</th>
                      <th className="px-6 py-4 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-xs">
                    {drivers
                      .filter((drv) => {
                        const matchesSearch = drv.name.toLowerCase().includes(driverSearch.toLowerCase());
                        const matchesStatus = driverStatusFilter === "Todos" || drv.status === driverStatusFilter;
                        const matchesCarrier = driverCarrierFilter === "Todos" || drv.carrier === driverCarrierFilter;
                        return matchesSearch && matchesStatus && matchesCarrier;
                      })
                      .map((drv) => (
                        <tr key={drv.id} className="hover:bg-slate-850 transition-colors">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-slate-850 border border-slate-800 overflow-hidden flex-shrink-0">
                                {drv.avatar ? (
                                  <img src={drv.avatar} alt={drv.name} className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center font-bold text-slate-400">
                                    {drv.name.substring(0, 2).toUpperCase()}
                                  </div>
                                )}
                              </div>
                              <div>
                                <p className="font-bold text-slate-200">{drv.name}</p>
                                <p className="text-[10px] text-slate-400 font-medium">Licencia: {drv.license}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 font-mono text-slate-500">{drv.dni}</td>
                          <td className="px-6 py-4 text-slate-700 font-semibold">{drv.carrier}</td>
                          <td className="px-6 py-4">
                            <p className="font-bold text-blue-600">{drv.truck}</p>
                            <p className="text-[10px] text-slate-400">{drv.trailer}</p>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                drv.status === "Activa"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : drv.status === "Temporal"
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : drv.status === "Mantenimiento"
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-red-50 text-red-700 border-red-200"
                              }`}
                            >
                              {drv.status}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-slate-500">
                            <p className="font-bold text-slate-600">{drv.validFrom}</p>
                            <p className="text-[10px] text-slate-400">{drv.validTo}</p>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <button
                              onClick={() => {
                                setDrivers(drivers.filter((d) => d.id !== drv.id));
                              }}
                              className="text-red-600 hover:text-red-700 font-bold text-[10px] uppercase cursor-pointer"
                            >
                              Anular
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================== TAB: CHOFERES (CRUD) ================================== */}
          {currentTab === "choferes" && (
            <div className="flex flex-col gap-8 animate-fadeIn">
              {/* Header */}
              <div className="flex justify-between items-end">
                <div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-200">Gestión de Choferes</h1>
                  <p className="text-slate-400 text-sm mt-1">
                    Administre el registro oficial, datos personales, licencias y estado operativo de sus conductores (Maestro de Choferes).
                  </p>
                </div>
                <button
                  onClick={openCreateDriverModal}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-600/90 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Agregar Chofer
                </button>
              </div>

              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Total Choferes</p>
                  <p className="text-2xl font-bold text-slate-200 mt-1">{driversMaster.length}</p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Choferes Activos</p>
                  <p className="text-2xl font-bold text-emerald-500 mt-1">
                    {driversMaster.filter((d) => d.status === "Activo").length}
                  </p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Suspendidos</p>
                  <p className="text-2xl font-bold text-amber-500 mt-1">
                    {driversMaster.filter((d) => d.status === "Suspendido").length}
                  </p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Licencia Vencida / Inactivos</p>
                  <p className="text-2xl font-bold text-red-500 mt-1">
                    {driversMaster.filter((d) => d.status === "Licencia vencida" || d.status === "Inactivo").length}
                  </p>
                </div>
              </div>

              {/* Filters Bar */}
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-wrap gap-4 items-center justify-between shadow-sm">
                <div className="flex-1 min-w-[240px] relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Buscar por nombre, DNI o licencia..."
                    value={driverSearch}
                    onChange={(e) => setDriverSearch(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-blue-600 placeholder-slate-500"
                  />
                </div>
                <div className="flex gap-3">
                  <select
                    value={driverStatusFilter}
                    onChange={(e) => setDriverStatusFilter(e.target.value)}
                    className="bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-600 cursor-pointer"
                  >
                    <option value="Todos">Estado: Todos</option>
                    <option value="Activo">Activo</option>
                    <option value="Inactivo">Inactivo</option>
                    <option value="Suspendido">Suspendido</option>
                    <option value="Licencia vencida">Licencia vencida</option>
                  </select>
                  <select
                    value={driverCarrierFilter}
                    onChange={(e) => setDriverCarrierFilter(e.target.value)}
                    className="bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-[#971d75] cursor-pointer"
                  >
                    <option value="Todos">Transportista: Todos</option>
                    {carriers.map(c => (
                      <option key={c.id_transportista} value={c.nombre}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Drivers Table */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                      <th className="px-6 py-4">Chofer</th>
                      <th className="px-6 py-4">DNI / ID</th>
                      <th className="px-6 py-4">Licencia</th>
                      <th className="px-6 py-4">Categoría</th>
                      <th className="px-6 py-4">Transportista</th>
                      <th className="px-6 py-4 text-center">Estado</th>
                      <th className="px-6 py-4">Vigencia</th>
                      <th className="px-6 py-4">Unidad asignada</th>
                      <th className="px-6 py-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-xs">
                    {driversMaster
                      .filter((drv) => {
                        const searchLower = driverSearch.toLowerCase();
                        const matchesSearch =
                          drv.fullName.toLowerCase().includes(searchLower) ||
                          drv.dni.toLowerCase().includes(searchLower) ||
                          drv.licenseNumber.toLowerCase().includes(searchLower);
                        
                        // status filters map cleanly
                        let matchesStatus = true;
                        if (driverStatusFilter !== "Todos") {
                          matchesStatus = drv.status === driverStatusFilter;
                        }
                        const matchesCarrier = driverCarrierFilter === "Todos" || drv.carrier === driverCarrierFilter;
                        return matchesSearch && matchesStatus && matchesCarrier;
                      })
                      .map((drv) => {
                        const activeAss = vehicleAssignments.find(a => a.driverId === drv.id && a.status === "Activa");
                        const assignedUnitText = activeAss 
                          ? `${activeAss.truckPlate} / ${activeAss.trailerPlate || "Sin carreta"}` 
                          : "Sin asignación";

                        return (
                          <tr key={drv.id} className="hover:bg-slate-850 transition-colors">
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-slate-850 border border-slate-800 overflow-hidden flex-shrink-0 flex items-center justify-center font-bold text-slate-400">
                                  {drv.fullName.substring(0, 2).toUpperCase()}
                                </div>
                                <div>
                                  <p className="font-bold text-slate-200">{drv.fullName}</p>
                                  {drv.phone && <p className="text-[10px] text-slate-400">{drv.phone}</p>}
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 font-mono text-slate-400">{drv.dni}</td>
                            <td className="px-6 py-4 font-mono text-slate-400">{drv.licenseNumber}</td>
                            <td className="px-6 py-4 text-slate-300 font-medium">{drv.licenseCategory || "A-I"}</td>
                            <td className="px-6 py-4 text-slate-300 font-medium">{drv.carrier}</td>
                            <td className="px-6 py-4 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                  drv.status === "Activo"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : drv.status === "Suspendido"
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : drv.status === "Licencia vencida"
                                    ? "bg-red-50 text-red-700 border-red-200"
                                    : "bg-red-50 text-red-700 border-red-200"
                                }`}
                              >
                                {drv.status}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-slate-500">
                              <p className="font-bold text-slate-400">{drv.validFrom}</p>
                              <p className="text-[10px] text-slate-500">{drv.validUntil || "Indefinido"}</p>
                            </td>
                            <td className="px-6 py-4">
                              {activeAss ? (
                                <div>
                                  <p className="font-bold text-blue-500">{activeAss.truckPlate}</p>
                                  <p className="text-[10px] text-slate-500">{activeAss.trailerPlate || "Sin carreta"}</p>
                                </div>
                              ) : (
                                <span className="text-slate-500 font-medium italic">Sin asignación</span>
                              )}
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex justify-end gap-2">
                                <button
                                  onClick={() => {
                                    setNewAssignDriver(drv.fullName);
                                    if (activeAss) {
                                      setNewAssignTruck(activeAss.truckPlate);
                                      setNewAssignTrailer(activeAss.trailerPlate || "Sin carreta");
                                    } else {
                                      setNewAssignTruck("");
                                      setNewAssignTrailer("Sin carreta");
                                    }
                                    setCurrentTab("administracion");
                                    setShowAssignmentModal(true);
                                  }}
                                  className="p-1.5 hover:bg-slate-800 rounded-lg text-emerald-500 hover:text-emerald-400 transition-all cursor-pointer text-[10px] font-bold uppercase flex items-center gap-1 border border-emerald-500/20"
                                  title="Asignar Unidad"
                                >
                                  <span>Asignar</span>
                                </button>
                                <button
                                  onClick={() => openEditDriverModal(drv)}
                                  className="p-1.5 hover:bg-slate-800 rounded-lg text-blue-500 hover:text-blue-400 transition-all cursor-pointer"
                                  title="Editar"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => {
                                    const nextStatus = drv.status === "Activo" ? "Inactivo" : "Activo";
                                    setDriversMaster(driversMaster.map(d => d.id === drv.id ? { ...d, status: nextStatus } : d));
                                  }}
                                  className={`p-1.5 hover:bg-slate-800 rounded-lg transition-all cursor-pointer ${drv.status === 'Activo' ? 'text-amber-500 hover:text-amber-400' : 'text-emerald-500 hover:text-emerald-400'}`}
                                  title={drv.status === 'Activo' ? 'Desactivar' : 'Activar'}
                                >
                                  <RefreshCw className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteDriverMaster(drv.id)}
                                  className="p-1.5 hover:bg-slate-800 rounded-lg text-red-500 hover:text-red-400 transition-all cursor-pointer"
                                  title="Eliminar"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    {driversMaster.filter((drv) => {
                      const searchLower = driverSearch.toLowerCase();
                      const matchesSearch =
                        drv.fullName.toLowerCase().includes(searchLower) ||
                        drv.dni.toLowerCase().includes(searchLower) ||
                        drv.licenseNumber.toLowerCase().includes(searchLower);
                      let matchesStatus = true;
                      if (driverStatusFilter !== "Todos") {
                        matchesStatus = drv.status === driverStatusFilter;
                      }
                      const matchesCarrier = driverCarrierFilter === "Todos" || drv.carrier === driverCarrierFilter;
                      return matchesSearch && matchesStatus && matchesCarrier;
                    }).length === 0 && (
                      <tr>
                        <td colSpan={9} className="px-6 py-10 text-center text-slate-500">
                          No se encontraron choferes con los filtros seleccionados.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================== TAB: UNIDADES (CRUD) ================================== */}
          {currentTab === "unidades" && (
            <div className="flex flex-col gap-8 animate-fadeIn">
              {/* Header */}
              <div className="flex justify-between items-end">
                <div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-200">Flota de Unidades</h1>
                  <p className="text-slate-400 text-sm mt-1">
                    Administre los camiones (unidades tractoras) and carretas/remolques de la organización.
                  </p>
                </div>
                <button
                  onClick={openCreateUnidadModal}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-600/90 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Agregar Unidad
                </button>
              </div>

              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Total Unidades</p>
                  <p className="text-2xl font-bold text-slate-200 mt-1">{unidades.length}</p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Con Carreta</p>
                  <p className="text-2xl font-bold text-emerald-500 mt-1">
                    {unidades.filter((u) => u.trailer !== "Sin carreta" && u.trailer !== "").length}
                  </p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Sin Carreta</p>
                  <p className="text-2xl font-bold text-amber-500 mt-1">
                    {unidades.filter((u) => u.trailer === "Sin carreta" || u.trailer === "").length}
                  </p>
                </div>
              </div>

              {/* Search Bar */}
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex items-center shadow-sm">
                <div className="flex-1 relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Buscar por Placa o ID de Unidad..."
                    value={unidadSearch}
                    onChange={(e) => setUnidadSearch(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-blue-600 placeholder-slate-500"
                  />
                </div>
              </div>

              {/* Unidades Table */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                      <th className="px-6 py-4">ID / Placa Camión</th>
                      <th className="px-6 py-4">Carreta Asignada / Remolque</th>
                      <th className="px-6 py-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-xs">
                    {unidades
                      .filter((u) => u.id.toLowerCase().includes(unidadSearch.toLowerCase()) || u.trailer.toLowerCase().includes(unidadSearch.toLowerCase()))
                      .map((u) => (
                        <tr key={u.id} className="hover:bg-slate-850 transition-colors">
                          <td className="px-6 py-4 font-bold text-slate-200 font-mono tracking-wider">{u.id}</td>
                          <td className="px-6 py-4 text-slate-400 font-medium">
                            {u.trailer === "Sin carreta" || !u.trailer ? (
                              <span className="text-slate-500 italic">Sin carreta asignada</span>
                            ) : (
                              u.trailer
                            )}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() => openEditUnidadModal(u)}
                                className="p-1.5 hover:bg-slate-800 rounded-lg text-blue-500 hover:text-blue-400 transition-all cursor-pointer"
                                title="Editar"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteUnidad(u.id)}
                                className="p-1.5 hover:bg-slate-800 rounded-lg text-red-500 hover:text-red-400 transition-all cursor-pointer"
                                title="Eliminar"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    {unidades.filter((u) => u.id.toLowerCase().includes(unidadSearch.toLowerCase()) || u.trailer.toLowerCase().includes(unidadSearch.toLowerCase())).length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-6 py-10 text-center text-slate-500">
                          No se encontraron unidades con la placa ingresada.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================== TAB: TRANSPORTISTAS (CRUD) ================================== */}
          {currentTab === "transportistas" && (
            <div className="flex flex-col gap-8 animate-fadeIn">
              {/* Header */}
              <div className="flex justify-between items-end">
                <div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-200">Gestión de Transportistas</h1>
                  <p className="text-slate-400 text-sm mt-1">
                    Administre el catálogo maestro de empresas transportistas autorizadas.
                  </p>
                </div>
                <button
                  onClick={openCreateCarrierModal}
                  className="px-6 py-2.5 bg-[#971d75] hover:bg-[#971d75]/90 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Agregar Transportista
                </button>
              </div>

              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Total Transportistas</p>
                  <p className="text-2xl font-bold text-slate-200 mt-1">{carriers.length}</p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Activos</p>
                  <p className="text-2xl font-bold text-emerald-500 mt-1">
                    {carriers.filter(c => c.estado === "Activo").length}
                  </p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Inactivos</p>
                  <p className="text-2xl font-bold text-red-500 mt-1">
                    {carriers.filter(c => c.estado === "Inactivo").length}
                  </p>
                </div>
              </div>

              {/* Search Bar & Status Filter */}
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-col sm:flex-row items-center gap-4 shadow-sm">
                <div className="flex-1 relative w-full">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Buscar por Nombre o ID de Transportista..."
                    value={carrierSearch}
                    onChange={(e) => setCarrierSearch(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-500"
                  />
                </div>
                <div className="flex gap-3 w-full sm:w-auto self-stretch sm:self-auto">
                  <select
                    value={carrierStatusFilter}
                    onChange={(e) => setCarrierStatusFilter(e.target.value as any)}
                    className="bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-[#971d75] cursor-pointer w-full sm:w-auto"
                  >
                    <option value="Todos">Estado: Todos</option>
                    <option value="Activo">Activos</option>
                    <option value="Inactivo">Inactivos</option>
                  </select>
                </div>
              </div>

              {/* Carriers Table */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                      <th className="px-6 py-4">ID Transportista</th>
                      <th className="px-6 py-4">Nombre / Razón Social</th>
                      <th className="px-6 py-4">Estado</th>
                      <th className="px-6 py-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-xs">
                    {carriers
                      .filter(c => {
                        const matchesSearch = c.nombre.toLowerCase().includes(carrierSearch.toLowerCase()) || c.id_transportista.toLowerCase().includes(carrierSearch.toLowerCase());
                        const matchesStatus = carrierStatusFilter === "Todos" || c.estado === carrierStatusFilter;
                        return matchesSearch && matchesStatus;
                      })
                      .map((c) => {
                        const used = isCarrierUsed(c.id_transportista);
                        return (
                          <tr key={c.id_transportista} className="hover:bg-slate-850 transition-colors">
                            <td className="px-6 py-4 font-bold text-slate-200 font-mono tracking-wider">{c.id_transportista}</td>
                            <td className="px-6 py-4 text-slate-400 font-medium">{c.nombre}</td>
                            <td className="px-6 py-4">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                                c.estado === "Activo"
                                  ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500"
                                  : "bg-rose-500/10 border-rose-500/20 text-rose-500"
                              }`}>
                                <span className={`h-1.5 w-1.5 rounded-full ${c.estado === "Activo" ? "bg-emerald-500" : "bg-rose-500"}`}></span>
                                {c.estado}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex justify-end gap-2">
                                <button
                                  onClick={() => handleToggleCarrierStatus(c.id_transportista)}
                                  className={`p-1.5 hover:bg-slate-800 rounded-lg transition-all cursor-pointer ${
                                    c.estado === "Activo" ? "text-amber-500 hover:text-amber-400" : "text-emerald-500 hover:text-emerald-400"
                                  }`}
                                  title={c.estado === "Activo" ? "Desactivar" : "Activar"}
                                >
                                  {c.estado === "Activo" ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                                <button
                                  onClick={() => openEditCarrierModal(c)}
                                  className="p-1.5 hover:bg-slate-800 rounded-lg text-blue-500 hover:text-blue-400 transition-all cursor-pointer"
                                  title="Editar"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteCarrier(c.id_transportista)}
                                  className={`p-1.5 hover:bg-slate-800 rounded-lg transition-all cursor-pointer ${
                                    used ? "text-slate-600 cursor-not-allowed" : "text-red-500 hover:text-red-400"
                                  }`}
                                  disabled={used}
                                  title={used ? "Transportista en uso" : "Eliminar"}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    {carriers.filter(c => {
                      const matchesSearch = c.nombre.toLowerCase().includes(carrierSearch.toLowerCase()) || c.id_transportista.toLowerCase().includes(carrierSearch.toLowerCase());
                      const matchesStatus = carrierStatusFilter === "Todos" || c.estado === carrierStatusFilter;
                      return matchesSearch && matchesStatus;
                    }).length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-6 py-10 text-center text-slate-500">
                          No se encontraron transportistas autorizados.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================== TAB: PROVEEDORES (CRUD) ================================== */}
          {currentTab === "proveedores" && (
            <div className="flex flex-col gap-8 animate-fadeIn">
              {/* Header */}
              <div className="flex justify-between items-end">
                <div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-200">Gestión de Proveedores</h1>
                  <p className="text-slate-400 text-sm mt-1">
                    Administra los proveedores, granjas y zonas disponibles para los pedidos de materia prima.
                  </p>
                </div>
                {canManageSuppliers && (
                  <button
                    onClick={openCreateSupplierModal}
                    className="px-6 py-2.5 bg-[#971d75] hover:bg-[#b60056] text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>AGREGAR PROVEEDOR</span>
                  </button>
                )}
              </div>

              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Total Proveedores</p>
                  <p className="text-2xl font-bold text-slate-200 mt-1">{suppliers.length}</p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Proveedores Activos</p>
                  <p className="text-2xl font-bold text-emerald-500 mt-1">
                    {suppliers.filter(s => s.estado === "Activo").length}
                  </p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Proveedores Inactivos</p>
                  <p className="text-2xl font-bold text-rose-500 mt-1">
                    {suppliers.filter(s => s.estado === "Inactivo").length}
                  </p>
                </div>
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Granjas Registradas</p>
                  <p className="text-2xl font-bold text-purple-500 mt-1">
                    {new Set(suppliers.map(s => s.granja.trim().toLowerCase())).size}
                  </p>
                </div>
              </div>

              {/* Search Bar & Status Filter */}
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-col sm:flex-row items-center gap-4 shadow-sm">
                <div className="flex-1 relative w-full">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Buscar por ID, nombre, granja o zona..."
                    value={supplierSearch}
                    onChange={(e) => setSupplierSearch(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-500"
                  />
                </div>
                <div className="flex gap-3 w-full sm:w-auto self-stretch sm:self-auto">
                  <select
                    value={supplierStatusFilter}
                    onChange={(e) => setSupplierStatusFilter(e.target.value as any)}
                    className="bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-[#971d75] cursor-pointer w-full sm:w-auto"
                  >
                    <option value="Todos">Estado: Todos</option>
                    <option value="Activo">Activos</option>
                    <option value="Inactivo">Inactivos</option>
                  </select>
                </div>
              </div>

              {/* Suppliers Table */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                      <th className="px-6 py-4">ID Proveedor</th>
                      <th className="px-6 py-4">Nombre / Razón Social</th>
                      <th className="px-6 py-4">Granja</th>
                      <th className="px-6 py-4">Zona</th>
                      <th className="px-6 py-4">Estado</th>
                      <th className="px-6 py-4 text-center">Pedidos</th>
                      {canManageSuppliers && <th className="px-6 py-4 text-right">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-xs">
                    {suppliers
                      .filter(s => {
                        const q = supplierSearch.toLowerCase().trim();
                        const matchesSearch = 
                          s.id_proveedor.toLowerCase().includes(q) ||
                          s.nombre.toLowerCase().includes(q) ||
                          s.granja.toLowerCase().includes(q) ||
                          s.zona.toLowerCase().includes(q);
                        const matchesStatus = supplierStatusFilter === "Todos" || s.estado === supplierStatusFilter;
                        return matchesSearch && matchesStatus;
                      })
                      .map((s) => {
                        const associatedOrdersCount = orders.filter(o => 
                          o.supplierId === s.id_proveedor || 
                          o.provider?.toLowerCase().trim() === s.nombre.toLowerCase().trim() ||
                          o.supplierName?.toLowerCase().trim() === s.nombre.toLowerCase().trim()
                        ).length;

                        const canDelete = !isSupplierUsed(s.id_proveedor);

                        return (
                          <tr key={s.id_proveedor} className="hover:bg-slate-850 transition-colors">
                            <td className="px-6 py-4 font-bold text-slate-200 font-mono tracking-wider">{s.id_proveedor}</td>
                            <td className="px-6 py-4 text-slate-300 font-medium">{s.nombre}</td>
                            <td className="px-6 py-4 text-slate-400">{s.granja}</td>
                            <td className="px-6 py-4 text-slate-400">{s.zona}</td>
                            <td className="px-6 py-4">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                                s.estado === "Activo"
                                  ? "bg-green-50/10 border-green-500/20 text-green-500"
                                  : "bg-rose-50/10 border-rose-500/20 text-rose-500"
                              }`}>
                                <span className={`h-1.5 w-1.5 rounded-full ${s.estado === "Activo" ? "bg-emerald-500" : "bg-rose-500"}`}></span>
                                {s.estado}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span className="px-2 py-0.5 bg-slate-950 text-slate-400 rounded-lg text-[10px] font-mono border border-slate-800">
                                {associatedOrdersCount}
                              </span>
                            </td>
                            {canManageSuppliers && (
                              <td className="px-6 py-4 text-right">
                                <div className="flex justify-end gap-2">
                                  <button
                                    disabled={!isAdmin && !isComprador}
                                    onClick={() => handleToggleSupplierStatus(s.id_proveedor)}
                                    className={`p-1.5 rounded-lg transition-all ${
                                      (!isAdmin && !isComprador)
                                        ? "text-slate-600 cursor-not-allowed opacity-40"
                                        : s.estado === "Activo"
                                        ? "text-amber-500 hover:text-amber-400 hover:bg-slate-800 cursor-pointer"
                                        : "text-emerald-500 hover:text-emerald-400 hover:bg-slate-800 cursor-pointer"
                                    }`}
                                    title={
                                      (!isAdmin && !isComprador)
                                        ? "Sin permisos para activar/desactivar"
                                        : s.estado === "Activo" ? "Desactivar" : "Activar"
                                    }
                                  >
                                    {s.estado === "Activo" ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                  </button>
                                  <button
                                    disabled={!isAdmin && !isComprador}
                                    onClick={() => openEditSupplierModal(s)}
                                    className={`p-1.5 rounded-lg transition-all ${
                                      (!isAdmin && !isComprador)
                                        ? "text-slate-600 cursor-not-allowed opacity-40"
                                        : "text-blue-500 hover:text-blue-400 hover:bg-slate-800 cursor-pointer"
                                    }`}
                                    title={(!isAdmin && !isComprador) ? "Sin permisos para editar" : "Editar"}
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    disabled={!isAdmin || !canDelete}
                                    onClick={() => handleDeleteSupplier(s.id_proveedor)}
                                    className={`p-1.5 rounded-lg transition-all ${
                                      !isAdmin
                                        ? "text-slate-600 cursor-not-allowed opacity-40"
                                        : !canDelete
                                        ? "text-slate-600 cursor-not-allowed opacity-40"
                                        : "text-red-500 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                                    }`}
                                    title={
                                      !isAdmin
                                        ? "Solo el Administrador puede eliminar"
                                        : !canDelete
                                        ? "Proveedor en uso"
                                        : "Eliminar"
                                    }
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    {suppliers.filter(s => {
                      const q = supplierSearch.toLowerCase().trim();
                      const matchesSearch = 
                        s.id_proveedor.toLowerCase().includes(q) ||
                        s.nombre.toLowerCase().includes(q) ||
                        s.granja.toLowerCase().includes(q) ||
                        s.zona.toLowerCase().includes(q);
                      const matchesStatus = supplierStatusFilter === "Todos" || s.estado === supplierStatusFilter;
                      return matchesSearch && matchesStatus;
                    }).length === 0 && (
                      <tr>
                        <td colSpan={canManageSuppliers ? 7 : 6} className="px-6 py-10 text-center text-slate-500">
                          No se encontraron proveedores registrados.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================== TAB: MAESTRO DE PRODUCTOS (CRUD) ================================== */}
          {currentTab === "productos" && (() => {
            const usedInOrdersCount = productCatalog.filter((p) => {
              return orders && orders.some((o) =>
                o.products?.some((op) => op.name.toLowerCase() === p.producto.toLowerCase())
              );
            }).length;

            const filteredProducts = productCatalog.filter((p) => {
              // Search filter
              const searchLower = productSearch.toLowerCase();
              const matchesSearch = 
                p.id_producto.toLowerCase().includes(searchLower) ||
                p.producto.toLowerCase().includes(searchLower) ||
                p.descripcion.toLowerCase().includes(searchLower);

              // Status filter
              let matchesStatus = true;
              if (productStatusFilter === "Activos") {
                matchesStatus = p.activo;
              } else if (productStatusFilter === "Inactivos") {
                matchesStatus = !p.activo;
              }

              return matchesSearch && matchesStatus;
            });

            return (
              <div className="flex flex-col gap-8 animate-fadeIn">
                {/* Header */}
                <div className="flex justify-between items-end">
                  <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-200">Maestro de Productos</h1>
                    <p className="text-slate-400 text-sm mt-1">
                      Administra los productos disponibles para pedidos y traslados.
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      onClick={openCreateProductModal}
                      className="px-6 py-2.5 bg-[#971d75] hover:bg-[#76005a] text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-md transition-all cursor-pointer animate-fadeIn"
                    >
                      <Plus className="w-4 h-4" />
                      Nuevo producto
                    </button>
                  )}
                </div>

                {/* KPI Cards Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Total productos</p>
                    <p className="text-2xl font-bold text-slate-200 mt-1">{productCatalog.length}</p>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Productos activos</p>
                    <p className="text-2xl font-bold text-emerald-500 mt-1">
                      {productCatalog.filter((p) => p.activo).length}
                    </p>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Productos inactivos</p>
                    <p className="text-2xl font-bold text-slate-500 mt-1">
                      {productCatalog.filter((p) => !p.activo).length}
                    </p>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow-sm">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Productos utilizados en pedidos</p>
                    <p className="text-2xl font-bold text-blue-500 mt-1">
                      {usedInOrdersCount}
                    </p>
                  </div>
                </div>

                {/* Feedback Alerts */}
                {productFeedback && (
                  <div className={`p-4 rounded-xl border flex gap-3 items-center text-xs font-semibold animate-fadeIn ${
                    productFeedback.type === "success" 
                      ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
                      : "bg-red-500/10 border-red-500/20 text-red-400"
                  }`}>
                    {productFeedback.type === "success" ? (
                      <CheckCircle className="w-5 h-5 text-emerald-500 flex-shrink-0" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 animate-bounce" />
                    )}
                    <span>{productFeedback.message}</span>
                  </div>
                )}

                {/* Search Bar & Filters */}
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-col md:flex-row md:items-center gap-4 justify-between shadow-sm">
                  <div className="flex-1 relative">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Buscar por ID, producto o descripción…"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:border-blue-600 placeholder-slate-500 font-medium"
                    />
                  </div>

                  {/* Estado Filter Selector */}
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Estado:</span>
                    <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-850">
                      {(["Todos", "Activos", "Inactivos"] as const).map((filter) => (
                        <button
                          key={filter}
                          onClick={() => setProductStatusFilter(filter)}
                          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            productStatusFilter === filter
                              ? "bg-[#971d75] text-white shadow-sm"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {filter}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Products Table */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                        <th className="px-6 py-4 w-32">ID Producto</th>
                        <th className="px-6 py-4 w-52">Producto</th>
                        <th className="px-6 py-4">Descripción</th>
                        <th className="px-6 py-4 w-28 text-right">Peso Min</th>
                        <th className="px-6 py-4 w-28 text-right">Peso Max</th>
                        <th className="px-6 py-4 w-32 text-center">Estado</th>
                        <th className="px-6 py-4 w-32 text-center">Uso</th>
                        <th className="px-6 py-4 w-40 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-xs">
                      {filteredProducts.map((p) => {
                        const isUsed = isProductUsed(p.id_producto);
                        return (
                          <tr key={p.id_producto} className="hover:bg-slate-850 transition-colors">
                            <td className="px-6 py-4 font-bold text-slate-400 font-mono tracking-wider">{p.id_producto}</td>
                            <td className="px-6 py-4 font-bold text-slate-200 text-sm">{p.producto}</td>
                            <td className="px-6 py-4 text-slate-400 font-medium max-w-xs truncate" title={p.descripcion}>
                              {p.descripcion || <span className="text-slate-600 italic">Sin descripción</span>}
                            </td>
                            <td className="px-6 py-4 text-right font-semibold text-slate-300 font-mono">
                              {(p.pesoMin ?? 1.00).toFixed(2)} kg
                            </td>
                            <td className="px-6 py-4 text-right font-semibold text-slate-300 font-mono">
                              {(p.pesoMax ?? 5.00).toFixed(2)} kg
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                                p.activo
                                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                  : "bg-slate-800 text-slate-500 border-slate-700"
                              }`}>
                                {p.activo ? "Activo" : "Inactivo"}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                isUsed
                                  ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                                  : "bg-slate-800/50 text-slate-500 border-slate-800"
                              }`}>
                                {isUsed ? "En uso" : "No usado"}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex justify-end gap-2">
                                {isAdmin ? (
                                  <>
                                    <button
                                      onClick={() => openEditProductModal(p)}
                                      className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
                                      title="Editar"
                                    >
                                      <Edit2 className="w-4 h-4" />
                                    </button>
                                    <button
                                      onClick={() => handleToggleProductStatus(p.id_producto)}
                                      className={`p-1.5 hover:bg-slate-800 rounded-lg transition-all cursor-pointer ${
                                        p.activo ? "text-slate-400 hover:text-amber-500" : "text-slate-400 hover:text-emerald-500"
                                      }`}
                                      title={p.activo ? "Desactivar" : "Activar"}
                                    >
                                      <RefreshCw className="w-4 h-4" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteProduct(p.id_producto)}
                                      disabled={isUsed}
                                      className={`p-1.5 rounded-lg transition-all ${
                                        isUsed 
                                          ? "text-slate-600 cursor-not-allowed opacity-40" 
                                          : "text-red-500 hover:bg-slate-800 hover:text-red-400 cursor-pointer"
                                      }`}
                                      title={isUsed ? "No se puede eliminar (en uso)" : "Eliminar"}
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    onClick={() => openEditProductModal(p)}
                                    className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                                    title="Ver detalle"
                                  >
                                    <Info className="w-3.5 h-3.5" />
                                    Ver detalle
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredProducts.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-6 py-10 text-center text-slate-500 font-medium">
                            No se encontraron productos con el filtro ingresado.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* ================================== TAB: MI CARGA (CHOFER) ================================== */}
          {currentTab === "chofer-carga" && (
            <div className="flex flex-col gap-8 animate-fadeIn">
              {/* Header */}
              <div className="flex justify-between items-end">
                <div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-200">Mi Carga Operativa</h1>
                  <p className="text-slate-400 text-sm mt-1">
                    Visualice sus asignaciones de rutas, detalles de entrega y registre la carga real de aves.
                  </p>
                </div>
              </div>

              {/* Perfil Conductor Card */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-sm">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-blue-600/10 border border-blue-600/20 flex items-center justify-center text-blue-500">
                    <Users className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-200">{currentUser?.name || "Chofer Activo"}</h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">Rol: Conductor Profesional de Flota</p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <span className="text-slate-500">Licencia:</span> Fed-A1-4432
                      </span>
                      <span className="h-3 w-[1px] bg-slate-800 hidden sm:inline"></span>
                      <span className="flex items-center gap-1.5">
                        <span className="text-slate-500">Transportista:</span> {
                          (() => {
                            const driverMatch = driversMaster.find(d => d.fullName.toLowerCase().trim() === currentUser?.name?.toLowerCase().trim());
                            return driverMatch?.carrierName || driverMatch?.carrier || "TransAveliza";
                          })()
                        }
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-850 p-4 rounded-xl flex items-center gap-4">
                  <div>
                    <p className="text-[9px] uppercase font-bold text-slate-500 tracking-wider">Vehículo Asignado</p>
                    <p className="text-sm font-bold text-slate-200 mt-0.5">Tractor: V4C-821</p>
                    <p className="text-xs text-slate-400">Carreta: R-002-YY</p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-slate-900 flex items-center justify-center text-slate-400">
                    <Truck className="w-5 h-5" />
                  </div>
                </div>
              </div>

              {/* Tabla de Cargas Asignadas */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                <div className="px-6 py-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
                  <h3 className="font-bold text-sm text-slate-200">Mis Rutas y Cargas Asignadas</h3>
                  <span className="px-2 py-0.5 bg-blue-600/10 border border-blue-600/20 rounded-full text-[10px] font-bold text-blue-500">
                    Sincronizado en tiempo real
                  </span>
                </div>
                
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800">
                      <th className="px-6 py-4">ID Ruta / Pedido</th>
                      <th className="px-6 py-4">Origen / Destino</th>
                      <th className="px-6 py-4">Estado de Ruta</th>
                      <th className="px-6 py-4">Carga Programada</th>
                      <th className="px-6 py-4">Progreso</th>
                      <th className="px-6 py-4 text-right">Acciones de Operación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-xs">
                    {(() => {
                      const driverRoutes = routes.filter((r) => r.driverName === currentUser?.name);
                      const displayRoutes = driverRoutes.length > 0 ? driverRoutes : routes;

                      return displayRoutes.map((rt) => {
                        const ord = orders.find((o) => o.id === rt.orderId) || orders[0];
                        const isCompleted = rt.status === "Completada";

                        return (
                          <tr key={rt.id} className="hover:bg-slate-850 transition-colors">
                            <td className="px-6 py-4">
                              <p className="font-bold text-blue-500 font-mono text-sm">{rt.id}</p>
                              <p className="text-[10px] text-slate-500 mt-1">Pedido: {rt.orderId}</p>
                            </td>
                            <td className="px-6 py-4">
                              <p className="font-semibold text-slate-300 text-xs">{rt.origin}</p>
                              <p className="text-[10px] text-slate-500 mt-1">&rarr; {rt.destination}</p>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex flex-col gap-1.5 items-start">
                                <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                  rt.status === "En Movimiento"
                                    ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                                    : rt.status === "En Granja"
                                    ? "bg-purple-500/10 text-purple-400 border-purple-500/20"
                                    : rt.status === "Completada"
                                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                    : "bg-red-500/10 text-red-400 border-red-500/20"
                                }`}>
                                  {rt.status}
                                </span>
                                {isCompleted && (
                                  <span className="inline-flex items-center gap-1 text-[9px] text-red-400 font-extrabold uppercase bg-red-950/30 px-1.5 py-0.5 rounded border border-red-900/30">
                                    🔒 Bloqueado para edición
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex flex-col gap-1 text-[10px] text-slate-400">
                                {ord?.products.map((p, pIdx) => (
                                  <span key={pIdx}>• {p.name}: {p.jabas} {p.unit}</span>
                                )) || <span className="italic text-slate-600">Sin productos</span>}
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-slate-300 text-xs">{rt.percentComplete}%</span>
                                <div className="w-16 bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                  <div
                                    className="bg-blue-600 h-full rounded-full"
                                    style={{ width: `${rt.percentComplete}%` }}
                                  ></div>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex justify-end items-center gap-2 flex-wrap max-w-xs ml-auto">
                                {/* Llegada a destino button */}
                                {rt.status === "En Movimiento" && (
                                  <button
                                    onClick={() => handleMarkArrival(rt.id)}
                                    className="px-2.5 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-[10px] font-bold uppercase transition-all shadow-sm cursor-pointer"
                                  >
                                    Llegada a Destino
                                  </button>
                                )}

                                {/* Completar ruta button */}
                                {rt.status === "En Granja" && (
                                  <button
                                    onClick={() => handleMarkRouteCompleted(rt.id, rt.orderId)}
                                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold uppercase transition-all shadow-sm cursor-pointer"
                                  >
                                    Completar Ruta
                                  </button>
                                )}

                                {/* Registrar Carga Real button */}
                                <button
                                  disabled={isCompleted}
                                  onClick={() => {
                                    if (ord) {
                                      setSelectedLoadOrder(ord);
                                      openCargaRealModal(ord);
                                    }
                                  }}
                                  className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all flex items-center gap-1.5 cursor-pointer ${
                                    isCompleted
                                      ? "bg-slate-950 text-slate-600 border border-slate-900 cursor-not-allowed opacity-40"
                                      : "bg-blue-600 hover:bg-blue-500 text-white shadow-sm"
                                  }`}
                                >
                                  <UploadCloud className="w-3.5 h-3.5" />
                                  {isCompleted ? "Bloqueado" : "Sincronizar Carga"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================== TAB: POWER BI ================================== */}
          {currentTab === "powerbi" && (
            <div className="flex flex-col gap-6 animate-fadeIn">
              {/* Header */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
                <div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-200">Dashboard Power BI</h1>
                  <p className="text-slate-400 text-sm mt-1">
                    Indicadores operativos de Aveliza integrados desde Power BI.
                  </p>
                </div>
                
                <div className="flex items-center gap-2">
                  {/* Refresh Button */}
                  <button
                    disabled={pbiLoading}
                    onClick={() => {
                      setPbiLoading(true);
                      setTimeout(() => {
                        setPbiRefreshKey((prev) => prev + 1);
                        setPbiLoading(false);
                      }, 800);
                    }}
                    className="px-4 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-slate-100 hover:bg-slate-850 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${pbiLoading ? "animate-spin text-[#971d75]" : ""}`} />
                    {pbiLoading ? "Actualizando..." : "Actualizar"}
                  </button>
                </div>
              </div>

              {/* Main Embed Card - Blanca con borde suave según requerimiento */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-lg w-full flex flex-col gap-4">
                <div className="relative w-full overflow-hidden rounded-xl bg-slate-100 border border-slate-200">
                  {pbiLoading && (
                    <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex items-center justify-center z-20 transition-all">
                      <div className="flex flex-col items-center gap-3">
                        <RefreshCw className="w-10 h-10 text-[#971d75] animate-spin" />
                        <span className="text-sm font-semibold text-slate-600">Actualizando visor de reporte...</span>
                      </div>
                    </div>
                  )}

                  <iframe
                    key={pbiRefreshKey}
                    title="PROYECTADO - V1"
                    width="100%"
                    height="720"
                    src={PUBLIC_POWER_BI_URL}
                    frameBorder="0"
                    allowFullScreen
                    className="w-full min-h-[720px] border-0 rounded-xl"
                  />
                </div>

                {/* Estado informativo debajo */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-50 border border-slate-100 p-4 rounded-xl text-xs text-slate-600">
                  <div className="flex items-center gap-2.5">
                    <Info className="w-4.5 h-4.5 text-[#971d75] flex-shrink-0" />
                    <p className="font-medium">
                      Este reporte utiliza publicación pública de Power BI y no requiere inicio de sesión.
                    </p>
                  </div>
                  
                  <button
                    onClick={() => setShowPbiFallback(!showPbiFallback)}
                    className="text-xs font-bold text-[#971d75] hover:text-[#b60056] flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    {showPbiFallback ? "Ocultar diagnóstico" : "¿No carga el reporte visualmente?"}
                  </button>
                </div>
              </div>

              {/* Fallback Visual Card (Secondary Card) */}
              {(showPbiFallback || pbiLoading) && (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col gap-4 animate-slideIn">
                  <div className="flex items-start gap-3.5">
                    <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-500">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-200 text-sm">No se pudo cargar el reporte embebido</h4>
                      <p className="text-xs text-slate-400 mt-1">
                        Es posible que las políticas de seguridad de su navegador o bloqueadores de anuncios impidan el despliegue del elemento integrado en el marco seguro (iframe).
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 border-t border-slate-800/60 pt-4 mt-2">
                    <button
                      onClick={() => setShowPbiFallback(false)}
                      className="px-4 py-2.5 border border-slate-800 text-slate-400 hover:text-slate-300 hover:bg-slate-850 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
                    >
                      Entendido
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Footer bar */}
      <footer className="h-10 bg-slate-900 border-t border-slate-800 px-8 flex items-center justify-between text-[10px] text-slate-500 font-medium">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> ALL SYSTEMS OPERATIONAL
          </span>
          <span className="h-3 w-[1px] bg-slate-800"></span>
          <span>EMEA CLUSTERS OK</span>
        </div>
        <div className="flex gap-4 uppercase tracking-widest">
          <span>Aveliza ERP Logistics Command Center</span>
        </div>
      </footer>

      {/* ================================== MODAL: CRUD CHOFER ================================== */}
      {showDriverCrudModal && (() => {
        const isEditing = !!editingDriverMaster;
        const isUsed = editingDriverMaster ? isDriverUsedInRoutesOrAssignments(editingDriverMaster) : false;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
            <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-2xl shadow-xl flex flex-col max-h-[90vh] overflow-hidden animate-scaleUp">
              <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-200">
                    {isEditing ? "Editar Conductor" : "Registrar Conductor"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isEditing ? `Modifique los datos maestros del conductor ${editingDriverMaster.fullName}` : "Ingrese manualmente los datos personales y de licencia para registrar un nuevo conductor en el maestro."}
                  </p>
                </div>
                <button
                  onClick={() => setShowDriverCrudModal(false)}
                  className="p-1 hover:bg-slate-850 rounded-full text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {driverError && (
                  <div className="p-3.5 bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 text-xs flex items-center gap-2.5 animate-fadeIn">
                    <AlertTriangle className="w-4.5 h-4.5 flex-shrink-0" />
                    <span>{driverError}</span>
                  </div>
                )}

                {isUsed && (
                  <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-500 text-xs flex items-center gap-2.5 animate-fadeIn">
                    <AlertTriangle className="w-4.5 h-4.5 flex-shrink-0" />
                    <span>Este conductor tiene rutas o asignaciones activas. Algunos campos clave como el DNI están protegidos contra edición.</span>
                  </div>
                )}

                {/* Personal Information Group */}
                <div className="bg-slate-950/40 p-4 border border-slate-800/60 rounded-xl space-y-4">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800/80 pb-2">
                    Datos Personales
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        <span>Nombre Completo</span>
                        <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={driverFormName}
                        onChange={(e) => setDriverFormName(e.target.value)}
                        placeholder="Ej. Juan Pérez Gómez"
                        className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        <span>DNI / ID Identidad</span>
                        <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={driverFormDni}
                        onChange={(e) => setDriverFormDni(e.target.value)}
                        disabled={isUsed}
                        placeholder="DNI de 8 dígitos"
                        className={`w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600 ${isUsed ? 'opacity-50 cursor-not-allowed bg-slate-950/80' : ''}`}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Teléfono de Contacto
                      </label>
                      <input
                        type="text"
                        value={driverFormPhone}
                        onChange={(e) => setDriverFormPhone(e.target.value)}
                        placeholder="Ej. +51 987 654 321"
                        className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Correo Electrónico
                      </label>
                      <input
                        type="email"
                        value={driverFormEmail}
                        onChange={(e) => setDriverFormEmail(e.target.value)}
                        placeholder="Ej. juan.perez@empresa.com"
                        className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Labor & License Information Group */}
                <div className="bg-slate-950/40 p-4 border border-slate-800/60 rounded-xl space-y-4">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800/80 pb-2">
                    Licencia y Operación
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        <span>Número de Licencia</span>
                        <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={driverFormLicense}
                        onChange={(e) => setDriverFormLicense(e.target.value)}
                        placeholder="Ej. Q45829312"
                        className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        <span>Categoría de Licencia</span>
                        <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={driverFormLicenseCategory}
                        onChange={(e) => setDriverFormLicenseCategory(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl py-2 px-3 focus:outline-none focus:border-[#971d75] cursor-pointer"
                        required
                      >
                        <option value="A-I">A-I (Particular)</option>
                        <option value="A-IIa">A-IIa (Colectivos, Taxis)</option>
                        <option value="A-IIb">A-IIb (Camiones pequeños)</option>
                        <option value="A-IIIa">A-IIIa (Ómnibus)</option>
                        <option value="A-IIIb">A-IIIb (Camiones pesados)</option>
                        <option value="A-IIIc">A-IIIc (Articulados y Especiales)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        <span>Transportista Asociado</span>
                        <span className="text-red-500">*</span>
                      </label>
                      {getActiveCarriers().length === 0 && !driverFormCarrier ? (
                        <div className="space-y-2 mt-1">
                          <p className="text-xs text-amber-500">No hay transportistas activos disponibles.</p>
                          {(isAdmin || isProgramador) && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowDriverCrudModal(false);
                                setCurrentTab("transportistas");
                                setTimeout(() => openCreateCarrierModal(), 150);
                              }}
                              className="px-3 py-1.5 bg-[#971d75] hover:bg-[#971d75]/90 text-white text-[10px] font-bold uppercase rounded-lg cursor-pointer transition-all block"
                            >
                              Crear transportista
                            </button>
                          )}
                        </div>
                      ) : (
                        <>
                          <select
                            value={driverFormCarrier}
                            onChange={(e) => setDriverFormCarrier(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl py-2 px-3 focus:outline-none focus:border-[#971d75] cursor-pointer"
                            required
                          >
                            <option value="">-- Seleccionar Transportista --</option>
                            {getActiveCarriers().map(c => (
                              <option key={c.id_transportista} value={c.id_transportista}>
                                {c.id_transportista} — {c.nombre}
                              </option>
                            ))}
                            {driverFormCarrier && !getActiveCarriers().some(c => c.id_transportista === driverFormCarrier) && (() => {
                              const inactiveC = getCarrierById(driverFormCarrier);
                              return inactiveC ? (
                                <option key={inactiveC.id_transportista} value={inactiveC.id_transportista}>
                                  {inactiveC.id_transportista} — {inactiveC.nombre} (Inactivo)
                                </option>
                              ) : null;
                            })()}
                          </select>
                          {driverFormCarrier && (() => {
                            const cObj = getCarrierById(driverFormCarrier);
                            if (cObj && cObj.estado === "Inactivo") {
                              return (
                                <span className="inline-block mt-1 text-[10px] font-bold text-red-500 bg-red-500/10 border border-red-500/20 px-2 py-0.5 rounded">
                                  Transportista inactivo
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        <span>Estado Operativo</span>
                        <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={driverFormStatusMaster}
                        onChange={(e) => setDriverFormStatusMaster(e.target.value as any)}
                        className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl py-2 px-3 focus:outline-none focus:border-[#971d75] cursor-pointer"
                        required
                      >
                        <option value="Activo">Activo</option>
                        <option value="Inactivo">Inactivo</option>
                        <option value="Suspendido">Suspendido</option>
                        <option value="Licencia vencida">Licencia vencida</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        <span>Vigencia Desde</span>
                        <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        value={driverFormValidFrom}
                        onChange={(e) => setDriverFormValidFrom(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75]"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        Vigencia Hasta (Opcional)
                      </label>
                      <input
                        type="date"
                        value={driverFormValidUntil}
                        onChange={(e) => setDriverFormValidUntil(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Observaciones / Comentarios
                    </label>
                    <textarea
                      value={driverFormObservations}
                      onChange={(e) => setDriverFormObservations(e.target.value)}
                      placeholder="Ingrese notas sobre el historial del conductor..."
                      rows={3}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600 resize-none"
                    />
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-3">
                <button
                  onClick={() => setShowDriverCrudModal(false)}
                  className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-500 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSaveDriverMaster}
                  className="px-6 py-2 bg-[#971d75] hover:bg-[#971d75]/90 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
                >
                  Guardar Conductor
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================================== MODAL: CRUD UNIDAD ================================== */}
      {showUnidadCrudModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl shadow-xl flex flex-col max-h-[90vh] overflow-hidden animate-scaleUp">
            <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-200">
                  {editingUnidad ? "Editar Unidad" : "Registrar Unidad"}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingUnidad ? `Modifique los datos de la placa ${editingUnidad.id}` : "Configure la unidad tractora y su carreta asociada."}
                </p>
              </div>
              <button
                onClick={() => setShowUnidadCrudModal(false)}
                className="p-1 hover:bg-slate-850 rounded-full text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  ID / Placa Camión (Tractor)
                </label>
                <input
                  type="text"
                  value={unidadFormPlaca}
                  onChange={(e) => setUnidadFormPlaca(e.target.value)}
                  placeholder="Ej. C-884-XJ"
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Carreta / Remolque Asignado
                </label>
                <input
                  type="text"
                  value={unidadFormTrailer}
                  onChange={(e) => setUnidadFormTrailer(e.target.value)}
                  placeholder="Ej. R-002-YY o Sin carreta"
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-3">
              <button
                onClick={() => setShowUnidadCrudModal(false)}
                className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-500 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveUnidad}
                className="px-6 py-2 bg-blue-600 hover:bg-blue-600/90 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
              >
                Guardar Unidad
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================== MODAL: CRUD PROVEEDOR ================================== */}
      {showSupplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl shadow-xl flex flex-col max-h-[90vh] overflow-hidden animate-scaleUp">
            <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-200">
                  {editingSupplier ? "Editar Proveedor" : "Agregar Proveedor"}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingSupplier ? `Modifique los datos del proveedor ${editingSupplier.id_proveedor}` : "Registre un nuevo proveedor oficial."}
                </p>
              </div>
              <button
                onClick={() => setShowSupplierModal(false)}
                className="p-1 hover:bg-slate-850 rounded-full text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {supplierError && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 text-xs font-medium animate-fadeIn">
                  {supplierError}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  ID Proveedor
                </label>
                <input
                  type="text"
                  value={supplierFormId}
                  disabled
                  className="w-full bg-slate-950 border border-slate-800 text-slate-400 rounded-xl py-2 px-3 text-xs opacity-60 cursor-not-allowed font-mono font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Nombre / Razón Social *
                </label>
                <input
                  type="text"
                  value={supplierFormName}
                  onChange={(e) => setSupplierFormName(e.target.value)}
                  placeholder="Ej. Granjas del Valle"
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Granja *
                </label>
                <input
                  type="text"
                  value={supplierFormFarm}
                  onChange={(e) => setSupplierFormFarm(e.target.value)}
                  placeholder="Ej. Granja Esperanza"
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Zona *
                </label>
                <input
                  type="text"
                  value={supplierFormZone}
                  onChange={(e) => setSupplierFormZone(e.target.value)}
                  placeholder="Ej. Galpón 4 - Zona Norte"
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Estado
                </label>
                <select
                  value={supplierFormStatus}
                  onChange={(e) => setSupplierFormStatus(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl py-2 px-3 focus:outline-none focus:border-[#971d75] cursor-pointer"
                >
                  <option value="Activo">Activo</option>
                  <option value="Inactivo">Inactivo</option>
                </select>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-3">
              <button
                onClick={() => setShowSupplierModal(false)}
                className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-500 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveSupplier}
                className="px-6 py-2 bg-[#971d75] hover:bg-[#b60056] text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
              >
                Guardar Proveedor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================== MODAL: CONFIRMACIÓN PROVEEDOR ================================== */}
      {showSupplierConfirmModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/90 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-scaleUp">
            <div className="px-6 py-5 flex flex-col items-center text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-[#971d75]/10 flex items-center justify-center text-[#971d75]">
                <Warehouse className="w-6 h-6" />
              </div>
              <h3 className="text-md font-bold text-slate-200">
                {supplierConfirmId ? "Confirmar Acción" : "Información de Proveedor"}
              </h3>
              <p className="text-xs text-slate-400">
                {supplierConfirmMessage}
              </p>
            </div>
            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-center gap-3">
              {supplierConfirmId ? (
                <>
                  <button
                    onClick={() => setShowSupplierConfirmModal(false)}
                    className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-500 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={confirmSupplierAction}
                    className="px-6 py-2 bg-[#971d75] hover:bg-[#b60056] text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
                  >
                    Confirmar
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setShowSupplierConfirmModal(false)}
                  className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
                >
                  Entendido
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================== MODAL: CRUD TRANSPORTISTA ================================== */}
      {showCarrierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl shadow-xl flex flex-col max-h-[90vh] overflow-hidden animate-scaleUp">
            <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-200">
                  {editingCarrier ? "Editar Transportista" : "Registrar Transportista"}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingCarrier ? `Modifique los datos del transportista ${editingCarrier.id_transportista}` : "Configure el nuevo transportista oficial de la red."}
                </p>
              </div>
              <button
                onClick={() => setShowCarrierModal(false)}
                className="p-1 hover:bg-slate-850 rounded-full text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {carrierError && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 text-xs font-medium animate-fadeIn">
                  {carrierError}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  ID Transportista
                </label>
                <input
                  type="text"
                  value={carrierFormId}
                  onChange={(e) => setCarrierFormId(e.target.value)}
                  disabled={!!editingCarrier}
                  placeholder="Ej. TR-001"
                  className={`w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600 ${editingCarrier ? "opacity-60 cursor-not-allowed" : ""}`}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Nombre / Razón Social
                </label>
                <input
                  type="text"
                  value={carrierFormName}
                  onChange={(e) => setCarrierFormName(e.target.value)}
                  placeholder="Ej. TransAveliza S.A.C."
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Estado
                </label>
                <select
                  value={carrierFormStatus}
                  onChange={(e) => setCarrierFormStatus(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl py-2 px-3 focus:outline-none focus:border-[#971d75] cursor-pointer"
                >
                  <option value="Activo">Activo</option>
                  <option value="Inactivo">Inactivo</option>
                </select>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-3">
              <button
                onClick={() => setShowCarrierModal(false)}
                className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-500 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveCarrier}
                className="px-6 py-2 bg-[#971d75] hover:bg-[#971d75]/90 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
              >
                Guardar Transportista
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================== MODAL: NUEVA SOLICITUD / PEDIDO ================================== */}
      {showOrderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-2xl shadow-xl flex flex-col max-h-[90vh] overflow-hidden animate-scaleUp">
            <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-200">Nuevo Pedido de Compra</h3>
                <p className="text-xs text-slate-500">Configure los detalles del abastecimiento.</p>
              </div>
              <button
                onClick={() => setShowOrderModal(false)}
                className="p-1 hover:bg-slate-850 rounded-full text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Fecha Despacho
                  </label>
                  <input
                    type="date"
                    value={newOrderDate}
                    onChange={(e) => setNewOrderDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Proveedor *</label>
                  {(() => {
                    const activeSuppliers = suppliers.filter(s => s.estado === "Activo");
                    const selectSuppliers = [...activeSuppliers];
                    if (newOrderSupplierId && !activeSuppliers.some(s => s.id_proveedor === newOrderSupplierId)) {
                      const currentSup = suppliers.find(s => s.id_proveedor === newOrderSupplierId);
                      if (currentSup) {
                        selectSuppliers.push(currentSup);
                      }
                    }

                    if (selectSuppliers.length === 0) {
                      return (
                        <div className="space-y-2">
                          <select
                            disabled
                            className="w-full bg-slate-950 border border-slate-800 text-slate-500 text-xs rounded-xl py-2 px-3 opacity-65 cursor-not-allowed"
                          >
                            <option>No hay proveedores activos disponibles. Contacte con un administrador.</option>
                          </select>
                          {canManageSuppliers && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowOrderModal(false);
                                openCreateSupplierModal();
                              }}
                              className="text-[10px] text-[#971d75] hover:text-[#b60056] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" /> Crear Proveedor
                            </button>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-1">
                        <select
                          value={newOrderSupplierId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setNewOrderSupplierId(id);
                            const supplier = suppliers.find(s => s.id_proveedor === id);
                            if (supplier) {
                              setNewOrderSupplierName(supplier.nombre);
                              setNewOrderFarmName(supplier.granja);
                              setNewOrderSupplierZone(supplier.zona);
                              setNewOrderProvider(supplier.nombre);
                            } else {
                              setNewOrderSupplierName("");
                              setNewOrderFarmName("");
                              setNewOrderSupplierZone("");
                              setNewOrderProvider("");
                            }
                          }}
                          className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl py-2 px-3 focus:outline-none focus:border-[#971d75] cursor-pointer"
                        >
                          {selectSuppliers.map((s) => (
                            <option key={s.id_proveedor} value={s.id_proveedor}>
                              {s.id_proveedor} — {s.nombre} {s.estado === "Inactivo" ? "(Inactivo)" : ""}
                            </option>
                          ))}
                        </select>
                        {(() => {
                          const sObj = suppliers.find(s => s.id_proveedor === newOrderSupplierId);
                          if (sObj && sObj.estado === "Inactivo") {
                            return (
                              <p className="text-[10px] text-rose-500 mt-0.5">
                                Advertencia: Proveedor inactivo en este pedido.
                              </p>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    );
                  })()}
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Granja Autocompletada
                  </label>
                  <input
                    type="text"
                    value={newOrderFarmName || "Seleccione un proveedor..."}
                    disabled
                    className="w-full bg-slate-950 border border-slate-800 text-slate-400 rounded-xl py-2 px-3 text-xs opacity-75 cursor-not-allowed font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Zona Autocompletada
                  </label>
                  <input
                    type="text"
                    value={newOrderSupplierZone || "Seleccione un proveedor..."}
                    disabled
                    className="w-full bg-slate-950 border border-slate-800 text-slate-400 rounded-xl py-2 px-3 text-xs opacity-75 cursor-not-allowed font-medium"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Transportista
                  </label>
                  <select
                    value={newOrderCarrier}
                    onChange={(e) => setNewOrderCarrier(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl py-2 px-3 focus:outline-none focus:border-[#971d75] cursor-pointer"
                  >
                    {getActiveCarriers().map(c => (
                      <option key={c.id_transportista} value={c.nombre}>
                        {c.nombre}
                      </option>
                    ))}
                    {newOrderCarrier && !getActiveCarriers().some(c => c.nombre === newOrderCarrier) && (
                      <option value={newOrderCarrier}>{newOrderCarrier}</option>
                    )}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Destino</label>
                  <select
                    value={newOrderDestination}
                    onChange={(e) => setNewOrderDestination(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl py-2 px-3 focus:outline-none focus:border-blue-600 cursor-pointer"
                  >
                    <option>Planta Norte</option>
                    <option>Planta Sur</option>
                    <option>Centro Faenado</option>
                  </select>
                </div>
              </div>

              {/* Item Lines */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="font-bold text-xs uppercase text-slate-500 tracking-wider">Productos del Pedido</h4>
                  <button
                    type="button"
                    onClick={() => {
                      const available = productCatalog.filter(
                        p => p.activo && !newOrderLines.some(line => line.productId === p.id_producto || line.name.toLowerCase() === p.producto.toLowerCase())
                      );
                      if (available.length === 0) {
                        alert("Todos los productos activos ya han sido agregados.");
                        return;
                      }
                      const first = available[0];
                      setNewOrderLines([
                        ...newOrderLines,
                        {
                          productId: first.id_producto,
                          name: first.producto,
                          category: "Vivo",
                          requested: 0,
                          jabas: 0,
                          density: 10.0,
                          selectedWeight: first.pesoMin ?? 1.00,
                          unit: "Jabas",
                          price: 1.0
                        }
                      ]);
                    }}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold uppercase tracking-wider rounded-xl flex items-center gap-1.5 cursor-pointer transition-all shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Añadir Línea
                  </button>
                </div>
                
                <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-900/30">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[700px]">
                      <thead className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-800">
                        <tr>
                          <th className="p-3 w-40">Producto</th>
                          <th className="p-3 text-right w-24">Cantidad (Jabas)</th>
                          <th className="p-3 text-right w-28">Densidad</th>
                          <th className="p-3 text-right w-44">Peso Seleccionado</th>
                          <th className="p-3 text-right w-24">Precio Unitario</th>
                          <th className="p-3 text-right w-24">Subtotal</th>
                          <th className="p-3 text-center w-12">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {newOrderLines.map((line, idx) => {
                          const lineProd = productCatalog.find(
                            p => p.id_producto === line.productId || p.producto.toLowerCase() === line.name.toLowerCase()
                          );
                          const hasValidRange = !!(lineProd && lineProd.pesoMin !== undefined && lineProd.pesoMax !== undefined && lineProd.pesoMin > 0 && lineProd.pesoMax >= lineProd.pesoMin);
                          const weightOptions = hasValidRange ? generateWeightOptions(lineProd.pesoMin, lineProd.pesoMax) : [];

                          return (
                            <tr key={idx} className="hover:bg-slate-900/20">
                              <td className="p-3">
                                <select
                                  value={line.productId}
                                  onChange={(e) => {
                                    const prodId = e.target.value;
                                    const prod = productCatalog.find(p => p.id_producto === prodId);
                                    if (prod) {
                                      const updated = [...newOrderLines];
                                      updated[idx].productId = prod.id_producto;
                                      updated[idx].name = prod.producto;
                                      updated[idx].category = "Vivo";
                                      updated[idx].selectedWeight = prod.pesoMin ?? 1.00;
                                      setNewOrderLines(updated);
                                    }
                                  }}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-slate-200 text-xs focus:outline-none focus:border-blue-600 font-semibold"
                                >
                                  {!productCatalog.some(p => p.id_producto === line.productId) && (
                                    <option value={line.productId}>
                                      {line.name} (Legacy/Eliminado)
                                    </option>
                                  )}
                                  {productCatalog.map((prod) => {
                                    const isSelectedInOther = newOrderLines.some((l, lIdx) => lIdx !== idx && l.productId === prod.id_producto);
                                    if (isSelectedInOther) return null;
                                    if (!prod.activo && prod.id_producto !== line.productId) return null;
                                    return (
                                      <option key={prod.id_producto} value={prod.id_producto}>
                                        {prod.producto} {!prod.activo ? "(Inactivo)" : ""}
                                      </option>
                                    );
                                  })}
                                </select>
                              </td>
                              <td className="p-3 text-right">
                                <input
                                  type="number"
                                  min={1}
                                  value={line.jabas}
                                  onChange={(e) => {
                                    const updated = [...newOrderLines];
                                    updated[idx].jabas = parseInt(e.target.value) || 0;
                                    updated[idx].requested = updated[idx].jabas;
                                    setNewOrderLines(updated);
                                  }}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-right text-slate-200 focus:outline-none focus:border-blue-600 font-mono font-bold"
                                />
                              </td>
                              <td className="p-3 text-right">
                                <div className="space-y-1">
                                  <input
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={line.density}
                                    onChange={(e) => {
                                      const updated = [...newOrderLines];
                                      updated[idx].density = parseFloat(e.target.value) || 0;
                                      setNewOrderLines(updated);
                                    }}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-right text-slate-200 focus:outline-none focus:border-blue-600 font-mono"
                                  />
                                  <p className="text-[8px] text-slate-500 text-right leading-tight">
                                    Cantidad de aves por jaba.
                                  </p>
                                </div>
                              </td>
                              <td className="p-3 text-right">
                                <div className="space-y-1 text-left">
                                  <select
                                    disabled={!hasValidRange}
                                    value={line.selectedWeight}
                                    onChange={(e) => {
                                      const updated = [...newOrderLines];
                                      updated[idx].selectedWeight = parseFloat(e.target.value) || (lineProd ? lineProd.pesoMin : 1.00);
                                      setNewOrderLines(updated);
                                    }}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-slate-200 text-xs focus:outline-none focus:border-blue-600 font-mono font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    {weightOptions.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt.toFixed(2)} kg
                                      </option>
                                    ))}
                                    {!weightOptions.includes(line.selectedWeight) && (
                                      <option value={line.selectedWeight}>
                                        {line.selectedWeight.toFixed(2)} kg
                                      </option>
                                    )}
                                  </select>
                                  {hasValidRange ? (
                                    <p className="text-[8px] text-slate-500 leading-tight">
                                      Rango permitido: {lineProd.pesoMin.toFixed(2)} kg – {lineProd.pesoMax.toFixed(2)} kg
                                    </p>
                                  ) : (
                                    <p className="text-[8px] text-red-500 font-medium leading-tight">
                                      Este producto no tiene un rango de peso configurado.
                                    </p>
                                  )}
                                </div>
                              </td>
                              <td className="p-3 text-right">
                                <input
                                  type="number"
                                  step="0.05"
                                  min={0}
                                  value={line.price}
                                  onChange={(e) => {
                                    const updated = [...newOrderLines];
                                    updated[idx].price = parseFloat(e.target.value) || 0;
                                    setNewOrderLines(updated);
                                  }}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-right text-slate-200 focus:outline-none focus:border-blue-600 font-mono"
                                />
                              </td>
                              <td className="p-3 text-right font-bold text-slate-300 font-mono">
                                ${(line.jabas * line.density * line.price).toFixed(2)}
                              </td>
                              <td className="p-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = newOrderLines.filter((_, lIdx) => lIdx !== idx);
                                    setNewOrderLines(updated);
                                  }}
                                  className="text-red-500 hover:text-red-400 p-2 hover:bg-slate-800 rounded-xl transition-all cursor-pointer flex items-center justify-center mx-auto"
                                  title="Eliminar Línea"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        {newOrderLines.length === 0 && (
                          <tr>
                            <td colSpan={7} className="p-6 text-center text-slate-500 italic">
                              No hay productos agregados. Haga clic en "Añadir Línea" para agregar uno.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-3">
              <button
                onClick={() => setShowOrderModal(false)}
                className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-500 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleCreateOrder}
                className="px-6 py-2 bg-blue-600 hover:bg-blue-600/90 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
              >
                Guardar Pedido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================== MODAL: NUEVA ASIGNACION DE UNIDAD ================================== */}
      {showAssignmentModal && (() => {
        const uniqueDriversList = drivers.reduce((acc, current) => {
          if (!acc.some(item => item.name.toLowerCase().trim() === current.name.toLowerCase().trim())) {
            acc.push(current);
          }
          return acc;
        }, [] as DriverAssignment[]);

        const assignedDriverNew = newAssignTruck && newAssignTruck !== "Sin unidad" && newAssignTruck !== "Unidad Libre"
          ? drivers.find(d => d.status === "Activa" && extractTruckPlate(d.truck).toLowerCase().trim() === extractTruckPlate(newAssignTruck).toLowerCase().trim())
          : null;

        const currentUnitObjNew = unidades.find(u => extractTruckPlate(u.id).toLowerCase().trim() === extractTruckPlate(newAssignTruck).toLowerCase().trim());
        const isTruckInMaintNew = currentUnitObjNew?.status === "Mantenimiento" || (currentUnitObjNew && (currentUnitObjNew.id.includes("C-111-MX") || currentUnitObjNew.trailer?.includes("R-002-YY")));

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
            <div className="bg-slate-900 border border-slate-800 w-full max-w-xl rounded-2xl shadow-xl flex flex-col max-h-[90vh] overflow-hidden animate-scaleUp">
              <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-200">Nueva asignación de unidad</h3>
                  <p className="text-xs text-slate-500">Configure la relación operativa entre activos y choferes.</p>
                </div>
                <button
                  onClick={() => setShowAssignmentModal(false)}
                  className="p-1 hover:bg-slate-850 rounded-full text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {assignmentError && (
                  <div className="p-3.5 bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 text-xs flex items-center gap-2.5 animate-fadeIn">
                    <AlertTriangle className="w-4.5 h-4.5 flex-shrink-0" />
                    <span>{assignmentError}</span>
                  </div>
                )}

                {assignedDriverNew && (
                  <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-500 text-xs flex items-center gap-2.5 animate-fadeIn">
                    <AlertTriangle className="w-4.5 h-4.5 flex-shrink-0" />
                    <span>Unidad actualmente asignada a <strong>{assignedDriverNew.name}</strong></span>
                  </div>
                )}

                {isTruckInMaintNew && (
                  <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-500 text-xs flex items-center gap-2.5 animate-fadeIn">
                    <AlertTriangle className="w-4.5 h-4.5 flex-shrink-0" />
                    <span>La unidad seleccionada (camión o carreta) se encuentra en mantenimiento.</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Chofer</label>
                    <select
                      value={drivers.find(d => d.name === newAssignDriver)?.id || ""}
                      onChange={(e) => {
                        const selectedDrv = drivers.find(drv => drv.id === e.target.value);
                        if (selectedDrv) {
                          setNewAssignDriver(selectedDrv.name);
                          setNewAssignCarrier(selectedDrv.carrier);
                        } else {
                          setNewAssignDriver("");
                        }
                      }}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl py-2.5 px-3 focus:outline-none focus:border-blue-600 cursor-pointer"
                    >
                      <option value="">-- Seleccione un chofer --</option>
                      {uniqueDriversList.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.dni})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Transportista
                    </label>
                    <select
                      value={newAssignCarrier}
                      onChange={(e) => setNewAssignCarrier(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl py-2.5 px-3 focus:outline-none focus:border-[#971d75] cursor-pointer"
                    >
                      {carriers.map(c => (
                        <option key={c.id_transportista} value={c.nombre}>
                          {c.nombre}
                        </option>
                      ))}
                      {newAssignCarrier && !carriers.some(c => c.nombre === newAssignCarrier) && (
                        <option value={newAssignCarrier}>{newAssignCarrier}</option>
                      )}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Camión</label>
                    <select
                      value={newAssignTruck}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewAssignTruck(val);
                        const u = unidades.find(unit => unit.id === val);
                        if (u) {
                          setNewAssignTrailer(u.trailer || "Sin carreta");
                        } else {
                          setNewAssignTrailer("Sin carreta");
                        }
                      }}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl py-2.5 px-3 focus:outline-none focus:border-blue-600 cursor-pointer"
                    >
                      <option value="">Seleccionar camión...</option>
                      {unidades.filter(u => {
                        const uPlate = extractTruckPlate(u.id).toLowerCase().trim();
                        const activeTrucksNew = drivers
                          .filter(d => d.status === "Activa")
                          .map(d => extractTruckPlate(d.truck).toLowerCase().trim());
                        const isCurrentlySelected = extractTruckPlate(newAssignTruck).toLowerCase().trim() === uPlate;
                        return !activeTrucksNew.includes(uPlate) || isCurrentlySelected;
                      }).map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Carreta [Autocompletado]</label>
                    <input
                      type="text"
                      readOnly
                      value={newAssignTrailer}
                      className="w-full bg-slate-950/50 border border-slate-800 text-slate-400 rounded-xl py-2.5 px-3 text-xs cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Fecha inicio</label>
                    <input
                      type="date"
                      value={newAssignValidFrom}
                      onChange={(e) => setNewAssignFrom(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Fecha fin</label>
                    <input
                      type="text"
                      placeholder="Indefinido"
                      value={newAssignValidTo}
                      onChange={(e) => setNewAssignTo(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-blue-600 placeholder-slate-500"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <input
                    type="checkbox"
                    id="default_check"
                    checked={newAssignIsDefault}
                    onChange={(e) => setNewAssignIsDefault(e.target.checked)}
                    className="rounded bg-slate-950 border-slate-800 text-blue-600 focus:ring-0 focus:ring-offset-0 cursor-pointer"
                  />
                  <label htmlFor="default_check" className="text-xs font-bold text-slate-400 cursor-pointer">
                    ¿Asignación predeterminada?
                  </label>
                </div>

                {newAssignIsDefault && (
                  <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl flex gap-2.5 items-start">
                    <CheckCircle className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
                    <p className="text-[10px] text-blue-400 leading-relaxed">
                      Esta acción reemplazará la unidad predeterminada anterior del chofer para reportes y despacho automático.
                    </p>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Observaciones</label>
                  <textarea
                    placeholder="Detalla condiciones de entrega..."
                    value={newAssignObs}
                    onChange={(e) => setNewAssignObs(e.target.value)}
                    rows={2}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-blue-600 resize-none placeholder-slate-500"
                  />
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-3">
                <button
                  onClick={() => setShowAssignmentModal(false)}
                  className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-500 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleCreateAssignment}
                  className="px-6 py-2 bg-blue-600 hover:bg-blue-600/90 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
                >
                  Guardar Asignación
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================================== MODAL: REGISTRAR CARGA REAL ================================== */}
      {showCargaRealModal && selectedLoadOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-4xl rounded-2xl shadow-xl flex flex-col max-h-[90vh] overflow-hidden animate-scaleUp">
            <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h3 className="text-lg font-bold text-slate-200">Editar Ruta {selectedLoadOrder.id}</h3>
                <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold uppercase border border-blue-200">
                  {selectedLoadOrder.status}
                </span>
              </div>
              <button
                onClick={() => setShowCargaRealModal(false)}
                className="p-1 hover:bg-slate-850 rounded-full text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {(() => {
                const correspondingRoute = routes.find(r => r.orderId === selectedLoadOrder.id);
                const isRouteCompleted = correspondingRoute?.status === "Completada";

                return (
                  <>
                    {/* Lock Warning Banner */}
                    {isRouteCompleted && (
                      <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex gap-3 items-center text-xs text-red-400 font-extrabold">
                        <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 animate-pulse" />
                        <span>🔒 RUTA COMPLETADA: Esta operación ha sido cerrada y está en modo de SOLO LECTURA. No es posible modificar cantidades, precios ni observaciones.</span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs">
                      <div>
                        <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Pedido</p>
                        <p className="font-bold text-slate-200">{selectedLoadOrder.id}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Chofer</p>
                        <p className="font-bold text-slate-200">{correspondingRoute?.driverName || "Asignado"}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Unidad</p>
                        <p className="font-bold text-slate-200">{correspondingRoute?.truckPlate || "Por asignar"}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Destino</p>
                        <p className="font-bold text-slate-200">{selectedLoadOrder.destination}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Categoría Precio</p>
                        <span className="px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded font-bold font-mono text-[11px] inline-block mt-0.5">
                          Cat {correspondingRoute?.priceCategory ?? 0}
                        </span>
                      </div>
                    </div>

                    <div>
                      <h4 className="font-bold text-xs uppercase text-slate-500 tracking-wider mb-3">Registrar Carga Real</h4>
                      <div className="border border-slate-800 rounded-xl overflow-hidden">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-800">
                            <tr>
                              <th className="p-3">Producto / Ave</th>
                              <th className="p-3 text-right">Programado</th>
                              <th className="p-3 text-right">Carga Real</th>
                              <th className="p-3 text-center">Diferencia</th>
                              <th className="p-3">Unidad</th>
                              <th className="p-3 text-right">Precio kg</th>
                              <th className="p-3 text-right">Monto est.</th>
                              <th className="p-3">Observación</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800">
                            {selectedLoadOrder.products.map((p, idx) => {
                              const rLoad = realLoads[idx] !== undefined ? realLoads[idx] : p.jabas;
                              const diff = rLoad - p.jabas;
                              const price = realPrices[idx] || p.price;
                              return (
                                <tr key={idx} className="hover:bg-slate-850 transition-colors">
                                  <td className="p-3 font-semibold text-slate-300">{p.name}</td>
                                  <td className="p-3 text-right text-slate-500 font-medium">{p.jabas}</td>
                                  <td className="p-3 text-right">
                                    <input
                                      type="number"
                                      disabled={isRouteCompleted}
                                      value={rLoad}
                                      onChange={(e) => {
                                        const val = parseInt(e.target.value) || 0;
                                        setRealLoads({ ...realLoads, [idx]: val });
                                      }}
                                      className={`w-16 bg-slate-950 border rounded px-2 py-1 text-right text-slate-200 ${
                                        isRouteCompleted ? "border-slate-800/40 text-slate-500 cursor-not-allowed bg-slate-900/20" : "border-slate-800 focus:border-blue-500"
                                      }`}
                                    />
                                  </td>
                                  <td className="p-3 text-center">
                                    {diff === 0 ? (
                                      <span className="text-slate-500 font-semibold">0</span>
                                    ) : diff < 0 ? (
                                      <span className="px-2 py-0.5 bg-red-500/10 text-red-400 border border-red-500/20 rounded-full text-[10px] font-bold">
                                        {diff} jabas
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full text-[10px] font-bold">
                                        +{diff} jabas
                                      </span>
                                    )}
                                  </td>
                                  <td className="p-3 text-slate-500">{p.unit}</td>
                                  <td className="p-3 text-right">
                                    <input
                                      type="number"
                                      step="0.05"
                                      disabled={isRouteCompleted || isChofer}
                                      value={price}
                                      onChange={(e) => {
                                        const val = parseFloat(e.target.value) || 0;
                                        setRealPrices({ ...realPrices, [idx]: val });
                                      }}
                                      className={`w-20 bg-slate-950 border rounded px-2 py-1 text-right text-slate-200 ${
                                        (isRouteCompleted || isChofer) ? "border-slate-800/40 text-slate-500 cursor-not-allowed bg-slate-900/20" : "border-slate-800 focus:border-blue-500"
                                      }`}
                                      title={isChofer ? "Los choferes no pueden editar el precio unitario" : "Editar precio unitario"}
                                    />
                                    {isChofer && (
                                      <p className="text-[8px] text-slate-500 mt-0.5 text-right">Rol restringido</p>
                                    )}
                                  </td>
                                  <td className="p-3 text-right font-bold text-slate-300">
                                    ${(rLoad * p.density * price).toFixed(2)}
                                  </td>
                                  <td className="p-3">
                                    <input
                                      type="text"
                                      placeholder="Nota..."
                                      disabled={isRouteCompleted}
                                      value={realObservations[idx] || ""}
                                      onChange={(e) => {
                                        setRealObservations({ ...realObservations, [idx]: e.target.value });
                                      }}
                                      className={`w-full bg-slate-950 border rounded px-2 py-1 text-slate-200 placeholder-slate-500 ${
                                        isRouteCompleted ? "border-slate-800/40 text-slate-500 cursor-not-allowed bg-slate-900/20" : "border-slate-800 focus:border-blue-500"
                                      }`}
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Evidencia de carga section */}
                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
                      <h4 className="font-bold text-xs uppercase text-slate-300 tracking-wider mb-3 flex items-center gap-2">
                        <UploadCloud className="w-4 h-4 text-blue-500" />
                        Evidencia Fotográfica de Carga Real
                      </h4>
                      
                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        <div className="w-full sm:w-48 h-32 rounded-xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-center relative overflow-hidden">
                          {evidencePhotos[selectedLoadOrder.id] ? (
                            <>
                              <img
                                src={evidencePhotos[selectedLoadOrder.id]}
                                alt="Evidencia de Carga"
                                className="w-full h-full object-cover"
                              />
                              {!isRouteCompleted && (
                                <button
                                  onClick={() => {
                                    const updated = { ...evidencePhotos };
                                    delete updated[selectedLoadOrder.id];
                                    setEvidencePhotos(updated);
                                  }}
                                  className="absolute top-2 right-2 p-1 bg-red-600 hover:bg-red-500 text-white rounded-full transition-all cursor-pointer"
                                  title="Eliminar evidencia"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          ) : (
                            <div className="flex flex-col items-center justify-center p-4 text-center">
                              <UploadCloud className="w-8 h-8 text-slate-600 mb-2" />
                              <span className="text-[10px] text-slate-500">Sin evidencia cargada</span>
                            </div>
                          )}
                        </div>

                        <div className="flex-1 space-y-2">
                          <p className="text-xs text-slate-400">
                            Capture o cargue una foto de las jabas cargadas en la carreta antes de iniciar la ruta o al finalizarla en destino.
                          </p>
                          {!isRouteCompleted ? (
                            <div className="flex gap-2">
                              <button
                                onClick={() => {
                                  // Simular captura de cámara con un placeholder de ilustración hermoso
                                  setEvidencePhotos({
                                    ...evidencePhotos,
                                    [selectedLoadOrder.id]: "https://images.unsplash.com/photo-1548550022-c3f9472e3b2e?q=80&w=250&auto=format&fit=crop"
                                  });
                                }}
                                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[10px] font-bold uppercase transition-all flex items-center gap-1 cursor-pointer"
                              >
                                <UploadCloud className="w-3.5 h-3.5" />
                                Captura de Cámara
                              </button>
                              <button
                                onClick={() => {
                                  // Simular carga de archivo
                                  setEvidencePhotos({
                                    ...evidencePhotos,
                                    [selectedLoadOrder.id]: "https://images.unsplash.com/photo-1516467508483-a7212febe31a?q=80&w=250&auto=format&fit=crop"
                                  });
                                }}
                                className="px-3 py-1.5 border border-slate-800 text-slate-300 hover:text-white rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer"
                              >
                                Seleccionar Archivo
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] text-red-400 font-extrabold uppercase bg-red-950/20 px-2 py-1 rounded border border-red-900/30">
                              🔒 Bloqueado por ruta completada
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Total calculations block */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                        <p className="text-[10px] uppercase text-slate-500 font-bold">Total Programado</p>
                        <p className="text-xl font-bold text-slate-300 mt-1">
                          {selectedLoadOrder.products.reduce((acc, p) => acc + p.jabas, 0)}
                        </p>
                      </div>
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                        <p className="text-[10px] uppercase text-slate-500 font-bold">Total Real</p>
                        <p className="text-xl font-bold text-slate-200 mt-1">
                          {selectedLoadOrder.products.reduce((acc, p, idx) => {
                            const l = realLoads[idx] !== undefined ? realLoads[idx] : p.jabas;
                            return acc + l;
                          }, 0)}
                        </p>
                      </div>
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                        <p className="text-[10px] uppercase text-slate-500 font-bold">Diferencia</p>
                        <p className="text-xl font-bold text-amber-600 mt-1">
                          {selectedLoadOrder.products.reduce((acc, p, idx) => {
                            const l = realLoads[idx] !== undefined ? realLoads[idx] : p.jabas;
                            return acc + (l - p.jabas);
                          }, 0)}
                        </p>
                      </div>
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                        <p className="text-[10px] uppercase text-slate-500 font-bold">Monto Estimado</p>
                        <p className="text-xl font-bold text-emerald-600 mt-1">
                          $
                          {selectedLoadOrder.products
                            .reduce((acc, p, idx) => {
                              const l = realLoads[idx] !== undefined ? realLoads[idx] : p.jabas;
                              const pr = realPrices[idx] || p.price;
                              return acc + l * p.density * pr;
                            }, 0)
                            .toFixed(2)}
                        </p>
                      </div>
                    </div>

                    {/* Pending reminder notice */}
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex gap-3 items-center text-xs text-blue-700 font-bold">
                      <CheckCircle className="w-5 h-5 text-blue-600 flex-shrink-0" />
                      <span>La carga real ingresada actualizará automáticamente el saldo pendiente del despacho.</span>
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-3">
              <button
                onClick={() => setShowCargaRealModal(false)}
                className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-500 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
              >
                Cerrar
              </button>
              {(() => {
                const correspondingRoute = routes.find(r => r.orderId === selectedLoadOrder.id);
                const isRouteCompleted = correspondingRoute?.status === "Completada";

                return !isRouteCompleted ? (
                  <button
                    onClick={handleConfirmRealLoad}
                    className="px-6 py-2 bg-blue-600 hover:bg-blue-600/90 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
                  >
                    Confirmar carga real
                  </button>
                ) : (
                  <span className="px-4 py-2 bg-slate-900 border border-slate-800 text-slate-500 rounded-xl text-xs font-extrabold uppercase select-none">
                    Operación Completada (Bloqueado)
                  </span>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ================================== MODAL: SINCRONIZAR CARGA (RUTAS REALES) ================================== */}
      {selectedRouteForLoad && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-5xl rounded-2xl shadow-xl flex flex-col max-h-[95vh] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h3 className="text-lg font-bold text-slate-200">Sincronizar carga {selectedRouteForLoad.id}</h3>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold uppercase border ${
                    selectedRouteForLoad.status === "Completada"
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                      : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                  }`}
                >
                  {selectedRouteForLoad.status}
                </span>
              </div>
              <button
                onClick={() => setSelectedRouteForLoad(null)}
                className="p-1 hover:bg-slate-850 rounded-full text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Warning/Status Bar */}
              {(selectedRouteForLoad.status === "Completada" || selectedRouteForLoad.locked === true) && (
                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex gap-3 items-center text-xs text-red-400 font-extrabold">
                  <AlertOctagon className="w-5 h-5 text-red-500 flex-shrink-0 animate-pulse" />
                  <span>🔒 RUTA COMPLETADA (BLOQUEADA): Esta operación ha sido cerrada y está en modo de SOLO LECTURA. No es posible realizar modificaciones.</span>
                </div>
              )}

              {/* Grid with Read-Only Route Details */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4 bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs">
                <div>
                  <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Ruta</p>
                  <p className="font-bold text-[#971d75] font-mono text-sm">{selectedRouteForLoad.id}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Pedido</p>
                  <p className="font-bold text-slate-300 font-mono text-sm">{selectedRouteForLoad.orderId || "-"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Chofer</p>
                  <p className="font-bold text-slate-300">{selectedRouteForLoad.driverName || "-"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Unidad</p>
                  <p className="font-bold text-slate-300 font-mono">{selectedRouteForLoad.truckPlate || "-"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Punto de Carga</p>
                  <p className="font-bold text-slate-300">{selectedRouteForLoad.loadPoint || "-"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Destino</p>
                  <p className="font-bold text-slate-300">{selectedRouteForLoad.destination || "-"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Categoría Precio</p>
                  <span className="px-2 py-0.5 bg-slate-800 text-slate-300 rounded font-bold font-mono">
                    Cat {selectedRouteForLoad.priceCategory}
                  </span>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500 font-bold mb-1">Estado</p>
                  <p className="font-bold text-amber-400 uppercase">{selectedRouteForLoad.status}</p>
                </div>
              </div>

              {/* Table with editable fields */}
              <div>
                <h4 className="font-bold text-xs uppercase text-slate-500 tracking-wider mb-3">Líneas de Carga Real</h4>
                <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-800">
                      <tr>
                        <th className="p-3">Producto</th>
                        <th className="p-3 text-center">Peso</th>
                        <th className="p-3 text-right">Programado</th>
                        <th className="p-3 text-right">Real Recogido</th>
                        <th className="p-3 text-center">Diferencia</th>
                        <th className="p-3">Unidad</th>
                        <th className="p-3 text-right">Precio kg</th>
                        <th className="p-3 text-right">Monto Estimado</th>
                        <th className="p-3">Observación</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {modalLoadLines.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="p-4 text-center text-slate-500">
                            No hay productos programados para esta ruta.
                          </td>
                        </tr>
                      ) : (
                        modalLoadLines.map((line, idx) => {
                          const isLocked = selectedRouteForLoad.status === "Completada" || selectedRouteForLoad.locked === true;
                          const diff = (line.realJabas || 0) - (line.programmedJabas || 0);
                          const estimatedAmount = (line.realJabas || 0) * (line.density || 1) * (line.priceKg || 0);

                          return (
                            <tr key={idx} className="hover:bg-slate-900/50 transition-colors">
                              <td className="p-3 font-semibold text-slate-300">
                                <div className="flex flex-col">
                                  <span className="text-slate-200 text-xs">
                                    {line.productId || getProductByName(line.productName)?.id_producto || "PROD-???"} — {line.productName}
                                  </span>
                                  {isProductInactive(line.productName) && (
                                    <span className="mt-1 w-max px-1.5 py-0.5 bg-red-500/15 text-red-400 border border-red-500/10 rounded text-[9px] font-extrabold uppercase tracking-wide animate-fadeIn">
                                      Producto inactivo
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="p-3 text-center text-slate-300 font-semibold font-mono text-xs whitespace-nowrap">
                                {line.selectedWeight ? `${line.selectedWeight.toFixed(2)} kg` : "—"}
                              </td>
                              <td className="p-3 text-right text-slate-500 font-medium">{line.programmedJabas}</td>
                              <td className="p-3 text-right">
                                <input
                                  type="number"
                                  disabled={isLocked}
                                  value={line.realJabas ?? ""}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value, 10) || 0;
                                    const updated = [...modalLoadLines];
                                    updated[idx] = { ...line, realJabas: val };
                                    setModalLoadLines(updated);
                                  }}
                                  className={`w-16 bg-slate-950 border rounded px-2 py-1 text-right text-slate-200 ${
                                    isLocked ? "border-slate-800/40 text-slate-500 cursor-not-allowed bg-slate-900/20" : "border-slate-800 focus:border-[#971d75]"
                                  }`}
                                />
                              </td>
                              <td className="p-3 text-center">
                                {diff === 0 ? (
                                  <span className="text-slate-500 font-semibold">0</span>
                                ) : diff < 0 ? (
                                  <span className="px-2 py-0.5 bg-red-500/10 text-red-400 border border-red-500/20 rounded-full text-[10px] font-bold">
                                    {diff}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full text-[10px] font-bold">
                                    +{diff}
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-slate-500">{line.unit || "kg"}</td>
                              <td className="p-3 text-right">
                                <input
                                  type="number"
                                  step="0.05"
                                  disabled={isLocked || isChofer}
                                  value={line.priceKg ?? ""}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value) || 0;
                                    const updated = [...modalLoadLines];
                                    updated[idx] = { ...line, priceKg: val };
                                    setModalLoadLines(updated);
                                  }}
                                  className={`w-20 bg-slate-950 border rounded px-2 py-1 text-right text-slate-200 ${
                                    (isLocked || isChofer) ? "border-slate-800/40 text-slate-500 cursor-not-allowed bg-slate-900/20" : "border-slate-800 focus:border-[#971d75]"
                                  }`}
                                  title={isChofer ? "Los choferes no pueden editar el precio por kg" : "Editar precio por kg"}
                                />
                                {isChofer && (
                                  <p className="text-[8px] text-slate-500 mt-0.5 text-right">Rol restringido</p>
                                )}
                              </td>
                              <td className="p-3 text-right font-bold text-slate-300">
                                S/. {estimatedAmount.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td className="p-3">
                                <input
                                  type="text"
                                  placeholder="Nota..."
                                  disabled={isLocked}
                                  value={line.observation || ""}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const updated = [...modalLoadLines];
                                    updated[idx] = { ...line, observation: val };
                                    setModalLoadLines(updated);
                                  }}
                                  className={`w-full bg-slate-950 border rounded px-2 py-1 text-slate-200 placeholder-slate-500 ${
                                    isLocked ? "border-slate-800/40 text-slate-500 cursor-not-allowed bg-slate-900/20" : "border-slate-800 focus:border-[#971d75]"
                                  }`}
                                />
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Summary Block */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <p className="text-[10px] uppercase text-slate-500 font-bold">Total Programado</p>
                  <p className="text-xl font-bold text-slate-300 mt-1">
                    {modalLoadLines.reduce((acc, line) => acc + (line.programmedJabas || 0), 0)}
                  </p>
                </div>
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <p className="text-[10px] uppercase text-slate-500 font-bold">Total Real</p>
                  <p className="text-xl font-bold text-slate-200 mt-1">
                    {modalLoadLines.reduce((acc, line) => acc + (line.realJabas || 0), 0)}
                  </p>
                </div>
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <p className="text-[10px] uppercase text-slate-500 font-bold">Diferencia Total</p>
                  <p className="text-xl font-bold text-amber-600 mt-1">
                    {modalLoadLines.reduce((acc, line) => acc + ((line.realJabas || 0) - (line.programmedJabas || 0)), 0)}
                  </p>
                </div>
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <p className="text-[10px] uppercase text-slate-500 font-bold">Monto Estimado Total</p>
                  <p className="text-xl font-bold text-emerald-600 mt-1">
                    S/. {modalLoadLines.reduce((acc, line) => acc + ((line.realJabas || 0) * (line.density || 1) * (line.priceKg || 0)), 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="flex gap-2 w-full sm:w-auto">
                <button
                  onClick={() => setSelectedRouteForLoad(null)}
                  className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-400 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer w-full sm:w-auto"
                >
                  Cerrar
                </button>
              </div>

              {!(selectedRouteForLoad.status === "Completada" || selectedRouteForLoad.locked === true) ? (
                <div className="flex flex-wrap gap-2 w-full sm:w-auto justify-end">
                  <button
                    onClick={() => {
                      const updatedRoutes = routes.map((r) => {
                        if (r.id === selectedRouteForLoad.id) {
                          return {
                            ...r,
                            loadLines: modalLoadLines
                          };
                        }
                        return r;
                      });
                      setRoutes(updatedRoutes);
                      localStorage.setItem("aveliza_routes", JSON.stringify(updatedRoutes));
                      alert("Avance guardado exitosamente.");
                      setSelectedRouteForLoad({
                        ...selectedRouteForLoad,
                        loadLines: modalLoadLines
                      });
                    }}
                    className="px-4 py-2 bg-slate-850 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    Guardar avance
                  </button>

                  <button
                    onClick={() => {
                      const nextStatus = selectedRouteForLoad.status === "En Carga" ? "En Movimiento" : "En Carga";
                      const updatedRoutes = routes.map((r) => {
                        if (r.id === selectedRouteForLoad.id) {
                          return {
                            ...r,
                            status: nextStatus as any,
                            loadLines: modalLoadLines
                          };
                        }
                        return r;
                      });
                      setRoutes(updatedRoutes);
                      localStorage.setItem("aveliza_routes", JSON.stringify(updatedRoutes));
                      setSelectedRouteForLoad({
                        ...selectedRouteForLoad,
                        status: nextStatus,
                        loadLines: modalLoadLines
                      });
                      alert(`Carga confirmada. El estado de la ruta ha sido cambiado a "${nextStatus}".`);
                    }}
                    className="px-4 py-2 bg-[#971d75]/10 hover:bg-[#971d75]/20 text-[#971d75] border border-[#971d75]/20 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    Confirmar carga
                  </button>

                  {selectedRouteForLoad.percentComplete < 100 && (
                    <button
                      onClick={() => {
                        const updatedRoutes = routes.map((r) => {
                          if (r.id === selectedRouteForLoad.id) {
                            return {
                              ...r,
                              status: "En Granja" as any,
                              percentComplete: 100,
                              loadLines: modalLoadLines
                            };
                          }
                          return r;
                        });
                        setRoutes(updatedRoutes);
                        localStorage.setItem("aveliza_routes", JSON.stringify(updatedRoutes));
                        setSelectedRouteForLoad({
                          ...selectedRouteForLoad,
                          status: "En Granja",
                          percentComplete: 100,
                          loadLines: modalLoadLines
                        });
                        alert("Llegada a destino marcada (Progreso 100%). La ruta sigue editable hasta que se complete.");
                      }}
                      className="px-4 py-2 bg-blue-600/10 hover:bg-blue-600/20 text-blue-400 border border-blue-500/20 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      Marcar llegada a destino
                    </button>
                  )}

                  <button
                    onClick={() => {
                      const confirmComplete = window.confirm(`¿Confirmar que desea completar la ruta ${selectedRouteForLoad.id}? Esta acción cerrará la edición de la ruta y bloqueará los campos permanentemente.`);
                      if (!confirmComplete) return;

                      const updatedRoutes = routes.map((r) => {
                        if (r.id === selectedRouteForLoad.id) {
                          return {
                            ...r,
                            loadLines: modalLoadLines
                          };
                        }
                        return r;
                      });

                      handleMarkRouteCompleted(selectedRouteForLoad.id, selectedRouteForLoad.orderId, updatedRoutes);
                      setSelectedRouteForLoad(null);
                      alert(`La ruta ${selectedRouteForLoad.id} ha sido completada y bloqueada.`);
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold uppercase transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    Marcar ruta como completada
                  </button>
                </div>
              ) : (
                <span className="px-4 py-2 bg-slate-900 border border-slate-800 text-slate-500 rounded-xl text-xs font-extrabold uppercase select-none">
                  🔒 Operación Cerrada (Solo Lectura)
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================== MODAL: CRUD RUTA ================================== */}
      {showRouteCrudModal && (() => {
        const isLocked = editingRoute && (editingRoute.status === "Completada" || editingRoute.status === "Cancelada" || editingRoute.locked);
        const isStarted = editingRoute && (editingRoute.status !== "Programada" && editingRoute.status !== "Cancelada");
        const isPriceCategoryChanged = editingRoute ? routeFormPriceCategory !== editingRoute.priceCategory : routeFormPriceCategory !== 0;

        const getInputClass = (hasError: boolean) => {
          return `w-full bg-slate-950 border text-slate-200 rounded-xl py-2.5 px-3.5 text-xs focus:outline-none focus:ring-1 focus:ring-[#971d75] disabled:opacity-50 transition-all ${
            hasError ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-800 focus:border-[#971d75]"
          }`;
        };

        const getSelectClass = (hasError: boolean) => {
          return `w-full bg-slate-950 border text-slate-300 text-xs rounded-xl py-2.5 px-3.5 focus:outline-none focus:ring-1 focus:ring-[#971d75] cursor-pointer disabled:opacity-50 transition-all ${
            hasError ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-800 focus:border-[#971d75]"
          }`;
        };

        const validationErrors = getRouteValidationErrors();

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
            <div className="bg-slate-900 border border-slate-800 w-full max-w-4xl rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden animate-scaleUp">
              
              {/* Header */}
              <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-100">
                    {editingRoute ? `Editar Ruta ${editingRoute.id}` : "Asignar Ruta"}
                  </h3>
                  {editingRoute && (
                    <span className={`px-2.5 py-0.5 text-[9px] font-extrabold rounded-full uppercase tracking-wider border ${
                      editingRoute.status === "Completada"
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        : editingRoute.status === "Cancelada"
                        ? "bg-red-500/10 text-red-400 border-red-500/20"
                        : editingRoute.status === "En Movimiento"
                        ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                        : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                    }`}>
                      {editingRoute.status}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => {
                    setShowRouteCrudModal(false);
                    setEditingRoute(null);
                  }}
                  className="p-1 hover:bg-slate-850 rounded-full text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                
                {/* Solamente lectura banner */}
                {isLocked && (
                  <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl flex gap-3 items-center text-xs text-amber-400 font-extrabold">
                    <Lock className="w-5 h-5 text-amber-500 flex-shrink-0 animate-pulse" />
                    <span>🔒 RUTA BLOQUEADA: Los datos quedan bloqueados para edición debido a que la ruta está completada o cancelada.</span>
                  </div>
                )}

                {/* Sección 1: Información General de la Ruta */}
                <div className="space-y-4">
                  <h4 className="text-xs font-extrabold uppercase text-[#971d75] tracking-wider">
                    Información de Ruta y Recursos
                  </h4>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Pedido Asociado */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Pedido Asociado
                      </label>
                      <select
                        disabled={isLocked || isStarted}
                        value={routeFormOrderId}
                        onChange={(e) => {
                          const selectedId = e.target.value;
                          setRouteFormOrderId(selectedId);
                          const foundOrder = orders.find(o => o.id === selectedId);
                          if (foundOrder) {
                            setRouteFormLoadPoint(foundOrder.provider || "");
                            setRouteFormDestination(foundOrder.destination || "");
                            
                            const loadLines: RouteLoadLine[] = (foundOrder.products || []).map((p) => {
                              const alreadyAssigned = getAlreadyAssignedBeforeCurrentRoute(p.name, foundOrder.id, editingRoute?.id);
                              const pending = getPendingJabasBeforeCurrentRoute(p.name, foundOrder.id, editingRoute?.id);
                              const masterProd = getProductByName(p.name);
                              const productId = p.productId || masterProd?.id_producto || "";

                              return {
                                productId: productId,
                                productName: p.name,
                                category: p.category || "General",
                                requestedJabas: p.jabas,
                                alreadyAssignedBeforeRoute: alreadyAssigned,
                                pendingBeforeRoute: pending,
                                programmedJabas: pending,
                                realJabas: pending,
                                unit: p.unit || "Jabas",
                                density: p.density || 0.85,
                                priceKg: p.price || 0,
                                selectedWeight: p.selectedWeight ?? masterProd?.pesoMin ?? 1.00,
                              };
                            });
                            setRouteFormLoadLines(loadLines);
                          } else {
                            setRouteFormLoadLines([]);
                          }
                        }}
                        className={getSelectClass(showValidationTriggered && !routeFormOrderId)}
                      >
                        <option value="">Sin pedido asociado</option>
                        {orders.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.id} - {o.provider} ({o.destination})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Chofer */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Chofer
                      </label>
                      <select
                        disabled={isLocked || isStarted}
                        value={routeFormDriverName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRouteFormDriverName(val);
                          const assignment = drivers.find(d => d.name === val && d.status === "Activa");
                          if (assignment) {
                            setRouteFormTruckPlate(assignment.truck || "Sin placa");
                            setRouteFormTrailerPlate(assignment.trailer || "Sin acoplado");
                          } else {
                            setRouteFormTruckPlate("");
                            setRouteFormTrailerPlate("");
                          }
                        }}
                        className={getSelectClass(showValidationTriggered && (!routeFormDriverName.trim() || routeFormDriverName === "Sin asignar"))}
                      >
                        <option value="">-- Seleccionar Chofer --</option>
                        {routeFormDriverName && !drivers.some(d => d.name === routeFormDriverName && d.status === "Activa") && (
                          <option value={routeFormDriverName}>
                            {routeFormDriverName} (Asignación anterior / Inactiva)
                          </option>
                        )}
                        {drivers.filter(d => d.status === "Activa").map((d) => (
                          <option key={d.id} value={d.name}>
                            {d.name} ({d.dni})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Categoría Precio */}
                    <div className="space-y-1.5 flex-1 min-w-[140px]">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Categoría Precio
                      </label>
                      <select
                        disabled={isLocked || isStarted || (!isAdmin && !isProgramador)}
                        value={routeFormPriceCategory}
                        onChange={(e) => setRouteFormPriceCategory(Number(e.target.value) as PriceCategory)}
                        className="w-full min-w-[140px] bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-xl py-2.5 px-3.5 focus:outline-none focus:ring-1 focus:ring-[#971d75] disabled:opacity-50 transition-all cursor-pointer font-bold"
                      >
                        <option value={0}>Categoría 0 (Defecto)</option>
                        <option value={1}>Categoría 1</option>
                        <option value={2}>Categoría 2</option>
                        <option value={3}>Categoría 3</option>
                        <option value={4}>Categoría 4</option>
                      </select>
                      <p className="text-[10px] text-slate-500 leading-relaxed mt-1">
                        ℹ️ Cambiar la categoría precio no altera registros ya cerrados.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Camión */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Unidad / Camión [Autocompletado]
                      </label>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={routeFormTruckPlate}
                        placeholder="Autocompletado desde chofer"
                        className="w-full bg-slate-950/50 border border-slate-800 text-slate-400 rounded-xl py-2.5 px-3.5 text-xs cursor-not-allowed"
                      />
                    </div>

                    {/* Carreta */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Carreta [Autocompletado]
                      </label>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={routeFormTrailerPlate}
                        placeholder="Autocompletado desde chofer"
                        className="w-full bg-slate-950/50 border border-slate-800 text-slate-400 rounded-xl py-2.5 px-3.5 text-xs cursor-not-allowed"
                      />
                    </div>

                    {/* ETA */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        ETA (Hora Estimada de Llegada)
                      </label>
                      <input
                        type="text"
                        disabled={isLocked || isStarted}
                        value={routeFormEta}
                        onChange={(e) => setRouteFormEta(e.target.value)}
                        placeholder="Ej. 16:45"
                        className={getInputClass(false)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Fecha Salida */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Fecha Salida
                      </label>
                      <input
                        type="date"
                        disabled={isLocked || isStarted}
                        value={routeFormDepartureDate}
                        onChange={(e) => setRouteFormDepartureDate(e.target.value)}
                        className={getInputClass(false)}
                      />
                    </div>

                    {/* Hora Salida */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Hora Salida
                      </label>
                      <input
                        type="time"
                        disabled={isLocked || isStarted}
                        value={routeFormDepartureTime}
                        onChange={(e) => setRouteFormDepartureTime(e.target.value)}
                        className={getInputClass(false)}
                      />
                    </div>
                  </div>
                </div>

                {/* Sección 2: Origen, carga y destino */}
                <div className="space-y-4 pt-4 border-t border-slate-800">
                  <h4 className="text-xs font-extrabold uppercase text-[#971d75] tracking-wider">
                    Puntos de Carga, Origen y Destino
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {/* Origen Administrativo */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Origen Administrativo
                      </label>
                      <input
                        type="text"
                        disabled={isLocked || isStarted}
                        value={routeFormOrigin}
                        onChange={(e) => setRouteFormOrigin(e.target.value)}
                        placeholder="Planta Lurín"
                        className={getInputClass(false)}
                      />
                    </div>

                    {/* Punto de Carga */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Punto de Carga / Granja
                      </label>
                      <input
                        type="text"
                        disabled={isLocked || isStarted}
                        value={routeFormLoadPoint}
                        onChange={(e) => setRouteFormLoadPoint(e.target.value)}
                        placeholder="Punto de carga"
                        className={getInputClass(showValidationTriggered && !routeFormLoadPoint.trim())}
                      />
                    </div>

                    {/* Destino */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Destino
                      </label>
                      <input
                        type="text"
                        disabled={isLocked || isStarted}
                        value={routeFormDestination}
                        onChange={(e) => setRouteFormDestination(e.target.value)}
                        placeholder="Destino"
                        className={getInputClass(showValidationTriggered && !routeFormDestination.trim())}
                      />
                    </div>

                    {/* Distancia estimada */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Distancia Estimada (Km)
                      </label>
                      <input
                        type="number"
                        min={0}
                        disabled={isLocked}
                        value={routeFormDistanceKm}
                        onChange={(e) => setRouteFormDistanceKm(Math.max(0, parseInt(e.target.value) || 0))}
                        placeholder="100"
                        className={getInputClass(false)}
                      />
                    </div>
                  </div>

                  {/* Observaciones */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Observaciones o Indicaciones Especiales
                    </label>
                    <textarea
                      disabled={isLocked}
                      value={routeFormObservations}
                      onChange={(e) => setRouteFormObservations(e.target.value)}
                      rows={2}
                      placeholder="Escriba indicaciones para el conductor, observaciones especiales..."
                      className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] disabled:opacity-50 resize-none"
                    />
                  </div>
                </div>

                {/* Sección 3: Carga Programada */}
                <div className="space-y-4 pt-4 border-t border-slate-800">
                  <div className="flex justify-between items-center">
                    <h4 className="text-xs font-extrabold uppercase text-[#971d75] tracking-wider">
                      Carga Programada (Productos del Pedido)
                    </h4>
                    {!isLocked && !isStarted && (() => {
                      const associatedOrder = orders.find(o => o.id === routeFormOrderId);
                      const orderProductsNotInRoute = associatedOrder
                        ? associatedOrder.products.filter(p => !routeFormLoadLines.some(l => l.productName === p.name))
                        : [];
                      
                      if (routeFormOrderId) {
                        if (orderProductsNotInRoute.length > 0) {
                          return (
                            <div className="flex items-center gap-2">
                              <select
                                onChange={(e) => {
                                  const prodName = e.target.value;
                                  if (!prodName) return;
                                  const p = associatedOrder?.products.find(prod => prod.name === prodName);
                                  if (p) {
                                    const alreadyAssigned = getAlreadyAssignedBeforeCurrentRoute(p.name, routeFormOrderId, editingRoute?.id);
                                    const pending = getPendingJabasBeforeCurrentRoute(p.name, routeFormOrderId, editingRoute?.id);
                                    const masterProd = getProductByName(p.name);
                                    const productId = p.productId || masterProd?.id_producto || "";

                                    const newLine: RouteLoadLine = {
                                      productId: productId,
                                      productName: p.name,
                                      category: p.category || "General",
                                      requestedJabas: p.jabas,
                                      alreadyAssignedBeforeRoute: alreadyAssigned,
                                      pendingBeforeRoute: pending,
                                      programmedJabas: pending,
                                      realJabas: pending,
                                      unit: p.unit || "Jabas",
                                      density: p.density || 0.85,
                                      priceKg: p.price || 0,
                                      selectedWeight: p.selectedWeight ?? masterProd?.pesoMin ?? 1.00,
                                    };
                                    setRouteFormLoadLines([...routeFormLoadLines, newLine]);
                                  }
                                  e.target.value = ""; // reset
                                }}
                                className="bg-slate-850 border border-slate-700 text-slate-300 text-[10px] rounded-lg px-2.5 py-1 focus:outline-none focus:border-[#971d75] cursor-pointer"
                              >
                                <option value="">+ Agregar de pedido...</option>
                                {orderProductsNotInRoute.map((p) => (
                                  <option key={p.name} value={p.name}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        } else {
                          return null;
                        }
                      } else {
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              const newLine: RouteLoadLine = {
                                productName: "Nuevo Producto",
                                category: "Pollo",
                                requestedJabas: 0,
                                alreadyAssignedBeforeRoute: 0,
                                pendingBeforeRoute: 100,
                                programmedJabas: 10,
                                realJabas: 10,
                                unit: "Jabas",
                                density: 0.85,
                                priceKg: 1.0,
                              };
                              setRouteFormLoadLines([...routeFormLoadLines, newLine]);
                            }}
                            className="px-2.5 py-1 text-[10px] font-bold uppercase text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-all cursor-pointer flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" /> Añadir Producto
                          </button>
                        );
                      }
                    })()}
                  </div>

                  {routeFormLoadLines.length === 0 ? (
                    <div className="text-center p-8 bg-slate-950 border border-slate-850 rounded-xl text-slate-500 text-xs">
                      No hay productos asociados a esta ruta. Por favor vincule un pedido de compra o agregue productos manualmente.
                    </div>
                  ) : (
                    <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950 text-xs">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-950 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-800">
                          <tr>
                            <th className="p-3">Producto / Ave</th>
                            <th className="p-3 text-center">Peso</th>
                            <th className="p-3 text-center">Pedido original</th>
                            <th className="p-3 text-center">Ya programado</th>
                            <th className="p-3 text-center">Pendiente antes ruta</th>
                            <th className="p-3 text-center">Carga programada (Jabas)</th>
                            <th className="p-3 text-center">Carga Real</th>
                            <th className="p-3 text-center">Precio Kg</th>
                            <th className="p-3 text-center">Estado</th>
                            <th className="p-3 text-center">Acción</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-850">
                          {routeFormLoadLines.map((line, idx) => {
                            const pending = getPendingJabasBeforeCurrentRoute(line.productName, routeFormOrderId, editingRoute?.id);
                            // Only validate order products
                            const isOrderProduct = routeFormOrderId && orders.find((o) => o.id === routeFormOrderId)?.products?.some((p) => p.name === line.productName);
                            const lineHasError = isOrderProduct && line.programmedJabas > pending;

                            return (
                              <tr key={idx} className="hover:bg-slate-900/50 transition-colors">
                                <td className="p-3">
                                  <div className="font-semibold text-slate-200 text-xs flex flex-wrap items-center gap-1.5">
                                    {line.productName}
                                    {isProductInactive(line.productName) && (
                                      <span className="px-1.5 py-0.5 bg-red-500/15 text-red-400 border border-red-500/10 rounded text-[9px] font-extrabold uppercase tracking-wide">
                                        Producto inactivo
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                    {line.productId || getProductByName(line.productName)?.id_producto || "PROD-???"}
                                  </div>
                                </td>
                                <td className="p-3 text-center text-slate-300 font-semibold font-mono text-xs">
                                  {line.selectedWeight ? `${line.selectedWeight.toFixed(2)} kg` : "—"}
                                </td>
                                <td className="p-3 text-center text-slate-400 font-mono text-xs">
                                  {line.requestedJabas} {line.unit}
                                </td>
                                <td className="p-3 text-center text-slate-500 font-mono text-xs">
                                  {line.alreadyAssignedBeforeRoute} {line.unit}
                                </td>
                                <td className="p-3 text-center text-pink-400/90 font-bold font-mono text-xs">
                                  {pending} {line.unit}
                                </td>
                                <td className="p-3 text-center">
                                  <input
                                    type="number"
                                    min={0}
                                    disabled={isLocked || isStarted}
                                    value={line.programmedJabas}
                                    onChange={(e) => {
                                      const val = parseInt(e.target.value) || 0;
                                      const updated = [...routeFormLoadLines];
                                      updated[idx] = {
                                        ...line,
                                        programmedJabas: val,
                                        realJabas: editingRoute ? line.realJabas : val
                                      };
                                      setRouteFormLoadLines(updated);
                                    }}
                                    className={`w-20 bg-slate-900 border rounded-lg px-2 py-1 text-center font-bold text-slate-100 focus:outline-none focus:ring-1 ${
                                      lineHasError ? "border-red-500 focus:ring-red-500 text-red-400" : "border-slate-800 focus:ring-[#971d75]"
                                    }`}
                                  />
                                </td>
                                <td className="p-3 text-center font-mono text-slate-400 text-xs">
                                  {line.realJabas} {line.unit}
                                </td>
                                <td className="p-3 text-center">
                                  <input
                                    type="number"
                                    step="0.05"
                                    min={0}
                                    disabled={isLocked || (!isAdmin && !isProgramador)}
                                    value={line.priceKg}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0;
                                      const updated = [...routeFormLoadLines];
                                      updated[idx] = { ...line, priceKg: val };
                                      setRouteFormLoadLines(updated);
                                    }}
                                    className="w-16 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-center text-slate-200 font-mono focus:outline-none focus:border-[#971d75] disabled:opacity-50 disabled:bg-transparent disabled:border-transparent"
                                  />
                                </td>
                                <td className="p-3 text-center">
                                  <span className={`px-2 py-0.5 text-[9px] font-bold rounded-md uppercase tracking-wider ${
                                    line.programmedJabas === 0
                                      ? "bg-slate-800 text-slate-400"
                                      : lineHasError
                                      ? "bg-red-500/10 text-red-400"
                                      : line.programmedJabas === pending
                                      ? "bg-emerald-500/10 text-emerald-400"
                                      : "bg-amber-500/10 text-amber-400"
                                  }`}>
                                    {line.programmedJabas === 0 ? "Sin carga" : lineHasError ? "Excede" : line.programmedJabas === pending ? "Completo" : "Parcial"}
                                  </span>
                                </td>
                                <td className="p-3 text-center">
                                  <button
                                    type="button"
                                    disabled={isLocked || isStarted}
                                    onClick={() => {
                                      setRouteFormLoadLines(routeFormLoadLines.filter((_, i) => i !== idx));
                                    }}
                                    className="text-red-500 hover:text-red-400 p-1 cursor-pointer disabled:opacity-30"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Mostrar errores de validación si corresponde */}
                {showValidationTriggered && validationErrors.length > 0 && (
                  <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl space-y-1.5 text-xs text-red-400 font-medium animate-fadeIn">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="w-4 h-4 text-red-500" />
                      <span>No se puede guardar la ruta. Corrija los siguientes campos:</span>
                    </div>
                    <ul className="list-disc pl-5 space-y-1 text-[11px] text-red-400/90">
                      {validationErrors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-between items-center">
                <div>
                  {editingRoute && editingRoute.status === "Programada" && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          handleCancelRoute(editingRoute.id);
                          setShowRouteCrudModal(false);
                        }}
                        className="px-4 py-2 bg-red-600/10 hover:bg-red-600 text-red-500 hover:text-white border border-red-500/20 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        Cancelar Ruta
                      </button>
                      <button
                        onClick={() => {
                          handleDeleteRoute(editingRoute.id);
                          setShowRouteCrudModal(false);
                        }}
                        className="px-4 py-2 bg-red-600/10 hover:bg-red-600 text-red-500 hover:text-white border border-red-500/20 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <Trash2 className="w-4 h-4" /> Eliminar
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setShowRouteCrudModal(false);
                      setEditingRoute(null);
                    }}
                    className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-500 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
                  >
                    {editingRoute ? "Cerrar" : "Cancelar"}
                  </button>
                  {!editingRoute && (
                    <button
                      onClick={handleSaveRoute}
                      className="px-6 py-2 bg-[#971d75] hover:bg-[#801862] text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
                    >
                      Guardar Ruta
                    </button>
                  )}
                  {editingRoute && editingRoute.status === "Programada" && (
                    <>
                      <button
                        onClick={handleSaveRoute}
                        className="px-6 py-2 bg-[#971d75] hover:bg-[#801862] text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
                      >
                        Guardar Cambios
                      </button>
                      <button
                        onClick={() => {
                          handleStartRoute(editingRoute.id);
                          setShowRouteCrudModal(false);
                        }}
                        className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
                      >
                        Iniciar Ruta
                      </button>
                    </>
                  )}
                  {editingRoute && isStarted && !isLocked && (
                    <button
                      onClick={handleSaveRoute}
                      className="px-6 py-2 bg-[#971d75] hover:bg-[#801862] text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
                    >
                      Guardar Cambios Limitados
                    </button>
                  )}
                </div>
              </div>

            </div>
          </div>
        );
      })()}

      {/* ================================== MODAL: CONFIRMACIÓN ELIMINAR RUTA ================================== */}
      {showDeleteRouteModal && routeToDeleteObj && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-scaleUp">
            
            {/* Header */}
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Trash2 className={`w-5 h-5 ${deleteRouteError ? "text-amber-500" : "text-red-500"}`} />
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-200">
                  {deleteRouteError ? "Ruta no se puede eliminar" : "Eliminar ruta programada"}
                </h3>
              </div>
              <button
                onClick={() => {
                  setShowDeleteRouteModal(false);
                  setRouteToDeleteObj(null);
                  setDeleteRouteError(null);
                }}
                className="p-1 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4">
              {deleteRouteError ? (
                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex gap-3 items-center text-xs text-red-400 font-extrabold">
                  <AlertOctagon className="w-5 h-5 text-red-500 flex-shrink-0 animate-pulse" />
                  <span>{deleteRouteError}</span>
                </div>
              ) : (
                <p className="text-xs text-slate-400 leading-relaxed font-semibold">
                  Esta acción eliminará la ruta seleccionada y devolverá la carga programada al saldo pendiente del pedido. No se puede deshacer.
                </p>
              )}

              {/* Resumen */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2.5 text-xs">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-800/60 pb-1.5 mb-2">
                  Resumen de la ruta
                </p>
                <div className="grid grid-cols-2 gap-y-2.5 gap-x-4">
                  <div>
                    <span className="text-slate-500 text-[9px] uppercase font-bold block">Ruta</span>
                    <span className="font-mono font-bold text-slate-200">{routeToDeleteObj.id}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[9px] uppercase font-bold block">Pedido</span>
                    <span className="font-mono font-bold text-slate-200">{routeToDeleteObj.orderId || "-"}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500 text-[9px] uppercase font-bold block">Chofer</span>
                    <span className="font-bold text-slate-200">{routeToDeleteObj.driverName || "-"}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[9px] uppercase font-bold block">Carga programada total</span>
                    <span className="font-bold text-slate-200">{getRouteTotalProgrammed(routeToDeleteObj)} Jabas</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[9px] uppercase font-bold block">Categoría Precio</span>
                    <span className="px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded font-bold font-mono text-[9px] inline-block mt-0.5">
                      Cat {routeToDeleteObj.priceCategory}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[9px] uppercase font-bold block">Estado</span>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border inline-block mt-0.5 ${
                      routeToDeleteObj.status === "Programada"
                        ? "bg-blue-500/10 text-blue-400 border-blue-500/20"
                        : routeToDeleteObj.status === "Completada"
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        : routeToDeleteObj.status === "Cancelada"
                        ? "bg-red-500/10 text-red-400 border-red-500/20"
                        : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                    }`}>
                      {routeToDeleteObj.status}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-950 border-t border-slate-800 flex justify-end gap-3">
              {deleteRouteError ? (
                <button
                  onClick={() => {
                    setShowDeleteRouteModal(false);
                    setRouteToDeleteObj(null);
                    setDeleteRouteError(null);
                  }}
                  className="px-5 py-2 bg-slate-850 hover:bg-slate-800 text-slate-300 hover:text-slate-100 border border-slate-800 hover:border-slate-700 rounded-xl text-xs font-bold uppercase transition-colors cursor-pointer"
                >
                  Entendido
                </button>
              ) : (
                <>
                  <button
                    onClick={() => {
                      setShowDeleteRouteModal(false);
                      setRouteToDeleteObj(null);
                      setDeleteRouteError(null);
                    }}
                    className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-400 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={() => confirmDeleteRoute(routeToDeleteObj.id)}
                    className="px-5 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 hover:text-red-300 border border-red-500/30 hover:border-red-500/40 rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
                  >
                    Eliminar ruta
                  </button>
                </>
              )}
            </div>

          </div>
        </div>
      )}
      {/* ================================== MODAL: AGREGAR / EDITAR PRODUCTO ================================== */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-scaleUp">
            
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-200">
                  {!isAdmin ? "Detalle del Producto" : editingProduct ? "Editar Producto" : "Agregar Producto"}
                </h3>
                <p className="text-xs text-slate-500">
                  {!isAdmin ? "Visualice los detalles del producto avícola." : "Configure los detalles del producto avícola."}
                </p>
              </div>
              <button
                onClick={() => {
                  setShowProductModal(false);
                  setEditingProduct(null);
                }}
                className="p-1 hover:bg-slate-850 rounded-full text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 overflow-y-auto max-h-[70vh]">
              {isAdmin && productFormError && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex gap-2 items-center text-xs text-red-400 font-semibold animate-pulse">
                  <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
                  <span>{productFormError}</span>
                </div>
              )}

              {/* ID Producto (Read-only) */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  ID Producto {!editingProduct && "(Generado automáticamente)"}
                </label>
                <input
                  type="text"
                  disabled
                  value={productFormId}
                  className="w-full bg-slate-950/55 border border-slate-850 text-slate-500 rounded-xl py-2 px-3 text-xs focus:outline-none font-mono font-bold"
                />
              </div>

              {/* Nombre (Producto) */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Nombre del Producto / Ave {isAdmin && <span className="text-red-500 font-bold">*</span>}
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={productFormName}
                  onChange={(e) => setProductFormName(e.target.value)}
                  placeholder="Ej. Pollo Macho, Brasa..."
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600 font-semibold disabled:opacity-65"
                />
              </div>

              {/* Descripción */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Descripción {isAdmin && <span className="text-red-500 font-bold">*</span>}
                </label>
                <textarea
                  disabled={!isAdmin}
                  value={productFormDescription}
                  onChange={(e) => setProductFormDescription(e.target.value)}
                  placeholder="Escriba una descripción de la categoría comercial o destino del producto..."
                  rows={3}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600 resize-none font-medium disabled:opacity-65"
                />
              </div>

              {/* Rango de Peso */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Peso mínimo (kg) {isAdmin && <span className="text-red-500 font-bold">*</span>}
                  </label>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    min="0.01"
                    step="0.01"
                    value={productFormPesoMin}
                    onChange={(e) => setProductFormPesoMin(e.target.value)}
                    placeholder="Ej. 2.60"
                    className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600 font-semibold disabled:opacity-65"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Peso máximo (kg) {isAdmin && <span className="text-red-500 font-bold">*</span>}
                  </label>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    min="0.01"
                    step="0.01"
                    value={productFormPesoMax}
                    onChange={(e) => setProductFormPesoMax(e.target.value)}
                    placeholder="Ej. 3.00"
                    className="w-full bg-slate-950 border border-slate-800 text-slate-200 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-[#971d75] placeholder-slate-600 font-semibold disabled:opacity-65"
                  />
                </div>
              </div>

              {/* Estado Activo */}
              <div className="bg-slate-950/40 p-4 rounded-xl border border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-xs font-bold text-slate-300 block">Producto Activo</label>
                    <p className="text-[10px] text-slate-500">
                      Los productos inactivos no aparecerán en las nuevas solicitudes o pedidos.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={productFormActive}
                    onChange={(e) => setProductFormActive(e.target.checked)}
                    className="w-4.5 h-4.5 rounded text-[#971d75] focus:ring-[#971d75] bg-slate-950 border-slate-800 cursor-pointer disabled:opacity-50"
                  />
                </div>
                {editingProduct && isProductUsed(editingProduct.id_producto) && (
                  <div className="pt-2 border-t border-slate-850/80 text-[10px] text-slate-500 font-medium">
                    * Nota: Este producto está en uso en pedidos o rutas históricas. {isAdmin && "Si decide desactivarlo, se mantendrá en dichos registros pero no estará seleccionable para futuros pedidos."}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowProductModal(false);
                  setEditingProduct(null);
                }}
                className="px-4 py-2 border border-slate-800 hover:bg-slate-850 text-slate-400 hover:text-slate-200 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer"
              >
                {isAdmin ? "Cancelar" : "Cerrar"}
              </button>
              {isAdmin && (
                <button
                  onClick={handleSaveProduct}
                  className="px-6 py-2 bg-[#971d75] hover:bg-[#76005a] text-white rounded-xl text-xs font-bold uppercase transition-all shadow-sm cursor-pointer"
                >
                  {editingProduct ? "Guardar Cambios" : "Guardar Producto"}
                </button>
              )}
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
