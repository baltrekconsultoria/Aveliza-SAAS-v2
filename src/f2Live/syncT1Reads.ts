/** Antes de consultar T1, el servidor concede la lectura de las rutas de la sede para una jornada ya autorizada a la propia persona.
 *  Una jornada vigente aún sin abrir se abre primero (la misma llamada que hace la pantalla), para no leer antes de estar autorizada.
 *  Si no corresponde o las funciones no están disponibles, se consulta con las concesiones que ya existan: aquí no se decide ningún permiso. */
export async function syncT1Reads(client:{rpc:(name:never,params:never)=>PromiseLike<unknown>},day:string,openDay=false):Promise<void>{
 if(openDay)try{await client.rpc('f2_eval_ensure_day' as never,{p_day:day} as never);}catch{/* Sin apertura rige la autorización que ya exista. */}
 try{await client.rpc('f2_eval_sync_t1_reads' as never,{p_day:day} as never);}catch{/* La lectura posterior informa su propio resultado. */}
}
