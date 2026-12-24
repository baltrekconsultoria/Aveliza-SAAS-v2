/** Antes de consultar T1, el servidor concede la lectura de las rutas de la sede para una jornada ya autorizada a la propia persona.
 *  Si no corresponde o la función no está disponible, se consulta con las concesiones que ya existan: aquí no se decide ningún permiso. */
export async function syncT1Reads(client:{rpc:(name:never,params:never)=>PromiseLike<unknown>},day:string):Promise<void>{
 try{await client.rpc('f2_eval_sync_t1_reads' as never,{p_day:day} as never);}catch{/* La lectura posterior informa su propio resultado. */}
}
