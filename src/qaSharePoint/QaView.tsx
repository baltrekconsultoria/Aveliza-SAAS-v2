import { AlertCircle, ArrowRight, ClipboardList, Database, FlaskConical, ListFilter, Pencil, RotateCcw, ShieldCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { classifyWarehouseT2SalesOrderStatus } from "../features/warehouseT2/warehouseT2SalesOrderEligibility";
import { makeDraft, parseDraft, quantityFields, quantityGroups, readQuantities,
  type Quantities, type QuantityDraft, type QaSnapshot, type QaSalesOrder, type QaOriginFields } from "./snapshot";

const literal = (value: string | number | null) => value === null ? "null" : value === "" ? '""' : String(value);
const originalValue = (record: QaOriginFields, field: string, value: string | number | null) =>
  record.invalidFields?.[field] === undefined ? literal(value) : `Inválido · ${record.invalidFields[field]}`;
const queriedAt = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "medium", timeStyle: "medium", timeZone: "America/Lima",
});

export function Frame({ children, action, restricted = false }: { children: ReactNode; action?: ReactNode; restricted?: boolean }) {
  return <>
    <header className="topbar">
      <div className="shell topbar-inner">
        <div className="brand"><span className="brand-mark">A</span>AVELIZA</div>
        <span className="topbar-section">Almacén T2 <span>/</span> QA SharePoint</span>
        {action && <div className="topbar-action">{action}</div>}
      </div>
    </header>
    <main className="shell">
      {!restricted && <header className="hero">
        <div><h1>Pedidos de Venta</h1><p>Consulta el origen y compara correcciones de cantidades en esta sesión QA.</p></div>
        <span className="read-only"><ShieldCheck size={16} /> Origen de solo lectura</span>
      </header>}
      {children}
    </main>
  </>;
}

function Status({ order }: { order: QaSalesOrder }) {
  const value = order.salesStatus;
  const status = classifyWarehouseT2SalesOrderStatus(value);
  return <span className={"status status-" + status.classification}>{originalValue(order, "Estado_venta", value)}</span>;
}

