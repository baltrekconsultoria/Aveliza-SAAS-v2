// Pure offline transform. Inputs MUST come from an individually authorized,
// reviewed private export; booleans here are assertions, not access controls.
import {createHash} from 'node:crypto';
const civil=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export function buildManifest({rows,existing,from,through,approval,coverage}) {
 const partial=coverage?.complete===false&&coverage?.mode==='selected_days_from_unverified_export'&&coverage?.selectionReviewed===true&&coverage?.sourceCoverage==='unverified'&&Array.isArray(coverage?.selectedDays)&&coverage.selectedDays.length>0&&coverage.selectedDays.every(civil)&&new Set(coverage.selectedDays).size===coverage.selectedDays.length&&/^[a-f0-9]{64}$/.test(coverage?.sourceSha256??'');
 if(!approval?.everyExportedRowAuthorized||(!partial&&coverage?.complete!==true)||coverage?.source!=='TBR_CLIENTES'||!civil(from)||!civil(through)||from>through||!Array.isArray(rows)||!Array.isArray(existing))throw Error('UNVERIFIED_SOURCE_OR_SCOPE');
 if(coverage?.mode&&!partial)throw Error('UNVERIFIED_SOURCE_OR_SCOPE');
 if(partial&&coverage.selectedDays.some(d=>d<from||d>through))throw Error('OUTSIDE_APPROVED_PERIOD');
 const old=new Map(),used=new Set(),manifest=[];let withheld=0;
 for(const g of existing){
  if(!g||typeof g.id!=='string'||! /^[1-9]\d{0,9}$/.test(g.id)||!civil(g.day)||typeof g.revoked!=='boolean'||typeof g.expires!=='string'||!Number.isFinite(Date.parse(g.expires)))throw Error('INVALID_EXISTING');
  const key=`${g.day}:${g.id}`;if(old.has(key))throw Error('DUPLICATE_EXISTING');old.set(key,g);
 }
 for(const row of rows){
  if(!row||typeof row.id!=='string'||! /^[1-9]\d{0,9}$/.test(row.id)||!civil(row.day))throw Error('UNVERIFIED_DATE_OR_ID');
  if(row.day<from||row.day>through||(partial&&!coverage.selectedDays.includes(row.day)))throw Error('OUTSIDE_APPROVED_PERIOD');
  if(used.has(row.id))throw Error('DUPLICATE_HEADER');used.add(row.id);
  const g=old.get(`${row.day}:${row.id}`);
  if(g?.revoked){withheld++;continue;}
  manifest.push(g?{header_id:row.id,delivery_date:row.day,action:'renew',expected_expires_at:g.expires}:{header_id:row.id,delivery_date:row.day,action:'create'});
 }
 manifest.sort((a,b)=>a.delivery_date.localeCompare(b.delivery_date,'en')||(a.header_id<b.header_id?-1:a.header_id>b.header_id?1:0));
 const canonical=manifest.map(m=>`${m.delivery_date}:${m.header_id}`).join(',');
 const result={manifest,eligible:manifest.length,withheld_revoked:withheld,fingerprint_md5:createHash('md5').update(canonical).digest('hex')};
 if(partial) result.coverage={source:'TBR_CLIENTES',sourceCoverage:'unverified',selectedDays:coverage.selectedDays,sourceSha256:coverage.sourceSha256};
 return result;
}
