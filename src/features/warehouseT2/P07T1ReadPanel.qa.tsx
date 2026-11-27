import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import type {RouteOperationalListResult} from '../../types/routesCloud';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
for(const k of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent'])Object.defineProperty(globalThis,k,{value:dom.window[k as keyof Window],configurable:true});
(globalThis as Record<string,unknown>).IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react');const {act}=React;const {createRoot}=await import('react-dom/client');const {P07T1ReadPanel}=await import('./P07T1ReadPanel');
let calls=0,fail=false;const source={list:async(_date:string,offset:number)=>{calls++;if(fail)throw Error('denied');return {items:[{supabaseId:'route',code:'R-QA',purchaseOrderCode:'PC-QA',fleetUnitPlate:'QA-01',status:'scheduled'}],pagination:{limit:20,offset,returned:1,hasMore:false}} as RouteOperationalListResult;},select:async()=>{calls++;return [{id:'route:line',unitId:'unit',tripId:null,plate:null,trailer:null,order:'PC-SINTETICO',route:'R-QA',supplier:'QA',product:'QA',crates:0,density:10,coverage:'partial' as const,diagnostics:[]}];}};
const root=createRoot(document.getElementById('root')!);
try{await act(async()=>root.render(<P07T1ReadPanel source={source}/>));assert.equal(calls,0);const input=document.querySelector('input')!;await act(async()=>{const setter=Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value')!.set!;setter.call(input,'2030-01-01');input.dispatchEvent(new dom.window.Event('input',{bubbles:true}));input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
 const button=[...document.querySelectorAll('button')].find(x=>x.textContent==='Consultar rutas')!;await act(async()=>button.click());assert.equal(calls,1);assert.doesNotMatch(document.body.textContent!,/PC-SINTETICO/);
 const select=[...document.querySelectorAll('button')].find(x=>x.textContent?.includes('R-QA'))!;await act(async()=>select.click());assert.equal(calls,2);assert.match(document.body.textContent!,/PC-SINTETICO/);assert.match(document.body.textContent!,/Viaje no acreditado/);assert.match(document.body.textContent!,/Subtotal programado: No acreditado/);
 assert.ok(![...document.querySelectorAll('button')].some(x=>/Cerrar recepción|Registrar pesada|Guardar/.test(x.textContent??'')));
 fail=true;await act(async()=>button.click());assert.doesNotMatch(document.body.textContent!,/PC-SINTETICO/);assert.match(document.body.textContent!,/No se muestran datos de reemplazo/);console.log('INT-F03.5C.5 mounted route panel PASS');
}finally{await act(async()=>root.unmount());dom.window.close();}
