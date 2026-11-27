import { WarehouseT2ScheduledPurchasesQa } from './WarehouseT2ScheduledPurchasesQa';
import { WarehouseT2SalesOrdersQaView } from './WarehouseT2SalesOrdersQaView';
import { WarehouseT2BalanceQa } from './WarehouseT2BalanceQa';
import { WarehouseT2MulticrateQa } from './WarehouseT2MulticrateQa';
import { IntF035RouteSyntheticBrowser } from './IntF035RouteSyntheticBrowser';
import type {PurchaseRow} from './intF035PurchaseTypes';
import { IntF035PurchasesQa } from './IntF035PurchasesQa';
import type { PurchaseReceptionCorrection, PurchaseReceptionCorrections } from './warehouseT2PurchaseReceptionQa';

const sectionSummary = 'min-h-11 cursor-pointer rounded-lg px-3 py-3 text-sm font-semibold text-zinc-900 outline-none hover:bg-cyan-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-700';

export function WarehouseT2StandaloneSources({ corrections, onCorrection, selectedRouteRows, onSelectRoute }: {
  selectedRouteRows: readonly PurchaseRow[];
  onSelectRoute: (rows:readonly PurchaseRow[]) => void;
  corrections: PurchaseReceptionCorrections;
  onCorrection: (id: string, correction: PurchaseReceptionCorrection | null) => void;
}) {
  return <div className="min-w-0 space-y-4">
    <IntF035RouteSyntheticBrowser rows={selectedRouteRows} onSelect={onSelectRoute} />
    <details><summary className={sectionSummary}>Agrupaciones sintéticas anteriores</summary><IntF035PurchasesQa /></details>
    <details><summary className={sectionSummary}>Editor de recepción QA anterior</summary><WarehouseT2ScheduledPurchasesQa corrections={corrections} onCorrection={onCorrection} /></details>
    <WarehouseT2MulticrateQa />
    <details className="min-w-0 rounded-xl border border-zinc-300 bg-white">
      <summary className={sectionSummary}>Balance Ventas-Compras QA</summary>
      <div className="space-y-2 px-2 pb-2">
        <p className="px-2 text-sm text-zinc-700">El Balance usa los registros sintéticos originales. Las correcciones de recepción se consultan en Compras Programadas.</p>
        <WarehouseT2BalanceQa />
      </div>
    </details>
    <details className="min-w-0 rounded-xl border border-zinc-300 bg-white">
      <summary className={sectionSummary}>Pedidos de Venta QA</summary>
      <div className="min-w-0 px-2 pb-2"><WarehouseT2SalesOrdersQaView /></div>
    </details>
  </div>;
}
