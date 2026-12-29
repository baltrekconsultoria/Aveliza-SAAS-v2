// Evidencia visual AVZ-GUI-03A: ticket anterior (cbc0c81, via src/f2Live/DispatchListsOld.tsx temporal) frente al adaptado. Datos ficticios.
// Uso: npx tsx scripts/qa/f2TicketEvidence.mjs <carpeta de salida> [ruta de imagen de referencia privada]
import {createServer} from 'vite';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
const out=resolve(process.argv[2]??'ticket-evidence'),reference=process.argv[3];
await mkdir(out,{recursive:true});
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
const React=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');
const {TicketSheet}=await server.ssrLoadModule('/src/f2Live/DispatchLists.tsx');
const Old=existsSync('src/f2Live/DispatchListsOld.tsx')?(await server.ssrLoadModule('/src/f2Live/DispatchListsOld.tsx')).TicketSheet:null;
const cap=(id,assignmentLabel,crate,crates,gross,bird,units,over={})=>({id,assignmentId:'p1',orderId:'o1',lineId:'l1',assignmentLabel,customer:'CLIENTE DEMO',trailer:'Ficticio 1',crate,crates,tarePerCrate:1.5,gross,net:gross-1.5*crates,scaleId:'BAL-01',capturedAt:'2026-12-01T13:'+String(10+Number(id.slice(1))).padStart(2,'0')+':05.000Z',source:'simulator',bird,units,originLabel:'RUTA-DEMO',...over});
const captures=[cap('c1','Pedido 1 · POLLO · REDONDOS','JA',5,133.1,'M7',45,{unitsSource:'registered'}),cap('c2','Pedido 1 · POLLO · REDONDOS','JA',5,145.6,'M7',45,{unitsSource:'registered'}),cap('c3','Pedido 1 · POLLO · REDONDOS','JC',4,105.3,'H9',36,{unitsSource:'calculated'}),cap('c4','Pedido 1 · POLLO · REDONDOS','JA',5,136.2,'H9',45),cap('c5','Pedido 1 · POLLO · REDONDOS','JA',1,30.2,'H9',9),
 cap('c6','Pedido 1 · GALLINA · ROJA','JA',5,156.5,'R',50),cap('c7','Pedido 1 · GALLINA · ROJA','JA',5,153.4,'R',50),cap('c8','Pedido 1 · GALLINA · ROJA','JC',5,161.2,'R',50),
 cap('c9','Pedido 1 · GALLINA · DOBLE','JA',5,143.2,'D',30),cap('c10','Pedido 1 · GALLINA · DOBLE','JA',5,147.8,'D',30)];
const list={code:'TKT-20261201-01',customer:'CLIENTE DEMO',captureIds:captures.map(c=>c.id),closedAt:'2026-12-01T13:54:05.000Z'};
const props={day:'2026-12-01',list,captures,annulled:new Set(),returns:[],orderOf:()=>'PED-DEMO',zoneOf:()=>'ZONA DEMO',vehicle:()=>({plate:'ABC-123',driver:'Chofer Demo'}),detail:c=>({category:{c1:1,c2:1,c3:1,c4:2,c5:2,c6:2,c7:2,c8:2}[c.id]??null})};
const dist=resolve('dist/f2-live/assets');let css='';
if(existsSync(dist))for(const f of await readdir(dist))if(f.endsWith('.css'))css+=await readFile(join(dist,f),'utf8');
const col=(title,el)=>`<section><h2>${title}</h2><div class="paper">${el}</div></section>`;
const page=(cols)=>`<!doctype html><meta charset="utf-8"><style>${css}
body{margin:0;padding:16px;background:#e5e7eb;font-family:Arial,sans-serif}main{display:flex;gap:24px;align-items:flex-start}section h2{font:700 13px Arial;margin:0 0 6px}.paper{width:76mm;background:#fff;box-shadow:0 0 4px #0006}img.ref{width:76mm;display:block}</style><main>${cols.join('')}</main>`;
const now=renderToStaticMarkup(React.createElement(TicketSheet,props));
const withId=renderToStaticMarkup(React.createElement(TicketSheet,{...props,identifier:{site:'SEDE-DEMO',module:'M1',correlative:'000123'}}));
const before=Old?renderToStaticMarkup(React.createElement(Old,props)):'';
await writeFile(join(out,'ticket-adaptado.html'),page([col('AVZ-GUI-03B · adaptado (datos ficticios)',now)]));
await writeFile(join(out,'ticket-02b.html'),page([col('AVZ-DES-02B · identificador provisional',now),col('AVZ-DES-02B · identificador del servidor (simulado)',withId)]));
if(before)await writeFile(join(out,'ticket-comparativo.html'),page([col('Antes · cbc0c81',before),col('Ahora · AVZ-GUI-03B',now)]));
if(reference&&existsSync(reference))await writeFile(join(out,'ticket-con-formato-real.html'),page([`<section><h2>Formato real (Roberto)</h2><img class="ref" src="file:///${resolve(reference).replaceAll('\\','/')}"></section>`,col('Ahora · AVZ-GUI-03B (ficticio)',now)]));
await server.close();console.log('F2_TICKET_EVIDENCE_HTML_OK',out);
