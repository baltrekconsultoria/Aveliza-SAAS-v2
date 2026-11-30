import assert from 'node:assert/strict';
import net from 'node:net';import http from 'node:http';import https from 'node:https';import dns from 'node:dns';import dgram from 'node:dgram';import {syncBuiltinESMExports} from 'node:module';import {JSDOM} from 'jsdom';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});const w=dom.window;
for(const k of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent'])Object.defineProperty(globalThis,k,{value:w[k],configurable:true});
const attempts=[];const block=n=>()=>{attempts.push(n);throw Error('blocked')};globalThis.fetch=w.fetch=block('fetch');net.Socket.prototype.connect=block('socket');http.request=http.get=block('http');https.request=https.get=block('https');dns.lookup=block('dns');dgram.Socket.prototype.send=block('udp');syncBuiltinESMExports();
for(const k of ['XMLHttpRequest','WebSocket','EventSource'])globalThis[k]=w[k]=class{constructor(){block(k)()}};for(const k of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(w,k,{get:block(k),configurable:true});Object.defineProperty(w.navigator,'serviceWorker',{get:block('serviceWorker'),configurable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;const React=await import('react');const {act}=React;const {createRoot}=await import('react-dom/client');const {WarehouseT2StandaloneQaApp}=await import('../../qaDemo/WarehouseT2StandaloneQaApp.tsx');const root=createRoot(document.getElementById('root'));
const click=async element=>{assert(element);await act(async()=>element.dispatchEvent(new w.MouseEvent('click',{bubbles:true})))};const named=text=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===text);
try{
 await act(async()=>root.render(React.createElement(WarehouseT2StandaloneQaApp)));
 const nav=document.querySelector('[aria-label="Vistas de Warehouse T2"]');assert.deepEqual([...nav.querySelectorAll('button')].map(x=>x.textContent.trim()),['Compras y Balance QA','Hoja de despacho QA','Tablero de despacho','Pesaje HMI']);
 const tabs = [...nav.querySelectorAll('[role="tab"]')];
 const activeTab = () => tabs.find(tab => tab.getAttribute('aria-selected') === 'true');
 assert.equal(activeTab(), tabs[2]);
 const panelIds = ['demo-sources','sheet','dispatch','weighing'].map(view => 'warehouse-t2-' + view + '-view');
 assert.deepEqual(tabs.map(tab => tab.getAttribute('aria-controls')), panelIds);
 for (const [index, tab] of tabs.entries()) {
  await click(tab);
  assert.equal(activeTab(), tab);
  // The active view can contain its own nested tabpanel; check the outer navigation panels.
  assert.deepEqual([...document.querySelectorAll('[role=tabpanel]')].map(panel => panel.id).filter(id => panelIds.includes(id)), [panelIds[index]]);
 }
 await click(tabs[2]);
 assert.doesNotMatch(nav.textContent,/Movimientos|Trazabilidad/);
 const order=()=>[...document.querySelectorAll('[data-board-drag-kind="zone"]')].map(x=>x.dataset.boardDragId);
 const initial=order();assert(initial.length>=2);await click(document.querySelector('[aria-label="Bajar zona Zona Norte"]'));const changed=order();assert.notDeepEqual(changed,initial);
 await click(named('Compras y Balance QA'));assert(document.querySelector('[aria-label="Compras programadas QA"]'));await click(named('Tablero de despacho'));assert.deepEqual(order(),changed);
 await click(named('Asignación parcial QA'));const scope=document.querySelector('[aria-label="Asignación parcial QA"]');const input=scope.querySelector('[aria-label="Cantidad a asignar"]');await act(async()=>{Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(input,'30');input.dispatchEvent(new w.Event('input',{bubbles:true}))});await click([...scope.querySelectorAll('button')].find(x=>x.textContent.trim()==='Asignar al camión seleccionado'));assert.match(scope.textContent,/Asignado: 30 · Pendiente: 70/);
 await click(named('Compras y Balance QA'));await click(named('Tablero de despacho'));await click(named('Asignación parcial QA'));assert.match(document.querySelector('[aria-label="Asignación parcial QA"]').textContent,/Asignado: 0 · Pendiente: 100/);assert.deepEqual(attempts,[]);
 console.log('CV-04, CV-05, CV-13, CV-16 mounted PASS; partial ledger resets on view unmount');
}finally{await act(async()=>root.unmount());w.close()}
