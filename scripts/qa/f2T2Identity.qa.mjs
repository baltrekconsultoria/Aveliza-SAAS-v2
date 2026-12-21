// AVZ-DES-02B: identidad T2 acreditada (sin respaldo de la ruta T1) y chofer obligatorio solo en el cierre definitivo de la carga.
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost/'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','Event','MouseEvent','HTMLInputElement','HTMLSelectElement'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import('react'),{createRoot}=await import('react-dom/client');
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try{
 const {t2Identity,isT2VehicleId,useT2Drivers}=await server.ssrLoadModule('/src/f2Live/t2Identity.ts');
 const model=await server.ssrLoadModule('/src/f2Live/operationRecords.ts'),{LoadClosurePanel}=await server.ssrLoadModule('/src/f2Live/LoadClosure.tsx');
 const {act}=React;

 // Identidad: solo vehículos T2 (`t2:`); un identificador T1 o desconocido no acredita placa.
 const vehicles=[{id:'t2:aaa',plate:'F2Q-833'},{id:'t1-uuid',plate:'RUTA-T1'}];
 const drivers=[{id:'d1',name:'Chofer Demo'}];
 assert.equal(isT2VehicleId('t2:aaa'),true);assert.equal(isT2VehicleId('t1-uuid'),false);assert.equal(isT2VehicleId(undefined),false);
 assert.deepEqual(t2Identity('C1',{C1:'t2:aaa'},vehicles,{drivers,selected:{C1:'d1'}}),{vehicleId:'t2:aaa',plate:'F2Q-833',driver:'Chofer Demo'});
 assert.deepEqual(t2Identity('C1',{C1:'t1-uuid'},vehicles,{drivers,selected:{C1:'d1'}}),{vehicleId:null,plate:null,driver:'Chofer Demo'},'un vehículo T1 no acredita la placa');
 assert.deepEqual(t2Identity('C1',{},vehicles),{vehicleId:null,plate:null,driver:null});
 assert.deepEqual(t2Identity('C1',{C1:'t2:zzz'},vehicles,{drivers,selected:{C1:'otro'}}),{vehicleId:null,plate:null,driver:null},'referencias sin maestro quedan pendientes');
 assert.deepEqual(useT2Drivers(),[],'sin contrato de lectura de choferes no se inventan choferes');

 // Cierre de carga: sin la regla (programación y confirmación previa) se cierra como siempre; con la regla se exige el chofer T2.
 const captures=[{id:'c1',assignmentId:'a',trailer:'CAMION',customer:'CLIENTE',assignmentLabel:'PED · POLLO',crate:'JA',crates:3,tarePerCrate:6.2,gross:80,net:61.4}];
 let records=model.emptyOperations(),picked={};
 const root=createRoot(document.getElementById('root'));
 const render=(gate)=>act(async()=>root.render(React.createElement(LoadClosurePanel,{day:'2026-12-01',trailers:['CAMION'],captures,pending:()=>0,supplyOf:()=>({supplier:'PROV',product:'POLLO'}),records,onChange:next=>{records=next;},driverGate:gate})));
 const open=()=>act(async()=>document.querySelector('details').setAttribute('open',''));
 const btn=t=>[...document.querySelectorAll('button')].find(b=>b.textContent===t);
 const text=()=>document.body.textContent;

 await render(undefined);await open();
 assert.equal(document.querySelector('[data-f2-driver-required]'),null,'sin la regla no se pide chofer');assert.equal(btn('Cerrar carga de CAMION').disabled,false);

 const gate=()=>({drivers,selected:picked,onSelect:(t,id)=>{picked={...picked,[t]:id};}});
 await render(gate());
 assert.match(text(),/Chofer obligatorio para el cierre definitivo/);assert.equal(btn('Cerrar carga de CAMION').disabled,true);
 const select=document.querySelector('[aria-label="Chofer de CAMION"]');
 assert.deepEqual([...select.options].map(o=>o.textContent),['Seleccione','Chofer Demo']);
 await act(async()=>{select.value='d1';select.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
 await render(gate());
 assert.equal(document.querySelector('[data-f2-driver-required]'),null);assert.equal(btn('Cerrar carga de CAMION').disabled,false);
 await act(async()=>btn('Cerrar carga de CAMION').click());await act(async()=>btn('Confirmar cierre de CAMION').click());
 assert.equal(records.loadClosures.length,1,'con chofer elegido la carga se cierra');
 assert.deepEqual(Object.keys(records.loadClosures[0]).sort(),['at','captureIds','code','trailer'],'no se crea persistencia paralela: el registro de carga no cambia');

 // Sin choferes disponibles el cierre queda bloqueado y se dice por qué.
 records=model.emptyOperations();picked={};
 await render({drivers:[],selected:{},onSelect:()=>{}});
 assert.match(document.querySelector('[aria-label="Chofer de CAMION"]').textContent,/Sin choferes T2 disponibles/);assert.equal(btn('Cerrar carga de CAMION').disabled,true);
 await act(async()=>root.unmount());
 console.log('F2_T2_IDENTITY_PASS: only accredited T2 vehicle and driver are shown, driver required only to close the load, no parallel persistence');
}finally{await server.close();}
