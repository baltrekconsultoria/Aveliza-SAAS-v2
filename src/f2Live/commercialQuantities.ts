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
 if(component.state==='unknown')return 'Sin pedido';
 return String(component.value)+' '+(unit?.trim()||'(unidad no informada)');
}

export type CommercialScope='quantity'|'sexed'|'unaccredited';
export type CommercialEligibility='eligible'|'empty'|'pending'|'invalid'|'ambiguous';
/** Scope must come from an accredited source. Macho, Hembra and Cantidad are independent; empty means not ordered. */
export function commercialEligibility(line:SalesLine,scope:CommercialScope):CommercialEligibility {
 const c=commercialQuantities(line,'sharepoint_verified');
 if([c.quantity,c.male,c.female].some(field=>field.state==='invalid'))return 'invalid';
 const unit=c.unit?.trim().toUpperCase();if(unit!=='UND'&&unit!=='JABAS')return 'pending';
 const quantity=c.quantity.value??0,male=c.male.value??0,female=c.female.value??0;
 if(quantity===0&&male===0&&female===0)return 'empty';
 if(scope==='unaccredited')return 'pending';
 if(scope==='quantity')return quantity>0?'eligible':'ambiguous';
 return male>0||female>0?'eligible':'ambiguous';
}

/** Classification is accepted only after Data supplies an accredited product mapping. */
export function scopeForAccreditedCategory(category:unknown):CommercialScope {
 switch(category){
  case 'pollo_vivo':case 'pollo_pelado':return 'sexed';
  case 'gallina':case 'brasa':case 'pechuga':case 'pata':return 'quantity';
  default:return 'unaccredited';
 }
}
