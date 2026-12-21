import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';import {createServer} from 'vite';import {boardDriver} from './f2T2BoardDriver.mjs';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
for(const n of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement'])Object.defineProperty(globalThis,n,{value:dom.window[n],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.fetch=async()=>{throw Error('No se permiten conexiones de hardware en esta prueba')};
const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'});let root,now=Date.now(),originalNow=Date.now;
try{
 Date.now=()=>now;let values=[],listeners=new Set(),captured=[];const provider={getSnapshot:()=>values,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},start(){},stop(){},publish(reading){values=[reading];for(const fn of listeners)fn(values)}};
 const {PhysicalScalePanel}=await server.ssrLoadModule('/src/f2Live/PhysicalScalePanel.tsx');root=createRoot(document.getElementById('root'));
 await act(async()=>root.render(React.createElement(PhysicalScalePanel,{provider,onCapture:(...args)=>{captured.push(args);return null}})));
 for(let i=0;i<6;i++){now+=800;await act(async()=>provider.publish({scaleId:'BAL-01',weightKg:100,online:true,stable:false,unit:'kg',capturedAt:new Date(now).toISOString(),source:'hardware'}));}
 const b=boardDriver(act),checkbox=document.querySelector('input[type="checkbox"]');assert.equal(checkbox.disabled,false);await b.press(checkbox,'confirmación visual');
 await b.setValue(document.querySelector('[aria-label="Jabas de la pesada física"]'),'2');await b.press(b.text('Registrar pesada física'),'registrar sin envase');assert.match(document.body.textContent,/Seleccione el envase real/);assert.equal(captured.length,0);
 const select=document.querySelector('[aria-label="Envase de la pesada física"]');assert.equal(select.value,'');assert.match(select.textContent,/JA · tara 6.2 kg/);assert.equal([...select.options].some(o=>o.value==='SE'),false);
 await b.setValue(select,'JA');await b.press(b.text('Registrar pesada física'),'registrar con envase');assert.equal(captured.length,1);assert.equal(captured[0][1],2);assert.equal(captured[0][3],'JA');assert.equal(captured[0][2].operatorConfirmed,true);assert.equal(captured[0][2].stability,'not_verified');
 console.log('F2_PHYSICAL_CRATE_PASS: proveedor sintético, envase obligatorio, catálogo y confirmación visual');
}finally{Date.now=originalNow;if(root)await act(async()=>root.unmount());await server.close();dom.window.close()}
