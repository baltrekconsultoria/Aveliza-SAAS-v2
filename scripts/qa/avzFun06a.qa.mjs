// AVZ-FUN-06A: borrador del pedido adicional desde Pesadas (lógica de pantalla, sin persistencia).
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,logLevel:'silent',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});
try{
 const m=await server.ssrLoadModule('/src/f2Live/additionalOrder.ts');
 assert.deepEqual(m.dayCustomers(['Zeta','  cliente  qa ','Cliente QA',null,'']),[{key:'cliente qa',name:'cliente qa'},{key:'zeta',name:'Zeta'}]);
 assert.deepEqual(m.openTrucks(['A','B','A','C'],new Set(['B']),new Set(['C'])),['A']);
 const reading={scaleId:'BAL-01',weightKg:100,online:true,stable:true,source:'simulator'};
 const input={row:1,product:'P',bird:'M7',crate:'JC',crates:4,tarePerCrate:7,reading,at:'2026-12-03T00:00:00.000Z'};
 const ok=m.draftWeighing(input);
 assert.equal(ok.net,72);assert.equal(ok.units,28);
 assert.equal(m.draftWeighing({...input,bird:''}).units,null);
 for(const [change,text] of [[{product:''},'producto'],[{crate:'SE'},'envase'],[{tarePerCrate:undefined},'envase'],[{crates:0},'jabas'],[{crates:1.5},'jabas'],
  [{reading:undefined},'balanza'],[{reading:{...reading,stable:false}},'balanza'],[{reading:{...reading,online:false}},'balanza'],[{crates:15},'tara']])
  assert.match(m.draftWeighing({...input,...change}),new RegExp(text,'i'),JSON.stringify(change));
 const rows=[ok,{...ok,row:2,crates:2,units:14,gross:50,net:36},{...ok,row:3,bird:'',units:null}];
 const sum=m.summarize(rows);
 assert.deepEqual(sum.map(s=>[s.bird,s.weighings,s.crates,s.units,s.net]),[['',1,4,null,72],['M7',2,6,42,108]]);
 assert.equal(m.summarize([ok,{...ok,row:2,units:null}])[0].units,null);
 assert.deepEqual(m.summarize([]),[]);
 console.log('AVZ_FUN_06A_DRAFT_PASS');
}finally{await server.close();}
