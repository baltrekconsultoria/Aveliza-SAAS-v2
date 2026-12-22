// Evidencia visual móvil AVZ-RUT-01 (datos ficticios): genera HTML de tres pantallas. Uso: npx tsx scripts/qa/rut01Evidence.mjs <carpeta>
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
import {deflateSync} from 'node:zlib';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
const out=resolve(process.argv[2]??'rut01-evidence');await mkdir(out,{recursive:true});
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement','File','FileReader','Blob'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client'),{act}=React;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
const {DeliveryMobileApp}=await server.ssrLoadModule('/src/features/driverRepartoT2/mobile/DeliveryMobileApp.tsx'),{openMemoryStore}=await server.ssrLoadModule('/src/features/driverRepartoT2/mobile/store.ts'),{SimulatedDeliveryReceiver}=await server.ssrLoadModule('/src/features/driverRepartoT2/mobile/receiver.ts');
// PNG ficticio (rayas de color) sin dependencias: una «fotografía» de demostración.
const crcTable=[...Array(256)].map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
const crc=b=>{let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
const chunk=(type,data)=>{const len=Buffer.alloc(4);len.writeUInt32BE(data.length);const body=Buffer.concat([Buffer.from(type),data]),c=Buffer.alloc(4);c.writeUInt32BE(crc(body));return Buffer.concat([len,body,c]);};
function png(w,h,rgb){const raw=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++){raw[y*(w*3+1)]=0;for(let x=0;x<w;x++){const o=y*(w*3+1)+1+x*3,s=((x>>3)+(y>>3))&1?1:0.78;raw[o]=Math.round(rgb[0]*s);raw[o+1]=Math.round(rgb[1]*s);raw[o+2]=Math.round(rgb[2]*s);}}
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
const photo=(rgb)=>{const b=png(64,64,rgb);return new dom.window.File([b],'foto.png',{type:'image/png'});};
const A={id:'qa-driver-t2-001',name:'Chofer QA T2'},backing=new Map(),openStore=id=>Promise.resolve(openMemoryStore(id,backing)),receiver=new SimulatedDeliveryReceiver();
const root=createRoot(document.getElementById('root')),tick=()=>act(async()=>{await new Promise(r=>setTimeout(r,20));});
const mount=async online=>{await act(async()=>root.render(React.createElement(DeliveryMobileApp,{owner:A,openStore,transport:receiver.transportFor(A.id),online})));await tick();};
const button=t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t);
const click=async el=>{await act(async()=>el.click());await tick();};
const set=async(label,value)=>{const el=document.querySelector('[aria-label="'+label+'"]'),proto=el.tagName==='SELECT'?dom.window.HTMLSelectElement.prototype:dom.window.HTMLInputElement.prototype;await act(async()=>{Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new dom.window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));});};
const attach=async(f,label='Tomar fotografía')=>{const input=document.querySelector('[aria-label="'+label+'"]');Object.defineProperty(input,'files',{value:[f],configurable:true});await act(async()=>{input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});await tick();};
const save=()=>click(document.querySelector('[data-f2-save]'));
const stop=id=>click(document.querySelector('[data-f2-stop="'+id+'"]'));
const dist=resolve('dist/rut01-local/assets');let css='';
if(existsSync(dist))for(const f of await readdir(dist))if(f.endsWith('.css'))css+=await readFile(join(dist,f),'utf8');
const freeze=()=>{document.querySelectorAll('input:not([type=file])').forEach(i=>i.setAttribute('value',i.value));document.querySelectorAll('select').forEach(s=>[...s.options].forEach(o=>{if(o.value===s.value)o.setAttribute('selected','');}));};
const snap=async name=>{freeze();await writeFile(join(out,name+'.html'),`<!doctype html><meta charset="utf-8"><style>${css}body{margin:0;background:#e2e8f0;font-family:Arial,sans-serif}</style><div class="warehouse-t2-qa" style="width:390px">${document.getElementById('root').innerHTML}</div>`);};

// Flujo: con conexión una atención de dos productos con rechazo; luego sin conexión una devolución con foto y una atención parcial.
await mount(true);
await stop('qa-stop-t2-002');await click(button('Entrega'));await set('Kg · Producto QA B','61,5');await set('Aves · Producto QA B','48');await set('Jabas · Producto QA B','8');
await set('Aceptado · Producto QA C','0');await set('Rechazado · Producto QA C','12');await set('Motivo del rechazo · Producto QA C','Producto fuera de especificación');await attach(photo([200,60,60]),'Fotografía del rechazo · Producto QA C');await snap('rut01-5-atencion');await save();
await click(button('← Ruta'));
await mount(false);
await stop('qa-stop-t2-002');await click(button('Devolución'));await set('Producto','qa-sales-line-t2-002');
const src=[...document.querySelectorAll('[aria-label="Entrega de origen"] option')].find(o=>o.value);await set('Entrega de origen',src.value);await set('Cantidad','4');await set('Kg','10,2');await set('Aves','8');await set('Jabas','1');await set('Motivo','Jaba mojada en el traslado');await attach(photo([60,120,200]));
await snap('rut01-2-devolucion');
await save();
await click(button('← Ruta'));await stop('qa-stop-t2-003');await click(button('Entrega'));await set('Aceptado · Producto QA D','10');await set('Rechazado · Producto QA D','5');await set('Motivo del rechazo · Producto QA D','Empaque dañado');await attach(photo([220,150,40]),'Fotografía del rechazo · Producto QA D');await snap('rut01-4-parcial');await save();
await click(button('← Ruta'));await snap('rut01-1-ruta');
await click(button('Operaciones (6)'));await snap('rut01-3-operaciones');
await act(async()=>root.unmount());await server.close();console.log('F2_RUT01_EVIDENCE_HTML_OK',out);
