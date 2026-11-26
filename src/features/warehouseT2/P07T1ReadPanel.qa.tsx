import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
for(const k of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent'])Object.defineProperty(globalThis,k,{value:dom.window[k as keyof Window],configurable:true});
(globalThis as Record<string,unknown>).IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react');const {act}=React;const {createRoot}=await import('react-dom/client');const {P07T1ReadPanel}=await import('./P07T1ReadPanel');
let calls=0,fail=false;const read=async()=>{calls++;if(fail)throw Error('denied');return [{id:'route:line',unitId:'unit',tripId:null,plate:null,trailer:null,order:'PC-SINTETICO',route:'R-QA',supplier:'QA',product:'QA',crates:0,density:10,coverage:'complete' as const}];};
const root=createRoot(document.getElementById('root')!);
try{await act(async()=>root.render(<P07T1ReadPanel read={read}/>));assert.equal(calls,0);const button=[...document.querySelectorAll('button')].find(x=>x.textContent==='Consultar compra')!;
 await act(async()=>{button.click()});assert.equal(calls,1);assert.match(document.body.textContent!,/PC-SINTETICO/);assert.match(document.body.textContent!,/Viaje no acreditado/);assert.match(document.body.textContent!,/Subtotal programado: No acreditado/);
 assert.ok(![...document.querySelectorAll('button')].some(x=>/Cerrar recepción|Registrar pesada|Guardar/.test(x.textContent??'')));
 fail=true;await act(async()=>{button.click()});assert.doesNotMatch(document.body.textContent!,/PC-SINTETICO/);assert.match(document.body.textContent!,/No se muestran datos de reemplazo/);
 console.log('INT-F03.5C mounted read panel PASS');
}finally{await act(async()=>root.unmount());dom.window.close();}
