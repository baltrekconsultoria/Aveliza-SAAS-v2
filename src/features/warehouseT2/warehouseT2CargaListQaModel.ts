/** Identificador sintético local para fixtures QA; no es una clave productiva. */
export type WarehouseT2QaSyntheticId = string;

export type WarehouseT2CargaQaDiagnosticSeverity = "info" | "warning";

export interface WarehouseT2CargaQaDiagnostic {
  code:
    | "missing_assignment_reference"
    | "missing_inverse_assignment_reference"
    | "assignment_declares_unknown_carga"
    | "assignment_declares_other_carga"
    | "duplicate_assignment_reference"
    | "duplicate_carga_identity"
    | "duplicate_asignacion_identity"
    | "unknown_selected_carga"
    | "unknown_selected_asignacion"
    | "ambiguous_selected_carga"
    | "ambiguous_selected_asignacion";
  severity: WarehouseT2CargaQaDiagnosticSeverity;
  message: string;
}

export interface WarehouseT2CargaQa {
  id: WarehouseT2QaSyntheticId;
  displayLabel: string;
  presentationOrder: number;
  assignmentIds: readonly WarehouseT2QaSyntheticId[];
  diagnostics?: readonly WarehouseT2CargaQaDiagnostic[];
}

export interface WarehouseT2AsignacionQa {
  id: WarehouseT2QaSyntheticId;
  cargaId: WarehouseT2QaSyntheticId;
  referenceLabel: string;
  presentationOrder: number;
  diagnostics?: readonly WarehouseT2CargaQaDiagnostic[];
}

export interface WarehouseT2CargaListQaState {
  cargas: readonly WarehouseT2CargaQa[];
  asignaciones: readonly WarehouseT2AsignacionQa[];
  requestedSelectedCargaId: WarehouseT2QaSyntheticId | null;
  requestedSelectedAsignacionId: WarehouseT2QaSyntheticId | null;
  selectedCargaId: WarehouseT2QaSyntheticId | null;
  selectedAsignacionId: WarehouseT2QaSyntheticId | null;
  diagnostics: readonly WarehouseT2CargaQaDiagnostic[];
}

export interface WarehouseT2CargaListQaInput {
  cargas: readonly WarehouseT2CargaQa[];
  asignaciones: readonly WarehouseT2AsignacionQa[];
  requestedSelectedCargaId?: WarehouseT2QaSyntheticId | null;
  requestedSelectedAsignacionId?: WarehouseT2QaSyntheticId | null;
}

const diagnostic = (
  code: WarehouseT2CargaQaDiagnostic["code"],
  message: string,
): WarehouseT2CargaQaDiagnostic => ({ code, severity: "warning", message });

const byPresentationOrder = <T extends { presentationOrder: number }>(left: T, right: T): number =>
  left.presentationOrder - right.presentationOrder;

/** Returns a new ordered view; it never changes the supplied fixture collection. */
export const orderWarehouseT2CargaQa = (cargas: readonly WarehouseT2CargaQa[]): readonly WarehouseT2CargaQa[] =>
  cargas.map((carga, index) => ({ carga, index })).sort((left, right) =>
    byPresentationOrder(left.carga, right.carga) || left.index - right.index,
  ).map(({ carga }) => carga);

/** Returns a new ordered view; equal presentationOrder values retain input order. */
export const orderWarehouseT2AsignacionQa = (asignaciones: readonly WarehouseT2AsignacionQa[]): readonly WarehouseT2AsignacionQa[] =>
  asignaciones.map((asignacion, index) => ({ asignacion, index })).sort((left, right) =>
    byPresentationOrder(left.asignacion, right.asignacion) || left.index - right.index,
  ).map(({ asignacion }) => asignacion);

const duplicateIds = <T extends { id: string }>(items: readonly T[]): readonly string[] => {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.id, (counts.get(item.id) ?? 0) + 1);
  return [...counts].filter(([, count]) => count > 1).map(([id]) => id).sort();
};

const matchingAssignments = (
  asignaciones: readonly WarehouseT2AsignacionQa[],
  id: WarehouseT2QaSyntheticId,
): readonly WarehouseT2AsignacionQa[] => asignaciones.filter((asignacion) => asignacion.id === id);

