// AVZ-PES-03 (JSDOM): selector de camiones confirmados, lista flotante, detalle del pedido y precarga sin asumir datos. Datos sintéticos.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try{
 const {WeighingBoard,presetBird}=await server.ssrLoadModule('/src/f2Live/WeighingBoard.tsx');
 const plan=(id,trailer,customer,over={})=>({id,trailer,customer,orderId:'o-'+customer,order:'QA-'+customer,product:'Pollo Brasa',crates:4,male:4,female:0,crate:'JC',supplier:'Proveedor QA',departure:trailer==='T-1'?1:2,delivery:1,perCrate:8,...over});
 const plans=[plan('a','T-1','Norte'),plan('b','T-1','Centro',{delivery:2,male:2,female:2,perCrate:null,crate:''}),plan('c','T-2','Sur',{male:0,female:4,perCrate:7})];
 assert.equal(presetBird(plans[0]),'M8');assert.equal(presetBird(plans[1]),'','sin densidad no se preselecciona');assert.equal(presetBird(plans[2]),'','densidad sin botón de ave no se inventa');
 assert.equal(presetBird(plan('d','T-1','X',{male:2,female:2})),'','mezcla de sexos no se preselecciona');
 const captures=[{id:'k1',assignmentId:'a',trailer:'T-1',orderId:'o-Norte',lineId:'l',crates:1,net:20,gross:27,tarePerCrate:7,crate:'JC',scaleId:'BAL-01',assignmentLabel:'QA',source:'simulator',capturedAt:'2026-12-01T00:00:00Z'}];
 const selected=[],nothing=()=>{};
 const root=createRoot(document.getElementById('root'));
 await act(async()=>root.render(React.createElement(WeighingBoard,{day:'2026-12-01',plans,captures,annulled:new Set(),listed:new Set(),lists:[],readings:[],simulatorOn:false,onToggleSimulator:nothing,onCapture:()=>null,canAnnul:false,onAnnul:nothing,onCloseList:nothing,supply:[],adjustments:[],origins:[],originId:'',onOrigin:nothing,selectedPlan:null,onSelectPlan:id=>selected.push(id),onExit:nothing,ranges:{}})));
 const q=s=>document.querySelector(s),button=text=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text),click=el=>act(async()=>el.click());
 const truck=q('[aria-label="Camión confirmado"]');
 assert.deepEqual([...truck.options].map(o=>o.textContent),['T-1 · 8 jabas','T-2 · 4 jabas']);
 assert.equal(button('M 8').getAttribute('aria-pressed'),'true','precarga de ave y densidad acreditadas');
 await click(button('LISTA'));
 const panel=()=>q('[data-f2-truck-list]').textContent;
 assert.match(panel(),/1\. Norte.*3 pend\..*2\. Centro.*4 pend\./s);assert.doesNotMatch(panel(),/Sur/);
 assert.match(panel(),/Programado 8 · Pesado 1 · Pendiente 7/);
 await click(q('[data-f2-client="o-Centro"]'));
 assert.match(panel(),/Macho 2 jaba\(s\) · Hembra 2 jaba\(s\)/);assert.match(panel(),/sin definir/);assert.match(panel(),/no informada/);assert.match(panel(),/Proveedor QA/);
 assert.equal(button('Solicitar ajuste (aún no disponible)').disabled,true);
 await click(button('Pesar esta línea'));
 assert.equal(selected.at(-1),'b');assert.equal(q('[data-f2-truck-list]'),null,'la lista se cierra al elegir la línea');
 await act(async()=>root.unmount());
 console.log('AVZ_PES03_PASS: confirmed truck selector, floating list, order detail, safe preloading, no unlock of confirmed load');
}finally{await server.close();}
