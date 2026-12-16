/** Confirmed rule: hens are sold in units; for planning, Doble /6 and Roja /10 rounded up give crates. */
export function henDivisor(product:string|null|undefined,birdType?:string|null):6|10|null{
 const name=((product??'')+' '+(birdType??'')).toLocaleLowerCase('es');
 if(!/gall/.test(name))return null;
 return /doble/.test(name)?6:/roja/.test(name)?10:null;
}
/** Planning crates of a commercial amount, or null when the unit has no confirmed equivalence. The amount itself is never changed. */
export function planningCrates(amount:number,unit:string|null|undefined,product:string|null|undefined,birdType?:string|null):number|null{
 const u=unit?.trim().toUpperCase()??'';
 if(/^JABAS?$/.test(u))return amount;
 const divisor=/^UND?S?$|^UNIDAD(ES)?$/.test(u)?henDivisor(product,birdType):null;
 return divisor?Math.ceil(amount/divisor):null;
}
