// PES-F2 (JSDOM): consecutive captures keep the selections (A3, R7) and the board says where each kg came from (A2). Synthetic data.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement','sessionStorage'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try{
 const {WeighingBoard}=await server.ssrLoadModule('/src/f2Live/WeighingBoard.tsx');
 const plan=(id,customer,delivery)=>({id,trailer:'T-1',customer,orderId:'o-'+id,order:'QA-'+id,product:'Pollo Brasa',crates:15,male:null,female:null,crate:'',departure:1,delivery});
 const plans=[plan('a','Norte',1),plan('b','Centro',2)];
 const reading={scaleId:'BAL-01',weightKg:300,online:true,stable:true,observedAt:'2026-12-01T00:00:00Z'};
 const captured=[],nothing=()=>{};
 let captures=[],annulled=new Set();
 const root=createRoot(document.getElementById('root'));
 const render=()=>act(async()=>root.render(React.createElement(WeighingBoard,{day:'2026-12-01',slotScope:'qa|pesf2',plans,captures,annulled,listed:new Set(),lists:[],readings:[reading],simulatorOn:true,onToggleSimulator:nothing,
  onCapture:(assignmentId,read,crates,tare,extra)=>{captured.push({assignmentId,crates,tare,extra});captures=[...captures,{id:'k'+captured.length,assignmentId,trailer:'T-1',orderId:'o-'+assignmentId,crates,net:read.weightKg-crates*tare,gross:read.weightKg,tarePerCrate:tare,crate:extra.crate,scaleId:read.scaleId,assignmentLabel:'QA',source:'simulator',capturedAt:'2026-12-01T00:00:00Z'}];return null;},
  canAnnul:false,onAnnul:nothing,onCloseList:nothing,supply:[],origins:[],originId:'',onOrigin:nothing,selectedPlan:null,onSelectPlan:nothing,onExit:nothing,ranges:{}})));
 const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],button=text=>all('button').find(x=>x.textContent.trim()===text),click=el=>act(async()=>{assert.ok(el,'control');el.click();});
 const pressed=label=>q('[aria-label="'+label+'"]').getAttribute('aria-pressed')==='true';
 const birdOn=()=>all('[aria-label="Ave y densidad"] button').filter(x=>x.getAttribute('aria-pressed')==='true').map(x=>x.textContent);
 const product=()=>q('[aria-label="Producto de la pesada"]').textContent;
 const weigh=async quantity=>{await click(q('[aria-label="Captura balanza 1"]'));await click(button(quantity));await click(button('AGREGAR A LISTA 2'));await render();};
 await render();

 await click(all('[data-f2-truck-orders] button').find(x=>x.textContent.includes('Centro')));
 await click(q('[aria-label="Jaba JA"]'));await click(button('M 7'));
 const chosen=product();
 await weigh('5');
 assert.equal(captured.length,1,q('[role="status"]').textContent);
 assert.ok(pressed('Jaba JA'),'the crate type stays selected');assert.deepEqual(birdOn(),['M 7'],'bird and density stay selected');assert.equal(product(),chosen,'the order line stays selected');
 assert.equal(q('[aria-label="Cantidad"]').textContent,'0','the quantity is asked again');

 await weigh('3');
 assert.equal(captured.length,2,q('[role="status"]').textContent);
 assert.deepEqual(captured.map(c=>c.assignmentId),['b','b']);
 assert.deepEqual(captured.map(c=>c.extra.crate),['JA','JA']);
 assert.deepEqual(captured.map(c=>c.extra.bird),['M7','M7']);
 assert.equal(captured[0].tare,captured[1].tare);
 assert.deepEqual(captured.map(c=>c.crates),[5,3]);
 const list=()=>q('[aria-label="Lista 2"]'),kgSource=()=>list().querySelector('[data-f2-kg-source]')?.textContent??null,marks=()=>[...list().querySelectorAll('[data-f2-row-source]')].map(x=>x.textContent).join('');
 assert.equal(q('[aria-label="Lista 1"] [data-f2-kg-source]'),null,'an empty list claims no source');
 assert.equal(kgSource(),'kg simulados');assert.equal(marks(),'SS');
 captures=[...captures,{...captures[0],id:'h1',source:'hardware'}];await render();
 assert.equal(kgSource(),'kg MIXTOS: físicos y simulados');assert.equal(marks(),'SSF','each weighing says its source');
 annulled=new Set(['h1']);await render();assert.equal(kgSource(),'kg simulados','an annulled weighing does not count');assert.equal(marks(),'SSF');
 annulled=new Set(['k1','k2']);await render();assert.equal(kgSource(),'kg físicos (evaluación)');
 await act(async()=>root.unmount());
 console.log('AVZ_PESF2_RETENTION_PASS');
}finally{await server.close();}
