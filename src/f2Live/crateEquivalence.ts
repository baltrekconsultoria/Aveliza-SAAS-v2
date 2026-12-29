/** Reglas de carga confirmadas: gallina Doble /6 y Roja /10 redondeando arriba; pavo, 2 unidades por jaba.
 *  El tipo puede venir en el producto, el ave o el proveedor (Gallina y Pavo se registran como proveedor). */
export function crateDivisor(product:string|null|undefined,birdType?:string|null,supplier?:string|null):2|6|10|null{
 const name=[product,birdType,supplier].map(v=>v??'').join(' ').toLocaleLowerCase('es');
 if(/pavo/.test(name))return 2;
 // El ave 'Roja' o 'Doble' es gallina aunque ningún campo lo diga (misma clasificación que compras y Power BI).
 const ave=(birdType??'').trim().toLocaleLowerCase('es');
 if(ave==='doble')return 6;
 if(ave==='roja')return 10;
 if(!/gall/.test(name))return null;
 return /doble/.test(name)?6:/roja/.test(name)?10:null;
}
export const isUnitCount=(unit:string|null|undefined)=>/^(UND?S?|UNIDAD(ES)?)$/.test(unit?.trim().toUpperCase()??'');
type DivisorLine={product_name?:string|null;bird_type?:string|null;supplier_name?:string|null;purchase_densities?:readonly number[]};
/** Aves por jaba de una línea en unidades: regla fija de gallina o pavo y, para el pollo, la densidad de la compra
 *  cuando es una sola. Con varias densidades no se elige ninguna. El servidor repite la misma regla. */
export function lineDivisor(line:DivisorLine):number|null{
 const fixed=crateDivisor(line.product_name,line.bird_type,line.supplier_name);
 if(fixed||/gall|pavo/i.test([line.product_name,line.bird_type,line.supplier_name].join(' ')))return fixed;
 return line.purchase_densities?.length===1?line.purchase_densities[0]:null;
}
/** Los pedidos en kilos salen del stock de brasa: no se asignan a camiones T2 (decisión funcional 18/12). */
export const isKilos=(unit:string|null|undefined)=>/^(KGS?|KILOS?|KILOGRAMOS?)$/.test(unit?.trim().toUpperCase()??'');
/** Jabas de una carga en unidades: cada componente (macho, hembra, general) redondea por separado hacia arriba. */
export const loadCrates=(load:{m:number;h:number;s:number},divisor:number)=>Math.ceil(load.m/divisor)+Math.ceil(load.h/divisor)+Math.ceil(load.s/divisor);
/** Planning crates of a commercial amount, or null when the unit has no confirmed equivalence. The amount itself is never changed.
 *  Con macho y hembra se llama una vez por sexo para redondear cada uno por separado. */
export function planningCrates(amount:number,unit:string|null|undefined,product:string|null|undefined,birdType?:string|null,supplier?:string|null,densities?:readonly number[]):number|null{
 if(/^JABAS?$/.test(unit?.trim().toUpperCase()??''))return amount;
 const divisor=isUnitCount(unit)?lineDivisor({product_name:product,bird_type:birdType,supplier_name:supplier,purchase_densities:densities}):null;
 if(!divisor)return null;
 return Math.ceil(amount/divisor);
}
/** Jabas de una línea repartida entre proveedores: se calcula sobre el acumulado para que la distribución no duplique jabas. */
export function splitCrates(amounts:readonly number[],unit:string|null|undefined,product:string|null|undefined,birdType?:string|null,supplier?:string|null,densities?:readonly number[]):number[]|null{
 if(planningCrates(amounts.reduce((a,b)=>a+b,0),unit,product,birdType,supplier,densities)===null)return null;
 if(!isUnitCount(unit))return [...amounts];
 const divisor=lineDivisor({product_name:product,bird_type:birdType,supplier_name:supplier,purchase_densities:densities})!;
 let sum=0;return amounts.map(amount=>{const before=Math.ceil(sum/divisor);sum+=amount;return Math.ceil(sum/divisor)-before;});
}
/** Cantidad general is independent of M/H. With M/H it is demand only for hens or Brasa and when it does not repeat M+H;
 * otherwise its source is ambiguous and only that component is not assignable. */
export function verifiedGeneral(quantity:number,male:number,female:number,product:string|null|undefined,birdType?:string|null,supplier?:string|null):number{
 if(male+female===0)return quantity;
 return /gallina|brasa|pechuga|pata/i.test([product,birdType,supplier].map(v=>v??'').join(' '))&&quantity!==male+female?quantity:0;
}
