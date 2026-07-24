import { ProductMaster, ProductLine } from "../types";

export function normalizeProductCatalog(raw: any[]): ProductMaster[] {
  const result: ProductMaster[] = [];
  const initialWeights: { [key: string]: { min: number; max: number } } = {
    "pollo hembra": { min: 2.6, max: 3.0 },
    "pollo macho": { min: 2.7, max: 3.1 },
    doble: { min: 2.8, max: 3.2 },
    roja: { min: 2.4, max: 2.9 },
    brasa: { min: 1.8, max: 2.3 },
    "brasa hembra": { min: 1.7, max: 2.2 },
    "brasa macho": { min: 1.9, max: 2.4 },
    gallina: { min: 2.2, max: 2.8 },
    gallo: { min: 2.8, max: 3.5 },
  };

  if (Array.isArray(raw)) {
    raw.forEach((p) => {
      if (p && p.producto) {
        if (!result.some((existing) => existing.producto.toLowerCase() === p.producto.toLowerCase())) {
          const key = p.producto.toLowerCase().trim();
          const defaultRange = initialWeights[key] || { min: 1.0, max: 5.0 };
          const minVal = p.pesoMin !== undefined ? Number(p.pesoMin) : defaultRange.min;
          const maxVal = p.pesoMax !== undefined ? Number(p.pesoMax) : defaultRange.max;
          result.push({
            id_producto: p.id_producto || `PROD-${String(result.length + 1).padStart(3, "0")}`,
            producto: p.producto,
            descripcion: p.descripcion || `Descripción de ${p.producto}`,
            pesoMin: isNaN(minVal) ? defaultRange.min : minVal,
            pesoMax: isNaN(maxVal) ? defaultRange.max : maxVal,
            activo: p.activo !== undefined ? p.activo : true,
          });
        }
      }
    });
  }

  const standardMain = [
    { name: "Pollo Hembra", desc: "Ave viva de sexo hembra destinada a traslado and procesamiento." },
    { name: "Pollo Macho", desc: "Ave viva de sexo macho destinada a traslado and procesamiento." },
    { name: "Doble", desc: "Producto avícola clasificado comercialmente como doble." },
    { name: "Roja", desc: "Producto avícola de categoría roja." },
    { name: "Brasa", desc: "Ave destinada a la categoría comercial brasa." },
    { name: "Brasa Hembra", desc: "Ave hembra destinada a la categoría comercial brasa." },
    { name: "Brasa Macho", desc: "Ave macho destinada a la categoría comercial brasa." },
  ];

  standardMain.forEach((std) => {
    const exists = result.some((p) => p.producto.toLowerCase() === std.name.toLowerCase());
    if (!exists) {
      const key = std.name.toLowerCase().trim();
      const defaultRange = initialWeights[key] || { min: 1.0, max: 5.0 };
      result.push({
        id_producto: `PROD-${String(result.length + 1).padStart(3, "0")}`,
        producto: std.name,
        descripcion: std.desc,
        pesoMin: defaultRange.min,
        pesoMax: defaultRange.max,
        activo: true,
      });
    }
  });

  const legacyItems = [
    { name: "Gallina", code: "LEGACY-001", desc: "Producto legacy inactivo de tipo Gallina" },
    { name: "Gallo", code: "LEGACY-002", desc: "Producto legacy inactivo de tipo Gallo" },
  ];

  legacyItems.forEach((item) => {
    const exists = result.some((p) => p.producto.toLowerCase() === item.name.toLowerCase());
    if (!exists) {
      const key = item.name.toLowerCase().trim();
      const defaultRange = initialWeights[key] || { min: 1.0, max: 5.0 };
      result.push({
        id_producto: item.code,
        producto: item.name,
        descripcion: item.desc,
        pesoMin: defaultRange.min,
        pesoMax: defaultRange.max,
        activo: false,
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
      selectedWeight: 1.0,
      selectedWeightMin: 1.0,
      selectedWeightMax: 1.0,
      unit: "Jabas",
      price: 1.0,
    };
  }

  const name = line.name || line.productName || "Desconocido";
  const found = productCatalog.find((p) => p.producto.toLowerCase() === name.toLowerCase());

  let productId = line.productId || line.id_producto || "";
  if (!productId) {
    if (found) {
      productId = found.id_producto;
    } else {
      productId = `LEGACY-${String(Math.random()).slice(2, 5)}`;
    }
  }

  let selectedWeightMin: number;
  let selectedWeightMax: number;

  if (typeof line.selectedWeightMin === "number" && typeof line.selectedWeightMax === "number") {
    selectedWeightMin = line.selectedWeightMin;
    selectedWeightMax = line.selectedWeightMax;
  } else if (typeof line.selectedWeight === "number") {
    selectedWeightMin = line.selectedWeight;
    selectedWeightMax = line.selectedWeight;
  } else if (found) {
    selectedWeightMin = found.pesoMin;
    selectedWeightMax = found.pesoMax;
  } else {
    selectedWeightMin = 1.0;
    selectedWeightMax = 1.0;
  }

  const selectedWeight =
    typeof line.selectedWeight === "number" ? line.selectedWeight : selectedWeightMin;

  return {
    productId: productId,
    name: name,
    category: line.category || (found ? "Vivo" : "Legacy"),
    requested:
      typeof line.requested === "number"
        ? line.requested
        : typeof line.requestedJabas === "number"
        ? line.requestedJabas
        : 0,
    jabas:
      typeof line.jabas === "number"
        ? line.jabas
        : typeof line.requestedJabas === "number"
        ? line.requestedJabas
        : 0,
    density: typeof line.density === "number" ? line.density : 10.0,
    selectedWeight: selectedWeight,
    selectedWeightMin: selectedWeightMin,
    selectedWeightMax: selectedWeightMax,
    unit: line.unit || "Jabas",
    price: typeof line.price === "number" ? line.price : typeof line.priceKg === "number" ? line.priceKg : 1.0,
  };
}

export function generateWeightOptions(min: number, max: number): number[] {
  const values: number[] = [];
  if (typeof min !== "number" || typeof max !== "number" || isNaN(min) || isNaN(max) || min <= 0) {
    return [1.0];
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

  const uniqueValues = Array.from(new Set(values)).sort((a, b) => a - b);
  return uniqueValues;
}
