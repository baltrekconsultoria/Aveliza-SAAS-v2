import { WarehouseT2SalesOrdersQaView } from './WarehouseT2SalesOrdersQaView';
import { WarehouseT2BalanceQa } from './WarehouseT2BalanceQa';
import { WarehouseT2MulticrateQa } from './WarehouseT2MulticrateQa';
export function WarehouseT2StandaloneSources(){
 return <div className="space-y-4"><WarehouseT2SalesOrdersQaView/><WarehouseT2BalanceQa/><WarehouseT2MulticrateQa/></div>;
}