export const resolveWarehouseT2CargaListQaState = ({
  cargas,
  asignaciones,
  requestedSelectedCargaId = null,
  requestedSelectedAsignacionId = null,
}: WarehouseT2CargaListQaInput): WarehouseT2CargaListQaState => {
  const diagnostics: WarehouseT2CargaQaDiagnostic[] = [];
  const orderedCargas = orderWarehouseT2CargaQa(cargas);
  const orderedAsignaciones = orderWarehouseT2AsignacionQa(asignaciones);

  for (const id of duplicateIds(cargas)) {
    diagnostics.push(diagnostic("duplicate_carga_identity", `La identidad sintética de carga "${id}" está duplicada.`));
  }
  for (const id of duplicateIds(asignaciones)) {
    diagnostics.push(diagnostic("duplicate_asignacion_identity", `La identidad sintética de asignación "${id}" está duplicada.`));
  }

  for (const carga of orderedCargas) {
    const referenceCounts = new Map<string, number>();
    for (const assignmentId of carga.assignmentIds) {
      referenceCounts.set(assignmentId, (referenceCounts.get(assignmentId) ?? 0) + 1);
    }
    for (const [assignmentId, count] of referenceCounts) {
      if (count > 1) {
        diagnostics.push(diagnostic("duplicate_assignment_reference", `La carga "${carga.id}" repite la referencia de asignación "${assignmentId}".`));
      }
      const matches = matchingAssignments(asignaciones, assignmentId);
      if (matches.length === 0) {
        diagnostics.push(diagnostic("missing_assignment_reference", `La carga "${carga.id}" referencia la asignación inexistente "${assignmentId}".`));
      } else if (matches.length === 1 && matches[0].cargaId !== carga.id) {
        diagnostics.push(diagnostic("assignment_declares_other_carga", `La asignación "${assignmentId}" declara la carga "${matches[0].cargaId}", no "${carga.id}".`));
      }
    }
  }

  for (const asignacion of orderedAsignaciones) {
    const declaredCargaMatches = cargas.filter((carga) => carga.id === asignacion.cargaId);
    if (declaredCargaMatches.length === 0) {
      diagnostics.push(diagnostic("assignment_declares_unknown_carga", `La asignación "${asignacion.id}" declara la carga inexistente "${asignacion.cargaId}".`));
    } else if (declaredCargaMatches.length === 1 && !declaredCargaMatches[0].assignmentIds.includes(asignacion.id)) {
      diagnostics.push(diagnostic("missing_inverse_assignment_reference", `La asignación "${asignacion.id}" declara la carga "${asignacion.cargaId}", pero esa carga no la referencia.`));
    }
  }

  const cargaMatches = requestedSelectedCargaId === null ? [] : cargas.filter((carga) => carga.id === requestedSelectedCargaId);
  if (requestedSelectedCargaId !== null && cargaMatches.length === 0) {
    diagnostics.push(diagnostic("unknown_selected_carga", `La carga seleccionada solicitada "${requestedSelectedCargaId}" no existe.`));
  } else if (cargaMatches.length > 1) {
    diagnostics.push(diagnostic("ambiguous_selected_carga", `La carga seleccionada solicitada "${requestedSelectedCargaId}" es ambigua.`));
  }
  const selectedCarga = cargaMatches.length === 1 ? cargaMatches[0] : null;

  const asignacionMatches = requestedSelectedAsignacionId === null ? [] : matchingAssignments(asignaciones, requestedSelectedAsignacionId);
  if (requestedSelectedAsignacionId !== null && asignacionMatches.length === 0) {
    diagnostics.push(diagnostic("unknown_selected_asignacion", `La asignación seleccionada solicitada "${requestedSelectedAsignacionId}" no existe.`));
  } else if (asignacionMatches.length > 1) {
    diagnostics.push(diagnostic("ambiguous_selected_asignacion", `La asignación seleccionada solicitada "${requestedSelectedAsignacionId}" es ambigua.`));
  }
  if (selectedCarga !== null && asignacionMatches.length === 1 && asignacionMatches[0].cargaId !== selectedCarga.id) {
    diagnostics.push(diagnostic("assignment_declares_other_carga", `La asignación seleccionada "${asignacionMatches[0].id}" declara la carga "${asignacionMatches[0].cargaId}", no la carga seleccionada "${selectedCarga.id}".`));
  }
  const selectedAsignacion = selectedCarga !== null && asignacionMatches.length === 1
    && asignacionMatches[0].cargaId === selectedCarga.id
    && selectedCarga.assignmentIds.filter((id) => id === asignacionMatches[0].id).length === 1
    ? asignacionMatches[0]
    : null;

  return {
    cargas: orderedCargas,
    asignaciones: orderedAsignaciones,
    requestedSelectedCargaId,
    requestedSelectedAsignacionId,
    selectedCargaId: selectedCarga?.id ?? null,
    selectedAsignacionId: selectedAsignacion?.id ?? null,
    diagnostics,
  };
};

