// AVZ-PES-05: snapshot del cierre ajustado (FUN-04C) en validación, conciliación y vista del chofer.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,logLevel:'silent',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {parseOperations}=await server.ssrLoadModule('/src/f2Live/operationRecords.ts');
 const {truckDeparture}=await server.ssrLoadModule('/src/f2Live/departureModel.ts');
 const {projectionFromRoute}=await server.ssrLoadModule('/src/features/driverRepartoT2/mobile/serverTransport.ts');
 const base={assignmentId:'a',orderId:'o',lineId:'l',assigned:3,loaded:3,difference:0,pending:0,reason:null};
 const closure=line=>({code:'C-1',trailer:'T',captureIds:['c1'],at:'2026-12-01T12:00:00Z',lines:[line]});
 const ok=line=>!!parseOperations({loadClosures:[closure(line)]});
 assert.ok(ok(base),'cierre histórico sin objetivo');
 assert.ok(ok({...base,operationalTarget:3,targetDifference:0}),'sin ajuste');
 assert.ok(ok({...base,operationalTarget:4,targetDifference:-1,reason:'faltó una'}),'igual al plan y distinto del objetivo: con motivo');
 assert.ok(!ok({...base,operationalTarget:4,targetDifference:-1}),'sin motivo se rechaza');
 assert.ok(!ok({...base,reason:'x'}),'histórico sin diferencia no admite motivo');
 assert.ok(!ok({...base,operationalTarget:4,targetDifference:0}),'diferencia incoherente');
 assert.ok(!ok({...base,targetDifference:0}),'campo suelto');
 assert.ok(ok({...base,loaded:4,difference:1,operationalTarget:4,targetDifference:0,reason:'ajuste'}));
 const captures=[{id:'c1',assignmentId:'a',trailer:'T',crates:3,customer:'Cliente'}],assignments=[{id:'a',trailer:'T',order:'P',customer:'Cliente',assigned:3,target:4}];
 const before=truckDeparture('T',captures,[],[],0,assignments,undefined,{}).reconciliation[0];
 assert.deepEqual([before.assigned,before.target,before.loaded,before.diff,before.state,before.justified],[3,4,3,0,'faltan',false],'antes del cierre usa el objetivo leído y pide motivo');
 const after=truckDeparture('T',captures,[],[closure({...base,operationalTarget:5,targetDifference:-2,reason:'motivo'})],0,assignments,undefined,{reasons:{a:'motivo'}}).reconciliation[0];
 assert.deepEqual([after.target,after.justified],[5,true],'después del cierre manda el snapshot');
 const route=line=>({routeId:'r',closure:{trailer:'T',association:{driverName:'Chofer',vehicleId:'t2:v',plate:'P'},lines:[line]},balances:[],operations:[],routeClosure:null,
  stops:[{stopId:'order:o',orderId:'o',customer:'Cliente',tickets:[],products:[{orderId:'o',originLineId:'l',productCode:'X',productCodeSource:'capture',assignedCrates:3,captures:[{id:'c1',crates:4}]}]}]});
 const first=value=>projectionFromRoute('2026-12-01','d',route(value)).orders[0].lines[0];
 const adjusted=first({...base,loaded:4,difference:1,operationalTarget:4,targetDifference:0,reason:'ajuste'});
 assert.deepEqual([adjusted.programmedQuantity,adjusted.adjustedQuantity,adjusted.loadedQuantity,adjusted.accreditedDifference],[3,4,4,-1],'programado, ajustado y cargado separados');
 assert.equal(first({...base,loaded:4,difference:1,reason:'exceso'}).adjustedQuantity,null,'cierre histórico: no disponible');
 console.log('AVZ_PES_05_PASS: closure snapshot validation, reconciliation and driver projection');
}finally{await server.close();}
