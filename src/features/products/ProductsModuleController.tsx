import { useEffect, useRef, useState } from "react";
import type { AuthUser, ProductMaster, PurchaseOrder, Route } from "../../types";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import { ProductFormModal } from "./ProductFormModal";
import { ProductList } from "./ProductList";
import { canManageProducts } from "./productPermissions";
import { ProductRepositoryError } from "./productsRepository";
import { useProducts } from "./useProducts";

interface ProductsModuleControllerProps {
  currentUser: AuthUser | null;
  orders: PurchaseOrder[];
  routes: Route[];
}

function productErrorMessage(error: ProductRepositoryError | null): string {
  switch (error?.code) {
    case "duplicate_code":
      return "El código generado ya está en uso. Intente guardar nuevamente.";
    case "duplicate_active_name":
      return "Ya existe un producto activo con este mismo nombre.";
    case "unauthenticated":
      return "Su sesión expiró. Inicie sesión nuevamente.";
    case "forbidden":
      return "No tiene permisos para realizar esta operación.";
    case "connection":
      return "No fue posible conectar o sincronizar el catálogo de productos.";
    case "invalid_id":
      return "El identificador técnico del producto no es válido.";
    case "no_result":
      return "La operación no devolvió un producto visible.";
    case "unavailable":
      return "El catálogo remoto no está disponible en este modo.";
    case "code_sequence_exhausted":
      return "No hay más códigos de producto disponibles. Contacte al administrador.";
    case "unknown":
    default:
      return "No fue posible completar la operación de productos.";
  }
}