const carga = (id: string, presentationOrder: number, assignmentIds: readonly string[] = []): WarehouseT2CargaQa => ({
  id, displayLabel: `Carga sintética ${id}`, presentationOrder, assignmentIds,
});
const asignacion = (id: string, cargaId: string, presentationOrder: number): WarehouseT2AsignacionQa => ({
  id, cargaId, referenceLabel: `Referencia sintética ${id}`, presentationOrder,
});

export const warehouseT2CargaListQaFixtures = {
  zeroCargas: { cargas: [], asignaciones: [] },
  oneCarga: { cargas: [carga("carga-1", 1)], asignaciones: [] },
  sevenCargas: { cargas: Array.from({ length: 7 }, (_, index) => carga(`carga-${index + 1}`, 7 - index)), asignaciones: [] },
  nineCargas: { cargas: Array.from({ length: 9 }, (_, index) => carga(`carga-${index + 1}`, 9 - index)), asignaciones: [] },
  cargaSinAsignaciones: { cargas: [carga("carga-vacia", 1)], asignaciones: [] },
  asignacionesValidas: {
    cargas: [carga("carga-a", 2, ["asignacion-a2", "asignacion-a1"]), carga("carga-b", 1, ["asignacion-b1"])],
    asignaciones: [asignacion("asignacion-a1", "carga-a", 2), asignacion("asignacion-a2", "carga-a", 1), asignacion("asignacion-b1", "carga-b", 1)],
  },
  referenciaInexistente: { cargas: [carga("carga-a", 1, ["asignacion-ausente"])], asignaciones: [] },
  asignacionDeclaraOtraCarga: {
    cargas: [carga("carga-a", 1, ["asignacion-a1"]), carga("carga-b", 2)],
    asignaciones: [asignacion("asignacion-a1", "carga-b", 1)],
  },
  asignacionSinReferenciaInversa: { cargas: [carga("carga-a", 1)], asignaciones: [asignacion("asignacion-a1", "carga-a", 1)] },
  asignacionConCargaInexistente: { cargas: [carga("carga-a", 1)], asignaciones: [asignacion("asignacion-huerfana", "carga-ausente", 1)] },
  seleccionCruzada: {
    cargas: [carga("carga-a", 1, ["asignacion-a1"]), carga("carga-b", 2, ["asignacion-b1"])],
    asignaciones: [asignacion("asignacion-a1", "carga-a", 1), asignacion("asignacion-b1", "carga-b", 1)],
    requestedSelectedCargaId: "carga-a",
    requestedSelectedAsignacionId: "asignacion-b1",
  },
  referenciaRepetida: { cargas: [carga("carga-a", 1, ["asignacion-a1", "asignacion-a1"])], asignaciones: [asignacion("asignacion-a1", "carga-a", 1)] },
  identidadesCargaDuplicadas: { cargas: [carga("carga-duplicada", 1), carga("carga-duplicada", 2)], asignaciones: [] },
  identidadesAsignacionDuplicadas: { cargas: [carga("carga-a", 1, ["asignacion-duplicada"])], asignaciones: [asignacion("asignacion-duplicada", "carga-a", 1), asignacion("asignacion-duplicada", "carga-a", 2)] },
  seleccionInexistente: { cargas: [carga("carga-a", 1)], asignaciones: [], requestedSelectedCargaId: "carga-ausente", requestedSelectedAsignacionId: "asignacion-ausente" },
  seleccionAmbigua: { cargas: [carga("carga-duplicada", 1), carga("carga-duplicada", 2)], asignaciones: [asignacion("asignacion-duplicada", "carga-duplicada", 1), asignacion("asignacion-duplicada", "carga-duplicada", 2)], requestedSelectedCargaId: "carga-duplicada", requestedSelectedAsignacionId: "asignacion-duplicada" },
} as const;
