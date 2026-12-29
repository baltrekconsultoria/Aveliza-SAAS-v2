// AVZ-FUN-04D: aviso previo a la pesada sobre líneas sin relación QA activa.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,logLevel:'silent',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {relationGaps}=await server.ssrLoadModule('/src/f2Live/qaRelations.ts');
 const rel=(lineId,state,reason=null,originRowId='')=>({orderId:'o',lineId,originRowId,state,reason});
 const line=(lineId,originRowIds=[])=>({orderId:'o',lineId,originRowIds,label:lineId});
 const relations=[rel('a','active'),rel('b','blocked','LINE_PRODUCT_CHANGED'),rel('c','revoked','REVOKED'),rel('d','pending')];
 assert.deepEqual(relationGaps(relations,[line('a'),line('a')]),[],'línea activa, sin aviso');
 assert.deepEqual(relationGaps(relations,[line('b'),line('c'),line('d'),line('e')]).map(g=>g.reason),
  ['cambió el producto o el tipo de ave','la relación fue revocada','aprobada, pendiente de que el servidor verifique la línea','sin relación aprobada']);
 assert.deepEqual(relationGaps(relations,[line('a',['r1'])]).map(g=>g.reason),['la relación aprobada no cubre el origen asignado']);
 assert.deepEqual(relationGaps([rel('a','active',null,'r1')],[line('a',['r1'])]),[]);
 console.log('AVZ_FUN_04D_UI_PASS');
}finally{await server.close();}
