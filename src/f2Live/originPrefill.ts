/**
 * Datos que el origen de abastecimiento ya tiene registrados, para no volver a elegirlos al pesar.
 * Sexo o tipo de ave: solo si el nombre del producto de la ruta lo dice. Densidad: la de la línea de ruta.
 * Envase: el registrado en la recepción del tráiler, y solo se precarga si es uno.
 * Describe el producto recibido, no lo que pidió el cliente, y no acredita recepción ni saldo.
 */
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {effectiveAdjustments,type CrateMix,type LoadAdjustment} from './LoadAdjustments';
import {trailerState,type TrailerEvent} from './trailerRecords';

export type SupplyRow=PurchaseRow&{mix?:readonly CrateMix[]};
export type BirdKind='M'|'H'|'R'|'D'|'';
export type OriginFacts={kind:BirdKind;density:number|null;bird:string;crate:string;crateOptions:string[]};

export function originKind(product:string):BirdKind{
 const male=/macho/i.test(product),female=/hembra/i.test(product);
 if(male||female)return male&&female?'':male?'M':'H';
 const red=/roja/i.test(product),double=/doble/i.test(product);
 return red===double?'':red?'R':'D';
}
export function originFacts(row:{product:string;density?:number|null;mix?:readonly CrateMix[]},birds:readonly string[],crates:readonly string[]):OriginFacts{
 const kind=originKind(row.product),density=row.density&&row.density>0?row.density:null;
 const code=kind&&density!==null?kind+density:'';
 const crateOptions=[...new Set((row.mix??[]).filter(c=>c.crates!==0&&crates.includes(c.type)).map(c=>c.type))];
 return {kind,density,bird:birds.includes(code)?code:'',crate:crateOptions.length===1?crateOptions[0]:'',crateOptions};
}
/** Lo que el origen permite elegir: con sexo o tipo informado, solo esa letra (y esa densidad, si hay botón para ella). */
export function allowedBirds(facts:OriginFacts,birds:readonly string[]):readonly string[]{
 if(!facts.kind)return birds;
 if(facts.bird)return [facts.bird];
 const own=birds.filter(b=>b[0]===facts.kind);
 return own.length?own:birds;
}
export type OrderRequest={male:number|null;female:number|null;crates:number;perCrate?:number|null;crate:string};
/** Diferencias entre lo que pide el pedido y lo que informa el origen. Se informan; no se traducen nombres comerciales. */
export function originMismatches(facts:OriginFacts,request:OrderRequest):string[]{
 const out:string[]=[];
 if(facts.kind==='M'&&(request.male===0||request.female===request.crates))out.push('El pedido pide hembra y el origen es macho.');
 if(facts.kind==='H'&&(request.female===0||request.male===request.crates))out.push('El pedido pide macho y el origen es hembra.');
 if(facts.density!==null&&request.perCrate&&request.perCrate!==facts.density)out.push('El pedido pide '+request.perCrate+' aves por jaba y el origen registra '+facts.density+'.');
 if(request.crate&&facts.crateOptions.length&&!facts.crateOptions.includes(request.crate))out.push('La asignación indica jaba '+request.crate+' y la recepción registra '+facts.crateOptions.join(' y ')+'.');
 return out;
}
/** Jabas registradas en la recepción para esa línea: cierre del tráiler, registro posterior o ajuste anterior. */
export function crateMixOf(row:PurchaseRow,events:readonly TrailerEvent[],adjustments:readonly LoadAdjustment[]):readonly CrateMix[]{
 const state=row.routeId?trailerState(events,row.routeId):null;
 return state?.closed?.lines.find(l=>l.product===row.product)?.mix??state?.mix.get(row.product)
  ??effectiveAdjustments(adjustments).find(a=>a.rowId===row.id)?.lines.find(l=>l.product===row.product)?.mix??[];
}
