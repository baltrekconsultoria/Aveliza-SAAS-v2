import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {distribute,assign,capture,totals,transfer,release,reorder}=await server.ssrLoadModule('/src/f2Live22Demo/model.ts');
 const {initialSession,adjustDemo,planningDemo}=await server.ssrLoadModule('/src/f2Live22Demo/operationalSession.ts');
 const {initialDemo}=await server.ssrLoadModule('/src/f2Live22Demo/fixture.ts');
 let session=initialSession(initialDemo);const policy={simulation:true,actor:'Ejemplo',role:'weigher',permissions:['adjust_load'],blocked:false,later_movement:false};
 session=adjustDemo(session,policy,25,'Ajuste de ejemplo','a1','2026-01-01T12:00:00Z').session;
 assert.equal(session.snapshot.supplies[0].adjusted,30);assert.equal(planningDemo(session).supplies[0].adjusted,25);assert.equal(session.events.adjustments[0].difference,-5);
 let s=session.snapshot;assert.equal(s.supplies[0].guide,30);assert.equal(s.demands[0].original,30);
 s=distribute(s,25).state;assert.equal(totals(s).missing,5);assert.equal(s.demands[0].original,30);
 let multi=structuredClone(s);multi.demands.push({...multi.demands[0],id:'demanda-2',sourceLineId:'linea-2',orderId:'pedido-2',original:7});multi.distributions.push({...multi.distributions[0],id:'distribucion-2',demandId:'demanda-2',quantity:7});
 multi=assign(multi,'multi-a','CAMIÓN A',3,multi.version,'distribucion').state;multi=assign(multi,'multi-b','CAMIÓN A',4,multi.version,'distribucion-2').state;
 assert.deepEqual(multi.sequences.orders.map(x=>x.orderId),['pedido-ficticio','pedido-2']);assert.equal(totals(multi).demand,37);
 multi=reorder(multi,'orders','pedido-2',-1,'CAMIÓN A').state;assert.equal(multi.sequences.orders.find(x=>x.orderId==='pedido-2').position,1);
 multi=transfer(multi,'multi-b','CAMIÓN B').state;assert.ok(multi.sequences.orders.some(x=>x.truckId==='CAMIÓN B'&&x.orderId==='pedido-2'));
 multi=release(multi,'multi-a',3).state;assert.ok(!multi.sequences.orders.some(x=>x.truckId==='CAMIÓN A'&&x.orderId==='pedido-ficticio'));assert.ok(multi.sequences.orders.some(x=>x.orderId==='pedido-2'));
 let partial=assign(s,'partial','CAMIÓN A',10).state;assert.equal(assign(partial,'bad','CAMIÓN B',16).ok,false);assert.equal(assign(partial,'late','CAMIÓN B',1,partial.version-1).ok,false);partial=release(partial,'partial',3).state;assert.equal(totals(partial).unassigned,18);partial=transfer(partial,'partial','CAMIÓN B').state;assert.equal(partial.assignments[0].truck,'CAMIÓN B');assert.equal(partial.sequences.orders.find(x=>x.truckId==='CAMIÓN B').orderId,'pedido-ficticio');partial=reorder(partial,'zones','Zona ejemplo B',-1).state;assert.equal(partial.sequences.zones.find(x=>x.position===1).zoneId,'Zona ejemplo B');
 s=assign(s,'a','CAMIÓN A',15).state;s=assign(s,'b','CAMIÓN B',10).state;
 assert.equal(totals(s).assigned,25);assert.equal(totals(s).weighed,0);assert.equal(assign(s,'c','C',1).ok,false);
 assert.equal(distribute(s,24).ok,false);
 s=capture(s,'capture-a','a',12,80,8,'1').state;s=capture(s,'capture-b','b',10,70,7,'2').state;
 assert.equal(totals(s).weighed,22);assert.equal(s.weighings[0].source,'simulated');assert.equal(s.weighings[0].grossKg-s.weighings[0].tareKg,72);
 const incident=capture(s,'over','a',4,10,1,'1');assert.equal(incident.ok,true);assert.equal(incident.state.weighings.at(-1).incidence,true);assert.equal(totals(incident.state).weighed,26);assert.equal(transfer(incident.state,'a','C').ok,false);assert.equal(release(incident.state,'a',1).ok,false);assert.equal(capture(s,'bad','a',1,2,2,'1').ok,false);
 assert.equal(distribute(initialDemo,31).ok,false);assert.equal(adjustDemo(session,policy,-1,'Motivo','a2','2026-01-01T12:01:00Z').ok,false);
 assert.equal(totals(s).missing,5);assert.equal(initialDemo.supplies[0].adjusted,30);assert.equal(initialDemo.weighings.length,0);
 console.log('F2_LIVE22_MODEL_PASS: guide, adjustment, demand, distribution, allocations and simulated execution remain distinct');
}finally{await server.close();}
