/**
 * Proposed contract parser only; not imported by the connected application.
 * It must be called exclusively on an authenticated, freshly verified response.
 * Data has not certified or deployed this contract.
 */
export type ProposedEvaluation = {male:number;female:number;evidenceVersion:string};
const obj=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function parseProposedSexedEvaluation(response:unknown,headerId:string,day:string,lineId:string):ProposedEvaluation|null{
 if(!obj(response)||response.source!=='sharepoint_live'||response.complete!==true||
    typeof response.consulted_at!=='string'||!Number.isFinite(Date.parse(response.consulted_at))||!obj(response.order))return null;
 const o=response.order;
 if(o.id!==headerId||o.sales_status!=='Confirmado'||o.delivery_date!==day||o.delivery_date_status!=='available'||!Array.isArray(o.lines)||
    o.lines.length<1||o.lines.length>20)return null;
 if(!o.lines.every(l=>obj(l)&&typeof l.id==='string'&&l.id.length>0)||
    new Set(o.lines.map(l=>(l as Record<string,unknown>).id)).size!==o.lines.length)return null;
 const line=o.lines.find(l=>obj(l)&&l.id===lineId);if(!obj(line))return null;
 if(!['VIVO','VIVO PELADO'].includes(String(line.product_name))||line.bird_type!=='POLLO'||line.unit!=='JABAS')return null;
 const e=line.commercial_evaluation;
 if(!obj(e)||e.status!=='eligible_jabas'||e.source!=='manual_sharepoint_same_version'||e.quantity!==0||
    !count(e.male_quantity)||!count(e.female_quantity)||e.male_quantity+e.female_quantity<1||!Number.isSafeInteger(e.male_quantity+e.female_quantity)||
    typeof e.evidence_revision!=='string'||!/^[a-f0-9]{1,256}$/.test(e.evidence_revision))return null;
 // Reported components must agree; null is never independently interpreted as zero.
 if(line.quantity!==null&&line.quantity!==0)return null;
 if(line.male_quantity!==null&&line.male_quantity!==e.male_quantity)return null;
 if(line.female_quantity!==null&&line.female_quantity!==e.female_quantity)return null;
 return {male:e.male_quantity,female:e.female_quantity,evidenceVersion:e.evidence_revision};
}