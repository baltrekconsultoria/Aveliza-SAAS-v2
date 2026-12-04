import type {SalesLine} from './SalesRead';
export type CommercialComponent={state:'reported'|'unknown'|'not_projected'|'invalid';value:number|null};
export type CommercialOrigin='sharepoint_verified'|'authorized_replica';
function component(line:SalesLine,key:'quantity'|'male_quantity'|'female_quantity'):CommercialComponent{
 if(!Object.hasOwn(line,key))return {state:'not_projected',value:null};
 const value=line[key];
 if(value===null||value===undefined)return {state:'unknown',value:null};
 if(typeof value!=='number'||!Number.isFinite(value)||value<0)return {state:'invalid',value:null};
 return {state:'reported',value};
}
/** Independent confirmed components; null does not prove a blank source field. */
export function commercialQuantities(line:SalesLine,origin:CommercialOrigin){
 return {origin,unit:line.unit,quantity:component(line,'quantity'),male:component(line,'male_quantity'),female:component(line,'female_quantity')};
}
export function commercialComponentLabel(component:CommercialComponent,unit:string|null){
 if(component.state==='not_projected')return 'No proyectado';
 if(component.state==='invalid')return 'Invalido';
 if(component.state==='unknown')return 'No acreditado';
 return String(component.value)+' '+(unit?.trim()||'(unidad no informada)');
}

export type CommercialScope='quantity'|'sexed'|'unaccredited';
export type CommercialEligibility='eligible'|'empty'|'pending'|'invalid'|'ambiguous';
/** Scope must come from an accredited source. Never infer it from names or nulls. */
export function commercialEligibility(line:SalesLine,scope:CommercialScope):CommercialEligibility {
 const c=commercialQuantities(line,'sharepoint_verified'),fields=[c.quantity,c.male,c.female];
 if(fields.some(field=>field.state==='invalid'))return 'invalid';
 if(fields.some(field=>field.state!=='reported'))return 'pending';
 const unit=c.unit?.trim().toUpperCase();if(unit!=='UND'&&unit!=='JABAS')return 'pending';
 const quantity=c.quantity.value!,male=c.male.value!,female=c.female.value!;
 if(quantity>0&&(male>0||female>0))return 'ambiguous';
 if(quantity===0&&male===0&&female===0)return 'empty';
 if(scope==='unaccredited')return 'pending';
 if(scope==='quantity')return quantity>0?'eligible':'ambiguous';
 return male>0||female>0?'eligible':'ambiguous';
}
