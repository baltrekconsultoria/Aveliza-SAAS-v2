// Evidencia visual AVZ-DES-01 (datos ficticios): vista de estado de despacho por camion con la simulacion abierta.
// Uso: npx tsx scripts/qa/f2DepartureEvidence.mjs <carpeta de salida>  (requiere npm run build:f2-live para los estilos)
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
const out=resolve(process.argv[2]??'departure-evidence');await mkdir(out,{recursive:true});
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client');
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
const {DepartureStatusPanel}=await server.ssrLoadModule('/src/f2Live/DepartureStatus.tsx');
const cap=(id,customer,trailer,crates=5)=>({id,assignmentId:'a'+id,orderId:'o',lineId:'l',assignmentLabel:'Pedido · POLLO',customer,trailer,crate:'JA',crates,tarePerCrate:1.5,gross:50,net:42,scaleId:'B1',capturedAt:'2026-12-01T13:00:00.000Z',source:'simulator'});
const captures=[cap('c1','CLIENTE DEMO A','Ficticio 1',20),cap('c2','CLIENTE DEMO B','Ficticio 1',10),cap('c3','CLIENTE DEMO C','Ficticio 1',15),cap('c4','CLIENTE DEMO D','Ficticio 2',10),cap('c5','CLIENTE DEMO E','Ficticio 2',5),cap('c6','CLIENTE DEMO F','Ficticio 3',10)];
const t=(code,customer,ids)=>({code,customer,captureIds:ids,closedAt:'2026-12-01T14:00:00.000Z'});
const lists=[t('TKT-20261201-01','CLIENTE DEMO A',['c1']),t('TKT-20261201-02','CLIENTE DEMO B',['c2']),t('TKT-20261201-03','CLIENTE DEMO C',['c3']),t('TKT-20261201-04','CLIENTE DEMO D',['c4'])];
const loads=[{code:'CARGA-20261201-01',trailer:'Ficticio 1',captureIds:['c1','c2','c3'],at:'2026-12-01T14:30:00.000Z'}];
const assignments=[['c1','Ficticio 1','PED-D1','CLIENTE DEMO A',20],['c2','Ficticio 1','PED-D2','CLIENTE DEMO B',12],['c3','Ficticio 1','PED-D3','CLIENTE DEMO C',15],['c7','Ficticio 1','PED-D7','CLIENTE DEMO G',8],['c4','Ficticio 2','PED-D4','CLIENTE DEMO D',10],['c5','Ficticio 2','PED-D5','CLIENTE DEMO E',5],['c6','Ficticio 3','PED-D6','CLIENTE DEMO F',16]].map(([id,trailer,order,customer,assigned])=>({id:'a'+id,trailer,order,customer,assigned}));
const {act}=React,root=createRoot(document.getElementById('root'));
await act(async()=>root.render(React.createElement(DepartureStatusPanel,{day:'2026-12-01',trailers:['Ficticio 1','Ficticio 2','Ficticio 3'],captures,lists,loads,pending:tr=>tr==='Ficticio 3'?6:0,assignments,vehicle:tr=>tr==='Ficticio 1'?{plate:'ABC-123',driver:'Chofer Demo'}:tr==='Ficticio 2'?{plate:'XYZ-789'}:{},driverRequired:true})));
const typeInto=async(el,value)=>{const set=Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set;await act(async()=>{set.call(el,value);el.dispatchEvent(new dom.window.Event('input',{bubbles:true}));});};
await typeInto(document.querySelector('[aria-label="Motivo de la diferencia de PED-D2 en Ficticio 1"]'),'Dos jabas dañadas, no se cargaron');
await typeInto(document.querySelector('[aria-label="Motivo de la diferencia de PED-D7 en Ficticio 1"]'),'Cliente canceló el pedido');
await act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Preparar autorización (simulación)').click());
// Los valores escritos viajan en el HTML estático
document.querySelectorAll('input').forEach(i=>i.setAttribute('value',i.value));
document.querySelectorAll('details').forEach(d=>d.setAttribute('open',''));
const dist=resolve('dist/f2-live/assets');let css='';
if(existsSync(dist))for(const f of await readdir(dist))if(f.endsWith('.css'))css+=await readFile(join(dist,f),'utf8');
await writeFile(join(out,'despacho-estado.html'),`<!doctype html><meta charset="utf-8"><style>${css}body{margin:0;padding:12px;background:#f4f4f5;font-family:Arial,sans-serif;width:900px}</style>${document.getElementById('root').innerHTML}`);
await server.close();console.log('F2_DEPARTURE_EVIDENCE_HTML_OK',out);
