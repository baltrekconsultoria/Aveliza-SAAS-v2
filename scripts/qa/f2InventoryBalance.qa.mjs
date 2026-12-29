import assert from 'node:assert/strict';import {createServer} from 'vite';
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try{
 const {inventoryAsOf,mobileAsOf,operatingDay}=await server.ssrLoadModule('/src/f2Live/inventoryBalance.ts');
 const {emptyOperations}=await server.ssrLoadModule('/src/f2Live/operationRecords.ts');
 // Corte configurable en hora de Lima.
 assert.equal(operatingDay('2026-12-02T04:59:00Z'),'2026-12-01');assert.equal(operatingDay('2026-12-02T05:00:00Z'),'2026-12-02');
 assert.equal(operatingDay('2026-12-02T07:00:00Z',180),'2026-12-01');assert.equal(operatingDay('x'),null);
 const reception=(id,at,kg)=>({id,rowId:'row',routeId:'route-'+id,route:'R',supplier:'ALFA',product:'Pollo Macho',destination:'fijo',crates:10,crateType:'JA',birds:70,tarePerCrate:6.2,gross:kg+62,net:kg,deadBirds:0,deadKg:0,at});
 const one={...emptyOperations(),receptions:[reception('1','2026-12-01T15:00:00Z',180)]},two={...emptyOperations(),receptions:[reception('2','2026-12-02T15:00:00Z',200)]};
 // El saldo se conserva entre jornadas y sin conteo no se acredita como existencia.
 const [day1]=inventoryAsOf([one,two],'2026-12-01'),[day2]=inventoryAsOf([one,two,two],'2026-12-02');
 assert.deepEqual([day1.kg,day1.anchored],[180,false]);assert.deepEqual([day2.kg,day2.birds,day2.crates],[380,140,20]);
 assert.deepEqual(day2.lots.map(l=>[l.lot,l.day,l.kg]),[['route-1','2026-12-01',180],['route-2','2026-12-02',200]]);
 // Un conteo fisico ancla el saldo y muestra la merma.
 const counted={...emptyOperations(),stockCounts:[{id:'c',destination:'fijo',supplier:'ALFA',product:'Pollo Macho',kg:370,birds:139,crates:20,at:'2026-12-02T20:00:00Z'}]};
 const [closed]=inventoryAsOf([one,two,counted],'2026-12-02');
 assert.deepEqual([closed.kg,closed.anchored,closed.shrinkKg],[370,true,-10]);
 assert.deepEqual(inventoryAsOf([],'2026-12-02'),[]);
 // El conteo inicial ancla sin generar merma.
 const [opening]=inventoryAsOf([{...emptyOperations(),stockCounts:[{id:'i',destination:'fijo',supplier:'BETA',product:'Pollo',kg:50,birds:20,crates:3,at:'2026-12-01T15:00:00Z'}]}],'2026-12-01');
 assert.deepEqual([opening.kg,opening.anchored,opening.shrinkKg],[50,true,null]);
 // Lo devuelto que sigue en el camion es el almacen movil.
 const back={...emptyOperations(),returns:[{id:'d',captureId:'x',customer:'C',supplier:'ALFA',product:'Pollo',crates:2,crateType:'JA',birds:14,tarePerCrate:6.2,gross:55,net:42.6,reason:'r',at:'2026-12-01T16:00:00Z'}]};
 assert.deepEqual(mobileAsOf([back],'2026-12-01').map(m=>[m.crates,m.net]),[[2,42.6]]);assert.deepEqual(mobileAsOf([back],'2026-11-30'),[]);
 console.log('F2_INVENTORY_BALANCE_PASS: cut, carry-over, lots, unknown initial stock');
}finally{await server.close();}