export function ProductsModuleController({
  currentUser,
  orders,
  routes,
}: ProductsModuleControllerProps) {
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const productCatalog = useProducts();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "Todos" | "Activos" | "Inactivos"
  >("Todos");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [editingProduct, setEditingProduct] = useState<ProductMaster | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formName, setFormName] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formMinWeight, setFormMinWeight] = useState("");
  const [formMaxWeight, setFormMaxWeight] = useState("");
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const mutationLockRef = useRef(false);
  const mountedRef = useRef(true);
  const operationEpochRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      operationEpochRef.current += 1;
    };
  }, []);

  const isCurrentOperation = (operationEpoch: number): boolean =>
    mountedRef.current && operationEpochRef.current === operationEpoch;

  const showFeedback = (type: "success" | "error", message: string) => {
    setFeedback({ type, message });
  };

  const clearFeedback = () => {
    setFeedback(null);
  };

  const isProductUsed = (id: string): boolean => {
    const product = productCatalog.products.find((item) => item.id_producto === id);
    if (!product) return false;
    const usedInPurchaseOrders = orders.some((order) =>
      order.products?.some(
        (line) => line.name.toLowerCase() === product.producto.toLowerCase(),
      )
    );
    if (usedInPurchaseOrders) return true;

    return routes.some((route) =>
      route.loadLines?.some(
        (line) => line.productName.toLowerCase() === product.producto.toLowerCase(),
      )
    );
  };

  const openCreate = () => {
    setEditingProduct(null);
    setFormName("");
    setFormDescription("");
    setFormMinWeight("");
    setFormMaxWeight("");
    setFormActive(true);
    setFormError(null);
    clearFeedback();
    setFormOpen(true);
  };

  const openEdit = (product: ProductMaster) => {
    setEditingProduct(product);
    setFormName(product.producto);
    setFormDescription(product.descripcion);
    setFormMinWeight(String(product.pesoMin));
    setFormMaxWeight(String(product.pesoMax));
    setFormActive(product.activo);
    setFormError(null);
    clearFeedback();
    setFormOpen(true);
  };

  const closeForm = () => {
    if (productCatalog.isMutating) return;
    setFormOpen(false);
    setEditingProduct(null);
  };

  const saveProduct = async () => {
    if (
      !canManageProducts(currentUser?.role) ||
      productCatalog.isMutating ||
      mutationLockRef.current
    ) return;

    setFormError(null);
    const name = formName.trim();
    const description = formDescription.trim();
    if (!name) {
      setFormError("El nombre del producto no puede estar vacío.");
      return;
    }
    if (!description) {
      setFormError("La descripción del producto es obligatoria.");
      return;
    }
    if (formActive && productCatalog.products.some((product) =>
      product.activo &&
      product.producto.toLowerCase() === name.toLowerCase() &&
      product.supabaseId !== editingProduct?.supabaseId
    )) {
      setFormError("Ya existe un producto activo con este mismo nombre.");
      return;
    }

    const minWeight = Number.parseFloat(formMinWeight);
    const maxWeight = Number.parseFloat(formMaxWeight);
    if (!Number.isFinite(minWeight) || minWeight <= 0) {
      setFormError("El peso mínimo debe ser mayor que 0.");
      return;
    }
    if (!Number.isFinite(maxWeight)) {
      setFormError("El peso máximo es obligatorio.");
      return;
    }
    if (maxWeight < minWeight) {
      setFormError("El peso máximo no puede ser menor que el peso mínimo.");
      return;
    }

    const input = {
      producto: name,
      descripcion: description,
      pesoMin: Math.round(minWeight * 100) / 100,
      pesoMax: Math.round(maxWeight * 100) / 100,
      activo: formActive,
    };

    mutationLockRef.current = true;
    const operationEpoch = ++operationEpochRef.current;
    try {
      if (editingProduct) {
        if (!editingProduct.supabaseId) {
          setFormError("No se encontró el identificador técnico del producto.");
          return;
        }
        await productCatalog.updateProduct(editingProduct.supabaseId, input);
        if (!isCurrentOperation(operationEpoch)) return;
        showFeedback("success", `Producto "${name}" actualizado exitosamente.`);
      } else {
        const created = await productCatalog.createProduct(input);
        if (!isCurrentOperation(operationEpoch)) return;
        showCreationSuccess({
          title: "Producto creado correctamente",
          message: `${created.producto} (${created.id_producto}) fue registrado con éxito.`,
        });
      }
      if (!isCurrentOperation(operationEpoch)) return;
      setFormOpen(false);
      setEditingProduct(null);
    } catch (caughtError) {
      if (!isCurrentOperation(operationEpoch)) return;
      setFormError(productErrorMessage(
        caughtError instanceof ProductRepositoryError
          ? caughtError
          : productCatalog.error,
      ));
    } finally {
      mutationLockRef.current = false;
    }
  };

  const toggleProductStatus = async (id: string) => {
    if (
      !canManageProducts(currentUser?.role) ||
      productCatalog.isMutating ||
      mutationLockRef.current
    ) return;
    const product = productCatalog.products.find((item) => item.id_producto === id);
    if (!product?.supabaseId) return;
    if (!product.activo && productCatalog.products.some((item) =>
      item.id_producto !== id &&
      item.activo &&
      item.producto.toLowerCase() === product.producto.toLowerCase()
    )) {
      showFeedback(
        "error",
        `No se puede activar "${product.producto}" porque ya existe otro producto activo con ese mismo nombre.`,
      );
      return;
    }

    mutationLockRef.current = true;
    const operationEpoch = ++operationEpochRef.current;
    try {
      await productCatalog.setProductActive(product.supabaseId, !product.activo);
      if (!isCurrentOperation(operationEpoch)) return;
      showFeedback(
        "success",
        `Producto "${product.producto}" ${product.activo ? "desactivado" : "activado"} exitosamente.`,
      );
    } catch (caughtError) {
      if (!isCurrentOperation(operationEpoch)) return;
      showFeedback(
        "error",
        productErrorMessage(
          caughtError instanceof ProductRepositoryError
            ? caughtError
            : productCatalog.error,
        ),
      );
    } finally {
      mutationLockRef.current = false;
    }
  };

  return (
    <>
      <ProductList
        productCatalog={productCatalog.products}
        currentUser={currentUser}
        productSearch={search}
        productStatusFilter={statusFilter}
        productFeedback={feedback}
        isLoading={productCatalog.isLoading}
        isMutating={productCatalog.isMutating}
        isSupabaseMode
        isProductUsed={isProductUsed}
        orders={orders}
        onSearchChange={setSearch}
        onFilterChange={setStatusFilter}
        onCreateProduct={openCreate}
        onEditProduct={openEdit}
        onToggleProductStatus={toggleProductStatus}
      />
      <ProductFormModal
        isOpen={formOpen}
        editingProduct={editingProduct}
        productFormId={editingProduct?.id_producto ?? ""}
        productFormName={formName}
        productFormDescription={formDescription}
        productFormPesoMin={formMinWeight}
        productFormPesoMax={formMaxWeight}
        productFormActive={formActive}
        productFormError={formError}
        isSaving={productCatalog.isMutating}
        isSupabaseMode
        currentUser={currentUser}
        isProductUsed={isProductUsed}
        onNameChange={setFormName}
        onDescriptionChange={setFormDescription}
        onPesoMinChange={setFormMinWeight}
        onPesoMaxChange={setFormMaxWeight}
        onActiveChange={setFormActive}
        onSave={saveProduct}
        onClose={closeForm}
      />
    </>
  );
}
