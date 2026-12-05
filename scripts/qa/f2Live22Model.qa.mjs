import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const {adjustPurchase,distribute,assign,capture,totals}=await server.ssrLoadModule('/src/f2Live22Demo/model.ts');
 const {initialDemo}=await server.ssrLoadModule('/src/f2Live22Demo/fixture.ts');
 let s=initialDemo;
 s=adjustPurchase(s,25).state;
 assert.equal(s.supplies[0].guide,30);assert.equal(s.supplies[0].adjusted,25);assert.equal(s.demands[0].original,30);
 s=distribute(s,25).state;assert.equal(totals(s).missing,5);assert.equal(s.demands[0].original,30);
 s=assign(s,'a','CAMIÓN A',15).state;s=assign(s,'b','CAMIÓN B',10).state;
 assert.equal(totals(s).assigned,25);assert.equal(totals(s).weighed,0);assert.equal(assign(s,'c','C',1).ok,false);
 assert.equal(distribute(s,24).ok,false);
 s=capture(s,'capture-a','a',12,80,8,'1').state;s=capture(s,'capture-b','b',10,70,7,'2').state;
 assert.equal(totals(s).weighed,22);assert.equal(s.weighings[0].source,'simulated');assert.equal(s.weighings[0].grossKg-s.weighings[0].tareKg,72);
 assert.equal(capture(s,'over','a',4,10,1,'1').ok,false);assert.equal(capture(s,'bad','a',1,2,2,'1').ok,false);
 const substitution=adjustPurchase(initialDemo,25,'otro-producto-ficticio','tipo-ejemplo');assert.equal(substitution.ok,true);assert.equal(substitution.state.supplies[0].guideProduct,'producto-ficticio');assert.equal(substitution.state.supplies[0].crateType,'tipo-ejemplo');assert.equal(distribute(substitution.state,25).ok,false);
 assert.equal(distribute(initialDemo,31).ok,false);assert.equal(adjustPurchase(initialDemo,-1).ok,false);
 assert.equal(totals(s).missing,5);assert.equal(initialDemo.supplies[0].adjusted,30);assert.equal(initialDemo.weighings.length,0);
 console.log('F2_LIVE22_MODEL_PASS: guide, adjustment, demand, distribution, allocations and simulated execution remain distinct');
}finally{await server.close();}