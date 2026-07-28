import type { Database } from "../../types/database";
import type { ProductMaster } from "../../types/products";

type ProductsTable = Database["public"]["Tables"]["products"];
export type ProductRow = ProductsTable["Row"];
export type ProductInsert = ProductsTable["Insert"];
export type ProductUpdate = ProductsTable["Update"];

export type CreateProductInput = Pick<
  ProductMaster,
  "producto" | "descripcion" | "pesoMin" | "pesoMax" | "activo"
>;

export type UpdateProductInput = Pick<
  ProductMaster,
  "producto" | "descripcion" | "pesoMin" | "pesoMax" | "activo"
>;

export type ProductRepositoryErrorCode =
  | "duplicate_code"
  | "duplicate_active_name"
  | "unauthenticated"
  | "forbidden"
  | "connection"
  | "code_sequence_exhausted"
  | "unavailable"
  | "invalid_id"
  | "no_result"
  | "unknown";

export class ProductRepositoryError extends Error {
  constructor(
    public readonly code: ProductRepositoryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ProductRepositoryError";
  }
}

type SupabaseClient = typeof import("../../lib/supabase").supabase;

let clientPromise: Promise<SupabaseClient> | null = null;

function isProductsSupabaseMode(): boolean {
  return import.meta.env.VITE_AUTH_MODE === "supabase";
}

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isProductsSupabaseMode()) {
    throw new ProductRepositoryError(
      "unavailable",
      "El catálogo remoto solo está disponible en modo Supabase.",
    );
  }

  if (!clientPromise) {
    clientPromise = import("../../lib/supabase").then(({ supabase }) => supabase);
  }

  return clientPromise;
}

export function mapProductRowToDomain(row: ProductRow): ProductMaster {
  return {
    supabaseId: row.id,
    id_producto: row.code,
    producto: row.name,
    descripcion: row.description,
    pesoMin: row.weight_min_kg,
    pesoMax: row.weight_max_kg,
    activo: row.is_active,
  };
}

export function mapCreateInputToInsert(input: CreateProductInput): ProductInsert {
  return {
    name: input.producto,
    description: input.descripcion,
    weight_min_kg: input.pesoMin,
    weight_max_kg: input.pesoMax,
    is_active: input.activo,
  };
}

export function mapUpdateInputToUpdate(input: UpdateProductInput): ProductUpdate {
  return {
    name: input.producto,
    description: input.descripcion,
    weight_min_kg: input.pesoMin,
    weight_max_kg: input.pesoMax,
    is_active: input.activo,
  };
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertTechnicalProductId(id: string): void {
  if (!UUID_PATTERN.test(id)) {
    throw new ProductRepositoryError(
      "invalid_id",
      "El identificador técnico del producto no es válido.",
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function stringField(record: Record<string, unknown>, field: string): string | undefined {
  const value = record[field];
  return typeof value === "string" ? value : undefined;
}

function numberField(record: Record<string, unknown>, field: string): number | undefined {
  const value = record[field];
  return typeof value === "number" ? value : undefined;
}

export function normalizeProductRepositoryError(error: unknown): ProductRepositoryError {
  if (error instanceof ProductRepositoryError) return error;

  const databaseError = isRecord(error) ? error : null;
  const code = databaseError ? stringField(databaseError, "code") : undefined;
  const message = databaseError
    ? stringField(databaseError, "message") ?? "No fue posible completar la operación de productos."
    : "No fue posible completar la operación de productos.";
  const details = databaseError ? stringField(databaseError, "details") : undefined;
  const status = databaseError ? numberField(databaseError, "status") : undefined;
  const constraint = `${message} ${details ?? ""}`;

  if (code === "23505") {
    if (constraint.includes("products_code_normalized_key")) {
      return new ProductRepositoryError("duplicate_code", "El código de producto ya existe.");
    }
    if (constraint.includes("products_active_name_normalized_key")) {
      return new ProductRepositoryError("duplicate_active_name", "Ya existe un producto activo con ese nombre.");
    }
  }

  if (status === 401 || /^PGRST30[1-3]$/.test(code ?? "")) {
    return new ProductRepositoryError("unauthenticated", "Tu sesión no es válida o ha expirado.");
  }

  if (code === "42501" || status === 403) {
    return new ProductRepositoryError("forbidden", "No tienes permisos para realizar esta operación.");
  }

  // PGRST116 también aparece si RLS deja la mutación en cero filas; no revela si existe la fila.
  if (code === "PGRST116") {
    return new ProductRepositoryError("no_result", "La operación no devolvió un producto.");
  }

  if (code === "2200H") {
    return new ProductRepositoryError(
      "code_sequence_exhausted",
      "No hay más códigos de producto disponibles.",
    );
  }

  if (error instanceof TypeError || /^PGRST00[0-3]$/.test(code ?? "") || /network|fetch|connection/i.test(message)) {
    return new ProductRepositoryError("connection", "No fue posible conectar con el catálogo de productos.");
  }

  return new ProductRepositoryError("unknown", "No fue posible completar la operación de productos.");
}

export async function listProducts(): Promise<ProductMaster[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("products")
      // `select()` conserva el ProductRow generado; el mapeador expone solo el dominio necesario.
      .select()
      // Orden estable para catálogo: activos primero y, dentro de cada grupo, por nombre.
      .order("is_active", { ascending: false })
      .order("name", { ascending: true });

    if (error) throw error;
    return (data ?? []).map(mapProductRowToDomain);
  } catch (error) {
    throw normalizeProductRepositoryError(error);
  }
}

export async function createProduct(input: CreateProductInput): Promise<ProductMaster> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("products")
      .insert(mapCreateInputToInsert(input))
      .select()
      .single();

    if (error) throw error;
    if (!data) {
      throw new ProductRepositoryError("no_result", "La operación no devolvió el producto creado.");
    }
    return mapProductRowToDomain(data);
  } catch (error) {
    throw normalizeProductRepositoryError(error);
  }
}

export async function updateProduct(id: string, input: UpdateProductInput): Promise<ProductMaster> {
  try {
    assertTechnicalProductId(id);
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("products")
      .update(mapUpdateInputToUpdate(input))
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    if (!data) {
      throw new ProductRepositoryError("no_result", "La operación no devolvió el producto actualizado.");
    }
    return mapProductRowToDomain(data);
  } catch (error) {
    throw normalizeProductRepositoryError(error);
  }
}

export async function setProductActive(id: string, isActive: boolean): Promise<ProductMaster> {
  try {
    assertTechnicalProductId(id);
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("products")
      .update({ is_active: isActive })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    if (!data) {
      throw new ProductRepositoryError("no_result", "La operación no devolvió el cambio de estado del producto.");
    }
    return mapProductRowToDomain(data);
  } catch (error) {
    throw normalizeProductRepositoryError(error);
  }
}

export { isProductsSupabaseMode };
