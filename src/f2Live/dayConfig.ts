/**
 * PES-F2 B3/B5: opciones habilitadas para la jornada. No modifica el maestro de jabas ni los datos comerciales:
 * solo decide qué se ofrece al pesar y permite variantes de ave y densidad adicionales.
 */
export type BirdKind='M'|'H'|'R'|'D'|'';
export type BirdVariant={code:string;kind:BirdKind;density:number};
export type DayConfig={/** Jabas habilitadas hoy; ausente = todas las activas del maestro. */crates?:string[];/** Variantes deshabilitadas hoy. */offBirds?:string[];/** Variantes agregadas hoy. */added?:BirdVariant[]};

export const BASE_BIRDS:readonly BirdVariant[]=(['M7','M8','M6','H9','H8','H6','R10','D6','H10'] as const).map(code=>({code,kind:code[0] as BirdKind,density:Number(code.slice(1))}));
export const birdKindLabels:Record<BirdKind,string>={M:'Macho',H:'Hembra',R:'Gallina roja',D:'Doble pechuga','':'Sin sexo'};
export const emptyDayConfig:DayConfig={};

const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const codes=(x:unknown,max:number):x is string[]=>Array.isArray(x)&&x.length<=max&&x.every(v=>typeof v==='string'&&/^[A-Z0-9]{1,6}$/.test(v))&&new Set(x).size===x.length;

/** Valida una variante nueva contra las ya disponibles; devuelve el motivo si no se admite. */
export function variantError(input:{code:string;kind:BirdKind;density:number},existing:readonly BirdVariant[]):string|null{
 const code=input.code.trim().toUpperCase();
 if(!/^[A-Z]{1,3}[0-9]{1,2}$/.test(code))return 'El código lleva de 1 a 3 letras y 1 o 2 cifras (por ejemplo H8 o PV2).';
 if(existing.some(v=>v.code===code))return code+' ya existe.';
 if(!Number.isSafeInteger(input.density)||input.density<1||input.density>99)return 'Las aves por jaba van de 1 a 99.';
 const prefix=code.replace(/[0-9]+$/,'');
 if((prefix==='M'||prefix==='H')&&input.kind!==prefix)return 'Un código '+prefix+' corresponde a '+birdKindLabels[prefix]+'.';
 if(/^[MHRD]$/.test(prefix)&&Number(code.slice(1))!==input.density)return 'En '+code+' las aves por jaba deben ser '+Number(code.slice(1))+'.';
 return null;
}
export function parseDayConfig(raw:unknown):DayConfig|null{
 if(raw===undefined)return emptyDayConfig;
 if(!obj(raw))return null;
 if(raw.crates!==undefined&&!codes(raw.crates,100))return null;
 if(raw.offBirds!==undefined&&!codes(raw.offBirds,100))return null;
 const added:BirdVariant[]=[];
 if(raw.added!==undefined){
  if(!Array.isArray(raw.added)||raw.added.length>50)return null;
  for(const item of raw.added){
   if(!obj(item)||typeof item.code!=='string'||typeof item.density!=='number'||!['M','H','R','D',''].includes(String(item.kind)))return null;
   const next={code:item.code,kind:item.kind as BirdKind,density:item.density};
   if(next.code!==next.code.trim().toUpperCase()||variantError(next,[...BASE_BIRDS,...added]))return null;
   added.push(next);
  }
 }
 return raw as DayConfig;
}
export const allVariants=(config:DayConfig):BirdVariant[]=>[...BASE_BIRDS,...(config.added??[])];
export const enabledBirds=(config:DayConfig):BirdVariant[]=>allVariants(config).filter(v=>!config.offBirds?.includes(v.code));
export const crateEnabled=(config:DayConfig,code:string)=>!config.crates||config.crates.includes(code);
export const isEmptyDayConfig=(config:DayConfig)=>!config.crates&&!config.offBirds?.length&&!config.added?.length;
