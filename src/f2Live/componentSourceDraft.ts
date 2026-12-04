/** Draft metadata only. Not connected to the live reader until Data certifies it. */
export type SourceFieldStatus='value'|'graph_null'|'omitted'|'invalid';
export type DraftComponentSourceStatus={quantity:SourceFieldStatus;male_quantity:SourceFieldStatus;female_quantity:SourceFieldStatus;unit:SourceFieldStatus};
const obj=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const keys=['quantity','male_quantity','female_quantity','unit'] as const;
const status=(v:unknown):v is SourceFieldStatus=>v==='value'||v==='graph_null'||v==='omitted'||v==='invalid';
/** Preserves Graph null and omission as distinct observations; neither proves a blank nor a zero. */
export function parseDraftComponentSourceStatus(v:unknown):DraftComponentSourceStatus|null{
 if(!obj(v)||!keys.every(k=>Object.hasOwn(v,k)&&status(v[k])))return null;
 return {quantity:v.quantity as SourceFieldStatus,male_quantity:v.male_quantity as SourceFieldStatus,female_quantity:v.female_quantity as SourceFieldStatus,unit:v.unit as SourceFieldStatus};
}
/** Reject inconsistent value/status pairs; never coerce a missing or null value to zero. */
export function validateDraftComponentSourceStatus(line:unknown):DraftComponentSourceStatus|null{
 if(!obj(line))return null;const meta=parseDraftComponentSourceStatus(line.component_source_status);if(!meta)return null;
 for(const key of keys){const state=meta[key],value=line[key];
  if(!Object.hasOwn(line,key))return null;
  if(state==='value'&&(key==='unit'?typeof value!=='string':typeof value!=='number'||!Number.isFinite(value)))return null;
  if((state==='graph_null'||state==='omitted')&&value!==null)return null;
 }
 return meta;
}
