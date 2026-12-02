import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
process.env.VITE_AUTH_MODE='supabase';process.env.VITE_QA_MODE='false';process.env.VITE_SUPABASE_URL='https://tvwjtuotawpamkgtiote.supabase.co';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_synthetic_test';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
for(const name of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement'])Object.defineProperty(globalThis,name,{value:dom.window[name],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.fetch=async()=>{throw Error('unexpected network')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true},appType:'custom'});
let root,client;
try{
 const {supabase}=await server.ssrLoadModule('/src/lib/supabase.ts');client=supabase;
 const {VerifiedSalesCandidates,parseCandidates,parseVerifiedOrder}=await server.ssrLoadModule('/src/f2Live/VerifiedSalesCandidates.tsx');
 const actor='actor',session={access_token:'synthetic',user:{id:actor,role:'authenticated',is_anonymous:false}};
 supabase.auth.getSession=async()=>({data:{session},error:null});supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
 const candidates={source:'replica_header_candidates',complete_orders:false,header_synced_at:null,candidates:[{header_id:'123',display_label:'PED-TEST',customer_name:'Cliente test',sales_status:null,source_modified_at:null}]};
 const line={id:'line-1',product_name:'Producto test',unit:'aves',supplier_name:null,bird_type:null,quantity:5,presale_quantity:null};
 const verified={source:'sharepoint_live',consulted_at:'2026-12-01T12:00:00Z',complete:true,order:{id:'123',display_label:'PED-TEST',customer_name:'Cliente test',sales_status:null,lines:[line]}};
 assert.ok(parseCandidates(candidates));assert.equal(parseCandidates({...candidates,complete_orders:true}),null);assert.ok(parseVerifiedOrder(verified,'123'));assert.equal(parseVerifiedOrder(verified,'124'),null);assert.equal(parseVerifiedOrder({...verified,complete:false},'123'),null);const lines=Array.from({length:21},(_,i)=>({...line,id:`line-${i}`}));assert.ok(parseVerifiedOrder({...verified,order:{...verified.order,lines:lines.slice(0,20)}},'123'));assert.equal(parseVerifiedOrder({...verified,order:{...verified.order,lines}},'123'),null);assert.equal(parseVerifiedOrder({...verified,order:{...verified.order,lines:[line,line]}},'123'),null);
 let error=409,selected=null,invalidated=0;supabase.rpc=async(name,args)=>{assert.equal(name,'p07_sales_candidates_read');assert.equal(args.p_search,'PED-TEST');return {data:candidates,error:null}};Object.defineProperty(supabase,'functions',{configurable:true,value:{invoke:async(name,options)=>{assert.equal(name,'p07-verified-order-read');assert.equal(options.body.header_id,'123');return error?{data:null,error:{context:{status:error}}}:{data:verified,error:null}}}});
 function Harness(){const [order,setOrder]=React.useState(null);return React.createElement(VerifiedSalesCandidates,{actor,selected:order,onSelect:o=>{selected=o;setOrder(o)},onInvalidate:()=>{invalidated++;selected=null;setOrder(null)},onClearSelection:()=>{selected=null;setOrder(null)},onAssign:()=>{},canPlan:true})}
 root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(Harness)));
 const click=async t=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===t);assert.ok(b,t);await act(async()=>b.click())};
 const input=document.querySelector('input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'PED-TEST');await act(async()=>input.dispatchEvent(new Event('input',{bubbles:true})));
 await click('Buscar candidatos');await click('Verificar pedido');assert.match(document.body.textContent,/no pudo verificarse completo/);assert.equal(selected,null);
 error=0;await click('Verificar pedido');assert.equal(selected.id,'123');assert.match(document.body.textContent,/Pedido verificado en SharePoint/);assert.ok([...document.querySelectorAll('button')].some(b=>b.textContent.includes('Continuar a asignación')));
 error=409;await click('Verificar pedido');assert.equal(selected,null);assert.doesNotMatch(document.body.textContent,/Pedido verificado en SharePoint/);error=0;await click('Verificar pedido');assert.equal(selected.id,'123');error=403;await click('Verificar pedido');assert.equal(selected,null);assert.equal(invalidated,1);assert.match(document.body.textContent,/no tiene acceso/);
 const {SalesWorkspace}=await server.ssrLoadModule('/src/f2Live/SalesWorkspace.tsx');error=0;
 supabase.rpc=async(name,args)=>name==='p07_sales_orders_read'?{data:{baseline_ready:false,total:0,last_header_sync_at:null,last_detail_sync_at:null,orders:[]},error:null}:{data:candidates,error:null};
 function WorkspaceHarness(){const [view,setView]=React.useState('sales');return React.createElement(SalesWorkspace,{actor,view,canPlan:true,onNavigate:setView})}
 await act(async()=>{root.render(React.createElement(WorkspaceHarness));await new Promise(r=>setTimeout(r,0));});assert.match(document.body.textContent,/no tiene una carga inicial completa/);assert.equal(document.querySelector('[aria-label="Buscar por pedido o cliente"]'),null);assert.ok(document.querySelector('[aria-label="Buscar candidatos de pedido"]'));await click('Buscar candidatos');await click('Verificar pedido');assert.match(document.body.textContent,/no tiene una carga inicial completa/);await click('Continuar a asignación de jabas');assert.match(document.body.textContent,/PED-TEST/);assert.match(document.body.textContent,/Asignación de jabas al tráiler/);
 console.log('F2_LIVE_VERIFIED_CANDIDATES_PASS: authenticated candidate, incomplete refusal, verified selection, 403 clears');
}finally{if(root)await act(async()=>root.unmount());if(client)await client.auth.dispose();await server.close();dom.window.close();}
