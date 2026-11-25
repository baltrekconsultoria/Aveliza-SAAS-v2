import {useEffect,useRef,useState} from "react";
import {EVIDENCE_ACCEPT,EVIDENCE_LABELS,inspectLocalEvidence,type EvidencePurpose,type LocalEvidence} from "./evidenceLocalContract";
type Preview={url:string;metadata:LocalEvidence;decoded:boolean};
const errors={FORMAT:"Formato no permitido. Use JPEG, PNG o WebP.",SIZE:"El archivo debe pesar entre 1 byte y 5 MiB.",SIGNATURE:"El contenido no coincide con el formato declarado.",UNAVAILABLE:"No se pudo comprobar el archivo."};
export function EvidenceLocalReview({purpose}:{purpose:EvidencePurpose}){
 const [preview,setPreview]=useState<Preview|null>(null),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const input=useRef<HTMLInputElement|null>(null),version=useRef(0),objectUrl=useRef<string|null>(null);
 function release(){if(objectUrl.current!==null){URL.revokeObjectURL(objectUrl.current);objectUrl.current=null;}}
 useEffect(()=>()=>{version.current++;release();},[]);
 function clear(){version.current++;release();setPreview(null);setBusy(false);setMessage("");if(input.current)input.current.value="";}
 async function choose(file:File|null){
  clear();if(!file)return;
  const current=version.current;setBusy(true);setMessage("Comprobando archivo local…");
  const result=await inspectLocalEvidence(file);
  if(current!==version.current)return;
  setBusy(false);
  if(result.ok===false){setMessage(errors[result.code]);return;}
  try{
   const url=URL.createObjectURL(file);objectUrl.current=url;
   setPreview({url,metadata:result.metadata,decoded:false});
   setMessage("Integridad local comprobada. Verificando previsualización.");
  }catch{setMessage(errors.UNAVAILABLE);}
 }
 return <section className="r7-evidence" aria-label={"Evidencia local de "+EVIDENCE_LABELS[purpose]}>
  <h3>Evidencia de {EVIDENCE_LABELS[purpose].toLowerCase()}</h3>
  <p className="r7-evidence-warning">Solo revisión local QA. Use imágenes sintéticas; no se enviarán ni guardarán archivos. No válida para confirmar operaciones.</p>
  <label>Seleccionar imagen <input ref={input} type="file" accept={EVIDENCE_ACCEPT} aria-label={"Seleccionar evidencia "+purpose} onChange={e=>void choose(e.currentTarget.files?.[0]??null)}/></label>
  <button type="button" onClick={clear} disabled={!busy&&!preview&&!message}>Quitar archivo</button>
  <p role="status" aria-live="polite">{message}</p>
  {preview&&<div className="r7-evidence-preview">
   <img src={preview.url} alt={"Previsualización local de "+EVIDENCE_LABELS[purpose].toLowerCase()} onLoad={()=>{if(objectUrl.current!==preview.url)return;setPreview(p=>p?.url===preview.url?{...p,decoded:true}:p);setMessage("Previsualización disponible. Archivo local no almacenado.");}} onError={()=>{if(objectUrl.current!==preview.url)return;clear();setMessage("La imagen no se pudo visualizar. Seleccione otro archivo.");}}/>
   <dl><dt>Estado</dt><dd>{preview.decoded?"Previsualización local — no almacenada":"Pendiente de previsualización"}</dd><dt>Formato</dt><dd>{preview.metadata.mime}</dd><dt>Tamaño</dt><dd>{preview.metadata.bytes} bytes</dd><dt>SHA-256 local</dt><dd className="r7-evidence-hash">{preview.metadata.sha256}</dd></dl>
  </div>}
 </section>;
}
export function EvidenceReferences({purpose,ids}:{purpose:EvidencePurpose;ids:readonly string[]}){
 return <section className="r7-evidence" aria-label={"Referencias de "+EVIDENCE_LABELS[purpose]}>
 <h3>Referencias autorizadas · {EVIDENCE_LABELS[purpose]}</h3>
 {ids.length?<ul>{ids.map(id=><li key={id}><code>{id}</code><span> · Referencia devuelta por servidor; archivo no disponible.</span></li>)}</ul>:<p>No hay referencias visibles para esta sesión.</p>}
 <p>Visualización de archivos almacenados pendiente de integración R2.</p></section>;
}
export function EvidenceReviewLab(){
 const [purpose,setPurpose]=useState<EvidencePurpose>("WEIGHING");
 return <section className="r7-evidence-lab"><h2>Revisión de carga y visualización de evidencias</h2>
 <p>Laboratorio independiente. No requiere sesión ni conexión. Los archivos se descartan al cambiar de tipo o abandonar la pantalla.</p>
 <label>Tipo de evidencia <select aria-label="Tipo de evidencia" value={purpose} onChange={e=>setPurpose(e.currentTarget.value as EvidencePurpose)}><option value="WEIGHING">Pesaje</option><option value="DELIVERY">Entrega</option><option value="RETURN">Devolución</option></select></label>
 <div key={purpose}><EvidenceLocalReview purpose={purpose}/></div></section>;
}
