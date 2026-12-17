// Prueba integrada única del incremento 17/12 (datos sintéticos, sin red, sin cerrar tráileres reales):
// cinco rutas de Bambúes, pedidos y zona comercial de Bambúes, teléfono, M/H al alza y a la baja con alerta,
// cierre sin recepción, persistencia y protección posterior. Cada eje ejecuta su prueba especializada.
import {spawnSync} from 'node:child_process';
const axes=[
 ['cinco rutas de Bambúes y administrador','scripts/qa/f2DaySupply.qa.mjs'],
 ['zona comercial Bambúes (ATE+BAMBUES+BRASA+SJL, vacío sin asignar)','scripts/qa/f2CommercialSites.qa.mjs'],
 ['zona, teléfono único, ambiguo o inexistente; permisos por pedido','scripts/qa/p07VerifiedReadDates.qa.mjs'],
 ['M/H: alerta al alza y a la baja, confirmación y guardado','scripts/qa/f2GridEditing.qa.mjs'],
 ['cierre sin recepción y protección posterior','scripts/qa/f2Operations.qa.mjs'],
 ['persistencia de la evaluación','scripts/qa/f2EvaluationPersistence.qa.mjs'],
 ['tráileres sincronizados','scripts/qa/f2TrailerSync.qa.mjs'],
];
const started=Date.now();let failed=0;
for(const [axis,file] of axes){
 const t=Date.now(),r=spawnSync(process.execPath,['--import','tsx',file],{encoding:'utf8'});
 const ok=r.status===0;if(!ok)failed++;
 console.log((ok?'OK   ':'FALLA')+' '+axis+' ('+((Date.now()-t)/1000).toFixed(1)+' s)');if(!ok)console.log((r.stdout+r.stderr).split('\n').slice(-6).join('\n'));
}
console.log((failed?'F2_INCREMENT_INTEGRATED_FAIL ':'F2_INCREMENT_INTEGRATED_PASS ')+'ejes='+axes.length+' tiempo='+((Date.now()-started)/1000).toFixed(1)+' s');
process.exit(failed?1:0);
