import type {SalesOrder} from './SalesRead';

/** The reader supplies a Lima calendar date; never derive it from modification time. */
export function isOperationalDate(value:unknown):value is string {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===value;
}
export function orderDay(order:SalesOrder,day:string):'day'|'unknown'|'other' {
 if(order.delivery_date_status&&order.delivery_date_status!=='available')return 'unknown';
 if(!isOperationalDate(order.delivery_date))return 'unknown';
 return order.delivery_date===day?'day':'other';
}
