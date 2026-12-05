import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {addExampleOrder,adjustPurchase,distribute,distributionDTO,totals,type DemoState,type Result} from './model';
import {DemoAssignmentBoard} from './DemoAssignmentBoard';
import {DemoWeighing} from './DemoWeighing';
import '../qaDemo/style.css';
import {initialDemo} from './fixture';
import './style.css';

type View='compras'|'grilla'|'asignacion'|'pesadas';
const tabs:Record<View,string>={compras:'Compras',grilla:'Grilla de Ventas',asignacion:'Asignación de Pedidos',pesadas:'Pesadas'};
function App(){
 const [state,setState]=useState<DemoState>(initialDemo),[view,setView]=useState<View>('compras'),[notice,setNotice]=useState('');
 const [purchase,setPurchase]=useState('25'),[crateType,setCrateType]=useState(''),[product,setProduct]=useState('producto-ficticio'),[distribution,setDistribution]=useState('25'),[distributionId,setDistributionId]=useState('distribucion');
 const [truck,setTruck]=useState(''),[amount,setAmount]=useState('');
 const number=(s:string)=>s.trim()===''?NaN:Number(s);
 const apply=(r:Result)=>{if(r.ok===false){setNotice(r.message);return}setState(r.state);setNotice('Actualizado solo en esta demostración.');};
 const t=totals(state),dto=distributionDTO(state);
 return <div className="warehouse-t2-qa"><main className="demo-root"><header><h1>Aveliza · cuatro vistas</h1><p className="warning">DEMOSTRACIÓN LOCAL SINTÉTICA · datos ficticios y cambios solo en memoria. No acredita recepción, stock ni despacho real.</p></header>
 <nav aria-label="Vistas de demostración">{(Object.keys(tabs) as View[]).map(v=><button key={v} aria-pressed={view===v} onClick={()=>{setView(v);setNotice('')}}>{tabs[v]}</button>)}</nav>
 <div className="summary"><span>Guía {t.guide}</span><span>Ajuste {state.supplies[0].adjusted}</span><span>Demanda {t.demand}</span><span>Distribuidas {t.distributed}</span><span>Faltante {t.missing}</span><span>Asignadas {t.assigned}</span><span>Pesadas simuladas {t.weighed}</span></div>
 {notice&&<p role="status" className="notice">{notice}</p>}
 {view==='compras'&&<section><h2>Compras · carga de evaluación</h2><p>Proveedor, producto y tráiler de ejemplo · datos ficticios</p><div className="cards"><article><b>Guía de ejemplo</b><p>Producto ficticio · {t.guide} jabas</p></article><article><b>Carga ajustada</b><p>{state.supplies[0].product==='producto-ficticio'?'Producto ficticio':'Otro producto ficticio'} · {state.supplies[0].adjusted} jabas</p><p>Tipo de jaba: {state.supplies[0].crateType||'No indicado'}</p><p>Diferencia frente a guía: {t.adjustment} jabas</p></article><article><b>Recepción y disponibilidad</b><p>No acreditadas</p></article></div>
  <label>Producto ajustado <select aria-label="Producto ajustado" value={product} onChange={e=>setProduct(e.target.value)}><option value="producto-ficticio">Producto ficticio</option><option value="otro-producto-ficticio">Otro producto ficticio</option></select></label><label>Tipo de jaba de evaluación <select aria-label="Tipo de jaba de evaluación" value={crateType} onChange={e=>setCrateType(e.target.value)}><option value="">No indicado</option><option value="ejemplo">Tipo de ejemplo</option></select></label>
  <label>Ajuste de carga en jabas <input aria-label="Ajuste de carga" type="number" min="0" value={purchase} onChange={e=>setPurchase(e.target.value)}/></label><button onClick={()=>apply(adjustPurchase(state,number(purchase),product,crateType||null))}>Aplicar ajuste en sesión</button><p>El ajuste no acredita recepción ni disponibilidad física.</p></section>}
 {view==='grilla'&&<section><h2>Grilla de Ventas · distribución</h2><div className="table"><table><thead><tr><th>Zona / cliente / pedido</th><th>Proveedor / producto de ejemplo</th><th>Demanda original</th><th>Distribución operativa</th><th>Faltante</th></tr></thead><tbody>{dto.demand.map((d:{id:string;orderId:string;original:number;distributed:number;unmet:number})=><tr key={d.id}><td>Zona de ejemplo<br/>Cliente ficticio · {d.orderId}</td><td>Origen y producto ficticios</td><td>{d.original} jabas</td><td>{d.distributed} jabas</td><td>{d.unmet} jabas</td></tr>)}</tbody></table></div>
  <button type="button" disabled={state.weighings.length>0} onClick={()=>apply(addExampleOrder(state,crypto.randomUUID()))}>Incorporar pedido ficticio adicional</button><label>Distribución <select aria-label="Distribución para grilla" value={distributionId} onChange={e=>setDistributionId(e.target.value)}>{dto.distributions.map((d:{id:string;source_order_id:string})=><option key={d.id} value={d.id}>{d.source_order_id}</option>)}</select></label><label>Jabas a distribuir <input aria-label="Jabas a distribuir" type="number" min="0" value={distribution} onChange={e=>setDistribution(e.target.value)}/></label><button onClick={()=>apply(distribute(state,number(distribution),state.version,distributionId))}>Guardar distribución en sesión</button><p>La demanda original permanece intacta. La distribución es planificación, no salida física.</p></section>}
 <div hidden={view!=='asignacion'}><DemoAssignmentBoard state={state} apply={apply} truck={truck} setTruck={setTruck} amount={amount} setAmount={setAmount}/></div>
 <div hidden={view!=='pesadas'}><DemoWeighing state={state} apply={apply}/></div>
 </main></div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
