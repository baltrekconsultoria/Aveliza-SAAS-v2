import type {ScaleReading} from '../features/warehouseT2/types';

/** Peso digitado por la persona en modo evaluación: nunca se presenta como lectura de balanza. */
export type ManualReading={scaleId:'MANUAL';weightKg:number;capturedAt:string;source:'manual';reason:string;stable:true;online:true;unit:'kg'};
export type PendingReading=ScaleReading|ManualReading;
/** Mismo tope que la lectura física; el servidor lo vuelve a exigir. */
export const MAX_GROSS_KG=500;
export function manualReading(weight:string,reason:string):ManualReading|string{
 const value=Number(weight.trim().replace(',','.')),why=reason.trim();
 if(!/^\d+([.,]\d{1,3})?$/.test(weight.trim())||!(value>0))return 'Escriba un peso bruto positivo, con hasta 3 decimales.';
 if(value>MAX_GROSS_KG)return 'El peso bruto no puede superar '+MAX_GROSS_KG+' kg.';
 if(!why||why.length>200)return 'Indique el motivo de la captura manual.';
 return {scaleId:'MANUAL',weightKg:value,capturedAt:new Date().toISOString(),source:'manual',reason:why,stable:true,online:true,unit:'kg'};
}
/** A restored capture is simulated (no evidence), physical with complete evidence, or typed with its reason. Mixed shapes fail closed. */
export function validCaptureSource(capture:Record<string,unknown>):boolean{
 if(capture.source!=='manual'&&capture.manual!==undefined)return false;
 if(capture.source==='simulator')return capture.physical===undefined;
 if(capture.source==='manual'){
  const manual=capture.manual as Record<string,unknown>|null|undefined;
  return capture.physical===undefined&&capture.scaleId==='MANUAL'&&!!manual&&typeof manual==='object'&&typeof manual.reason==='string'&&!!manual.reason.trim()&&manual.reason.length<=200&&
   typeof capture.capturedBy==='string'&&!!capture.capturedBy&&typeof capture.gross==='number'&&capture.gross>0&&capture.gross<=MAX_GROSS_KG;
 }
 if(capture.source!=='hardware'||!capture.physical||typeof capture.physical!=='object')return false;
 const e=capture.physical as Record<string,unknown>;
 return e.stability==='not_verified'&&e.operatorConfirmed===true&&typeof e.readingAt==='string'&&Number.isFinite(Date.parse(e.readingAt))&&
  typeof e.samples==='number'&&Number.isSafeInteger(e.samples)&&e.samples>=6&&typeof e.spreadKg==='number'&&e.spreadKg>=0&&e.spreadKg<=0.2000001&&
  ['BAL-01','BAL-02','BAL-03'].includes(String(capture.scaleId))&&typeof capture.gross==='number'&&capture.gross>0&&capture.gross<=MAX_GROSS_KG;
}