export function QaView({ snapshot }: { snapshot: QaSnapshot }) {
  const [selectedIndex, selectOrder] = useState(0);
  const [tab, setTab] = useState<"orders" | "diagnostics">("orders");
  const [corrections, setCorrections] = useState<ReadonlyMap<string, Quantities>>(() => new Map());
  const [editing, setEditing] = useState<{ id: string; values: QuantityDraft } | null>(null);
  const [validation, setValidation] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const order = snapshot.orders[selectedIndex];
  const origin = snapshot.source === "sharepoint" ? "SharePoint real" : "Fixture QA";
  const original = snapshot.source === "sharepoint" ? "Original SharePoint" : "Original fixture QA";

  function restore(id: string) {
    setCorrections((previous) => {
      const next = new Map(previous);
      next.delete(id);
      return next;
    });
    setAnnouncement("Valores originales restaurados.");
  }

  function save(id: string, source: Quantities, draft: QuantityDraft) {
    const values = parseDraft(draft);
    if (!values) {
      setValidation("Ingresa números finitos o deja el campo vacío para conservar un valor nulo.");
      return;
    }
    if (quantityFields.every(({ key }) => values[key] === source[key])) {
      restore(id);
    } else {
      setCorrections((previous) => new Map(previous).set(id, values));
      setAnnouncement("Corrección simulada guardada en la sesión.");
    }
    setEditing(null);
  }

  return <>
    <section className="status-grid" aria-label="Estado de la consulta">
      <div><span>Origen</span><strong><Database size={16} />{origin}</strong></div>
      <div><span>Fecha de consulta</span><strong>{queriedAt.format(new Date(snapshot.queriedAt))} · Lima</strong></div>
      <div><span>Cobertura de la consulta</span><strong>{snapshot.coverage === "complete" ? "Completa dentro del alcance" : "Lectura parcial"}</strong></div>
      <div><span>Autorización</span><strong><ShieldCheck size={16} />{snapshot.source === "fixture" ? "Fixture local" : "Autorizado por el servidor"}</strong></div>
    </section>
    <aside className="notice"><FlaskConical size={19} /><div><strong>Correcciones solo para esta sesión.</strong> Se guardan en memoria y se pierden al recargar.</div></aside>
    <div className="workspace-nav" role="group" aria-label="Secciones de consulta">
      <button className="workspace-link" aria-pressed={tab === "orders"} onClick={() => setTab("orders")}><ClipboardList size={17} />Pedidos</button>
      <button className="workspace-link" aria-pressed={tab === "diagnostics"} onClick={() => setTab("diagnostics")}><ListFilter size={18} />Diagnósticos <span>{snapshot.diagnostics.length}</span></button>
      <span className="scope-note">{snapshot.source === "fixture" ? "Muestra sintética" : "Solo pedidos autorizados · alcance acotado"}</span>
    </div>
    <p className="visually-hidden" role="status">{announcement}</p>
    {tab === "diagnostics" ? <section className="panel">
      <div className="panel-header"><h2>Diagnósticos de asociaciones</h2><p>Las referencias se comparan por igualdad literal de Title.</p></div>
      {snapshot.diagnostics.length === 0 ? <p className="empty">Sin incidencias en esta consulta.</p> : <ul className="diagnostics">
        {snapshot.diagnostics.map((issue, index) => <li key={index}>
          <AlertCircle size={17} /><div><strong>{issue.message}</strong><small>{issue.code}{issue.headerId && " · ID pedido " + issue.headerId}{issue.detailExternalId && " · ID detalle " + issue.detailExternalId}{issue.displayLabel !== undefined && " · Title " + issue.displayLabel}</small></div>
        </li>)}
      </ul>}
    </section> : <div className="workspace">
      <section className="panel order-list" aria-label="Pedidos consultados">
        <div className="panel-header"><h2>Pedidos consultados <span className="count">{snapshot.orders.length}</span></h2><p>Selecciona un pedido para ver sus líneas.</p></div>
        {snapshot.orders.length === 0 && <p className="empty">La consulta no devolvió pedidos.</p>}
        {snapshot.orders.map((item, index) => <button type="button" key={item.externalId + "-" + index}
          className="order-button" aria-pressed={index === selectedIndex} onClick={() => selectOrder(index)}>
          <span className="order-reference">{originalValue(item, "Title", item.displayLabel)}</span>
          <span className="order-client">{originalValue(item, "cliente", item.customerName)}</span>
          <span className="order-metadata"><Status order={item} /><code>ID {item.externalId}</code></span>
          <ArrowRight className="order-arrow" size={17} />
        </button>)}
      </section>
      <section className="panel order-detail" aria-label="Detalle del pedido">
        {order ? <>
          <div className="detail-header">
            <div>
              <div className="detail-label">Detalle del pedido</div>
              <h2>{originalValue(order, "Title", order.displayLabel)}</h2>
              <p>{originalValue(order, "cliente", order.customerName)} <span>·</span> <code>ID {order.externalId}</code></p>
            </div>
            <div className="detail-meta"><Status order={order} /><span>{order.lines.length} {order.lines.length === 1 ? "línea asociada" : "líneas asociadas"}</span></div>
          </div>
          <div className="detail-body">
            {snapshot.diagnostics.filter((issue) => issue.headerId === order.externalId ||
              (issue.code === "duplicate_header_title" && issue.displayLabel === order.displayLabel))
              .map((issue, index) => <p className="detail-warning" key={index}><AlertCircle size={16} />{issue.message}</p>)}
            {order.lines.length === 0 && <p className="empty">Sin asociación acreditada en esta consulta.</p>}
            {order.lines.map((line) => {
              const id = line.externalLineId;
              const correction = corrections.get(id);
              const activeDraft = editing?.id === id ? editing : null;
              return <article className={"line-card" + (correction ? " corrected" : "")} key={id} aria-label={originalValue(line, "Producto0", line.productName)}>
                <div className="line-header">
                  <div><h3>{originalValue(line, "Producto0", line.productName)}</h3><code>ID detalle {id}</code></div>
                  <div className="line-actions">
                    {correction && !activeDraft && <button type="button" className="button plain" onClick={() => restore(id)}><RotateCcw size={15} />Restaurar original</button>}
                    {!activeDraft && <button type="button" className="button" disabled={!!editing || !!line.invalidFields} title={line.invalidFields && "La línea contiene valores inválidos en el origen."} onClick={() => {
                      setValidation("");
                      setEditing({ id, values: makeDraft(correction ?? readQuantities(line)) });
                    }}><Pencil size={15} />Editar</button>}
                  </div>
                </div>
                {correction && <div className="correction-label"><FlaskConical size={16} />CORRECCIÓN SIMULADA · NO GUARDADA EN SHAREPOINT</div>}
                <dl className="line-facts">
                  <div><dt>Ave / dimensión</dt><dd>{originalValue(line, "Ave", line.birdType)}</dd></div>
                  <div><dt>Proveedor</dt><dd>{originalValue(line, "Proveedor", line.supplierName)}</dd></div>
                  <div><dt>Unidad</dt><dd>{originalValue(line, "unidades", line.unit)}</dd></div>
                  <div><dt>Cliente del detalle</dt><dd>{originalValue(line, "cliente", line.customerName)}</dd></div>
                </dl>
                <form onSubmit={(event) => {
                  event.preventDefault();
                  if (activeDraft) save(id, line, activeDraft.values);
                }}>
                  <div className="quantity-scroll"><table className="quantities">
                    <thead>
                      <tr><th rowSpan={2} scope="col">Valores</th>{quantityGroups.map((group) => <th key={group.label} colSpan={3} scope="colgroup">{group.label}</th>)}</tr>
                      <tr>{quantityGroups.flatMap((group) => group.fields.map((field) => <th key={field.key} scope="col" title={field.internalName}>{field.label}</th>))}</tr>
                    </thead>
                    <tbody>
                      <tr><th scope="row">{original}</th>{quantityFields.map(({ key, internalName }) => <td key={key} className={line[key] === null && !line.invalidFields?.[internalName] ? "null" : ""}>{originalValue(line, internalName, line[key])}</td>)}</tr>
                      {correction && <tr className="comparison"><th scope="row">Corrección QA</th>{quantityFields.map(({ key }) =>
                        <td key={key} className={(correction[key] === line[key] ? "" : "changed ") + (correction[key] === null ? "null" : "")}>{literal(correction[key])}</td>)}</tr>}
                      {correction && <tr><th scope="row">Diferencia</th>{quantityFields.map(({ key }) => {
                        const before = line[key];
                        const after = correction[key];
                        return <td key={key}>{before === after ? "—" : `${literal(before)} → ${literal(after)}`}</td>;
                      })}</tr>}
                      {activeDraft && <tr className="draft"><th scope="row">Borrador QA</th>{quantityGroups.flatMap((group) => group.fields.map(({ key, label }) =>
                        <td key={key}><input aria-label={label + " " + group.label} inputMode="decimal" placeholder="null" value={activeDraft.values[key]} onChange={(event) => {
                          setValidation("");
                          setEditing({ id, values: { ...activeDraft.values, [key]: event.target.value } });
                        }} /></td>))}</tr>}
                    </tbody>
                  </table></div>
                  {activeDraft && <div className="editor-footer">
                    <div>{validation ? <p className="error" role="alert">{validation}</p> : <p>Un campo vacío representa null. El valor 0 se conserva como número.</p>}</div>
                    <button type="button" className="button" onClick={() => setEditing(null)}>Cancelar</button>
                    <button type="submit" className="button primary">Guardar corrección QA</button>
                  </div>}
                </form>
              </article>;
            })}
          </div>
        </> : <p className="empty">Selecciona un pedido para ver el detalle.</p>}
      </section>
    </div>}
  </>;
}
