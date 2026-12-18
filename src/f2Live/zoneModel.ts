export type ZoneInfo={zone:string|null;status:'available'|'empty'|'no_customer'|'not_found'|'ambiguous'};
export type Zones=ReadonlyMap<string,ZoneInfo>;
const STATUSES=['available','empty','no_customer','not_found','ambiguous'];
export function zoneLabel(zones:Zones|undefined,orderId:string){
 const info=zones?.get(orderId);
 if(!info)return 'Zona no consultada';
 if(info.status==='available'&&info.zone)return info.zone;
 return info.status==='ambiguous'?'Zona ambigua':info.status==='not_found'?'Cliente sin coincidencia':'Zona no informada';
}
/** Consultado y sin zona de despacho identificada. No se sustituye por la zona comercial. */
export function zonePending(zones:Zones|undefined,orderId:string){
 const info=zones?.get(orderId);
 return !!info&&!(info.status==='available'&&info.zone);
}
export function parseZones(raw:unknown,day:string):Map<string,ZoneInfo>|null{
 const value=raw as {delivery_date?:unknown;zones?:unknown}|null;
 if(!value||value.delivery_date!==day||!Array.isArray(value.zones))return null;
 const out=new Map<string,ZoneInfo>();
 for(const item of value.zones as {header_id?:unknown;zone?:unknown;status?:unknown}[]){
  if(typeof item?.header_id!=='string'||!STATUSES.includes(item.status as string)||!(item.zone===null||typeof item.zone==='string'))return null;
  out.set(item.header_id,{zone:item.zone as string|null,status:item.status as ZoneInfo['status']});
 }
 return out;
}
