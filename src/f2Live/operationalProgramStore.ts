import type {OperationalFailure,OperationalResult,OperationalServices,ProgramSnapshot} from './operationalContracts';

/** Local lifecycle only; the server remains responsible for authorization and atomic revisions. */
export type ProgramView =
 | {status:'idle';day:null}
 | {status:'loading'|'saving';day:string}
 | {status:'ready';day:string;snapshot:ProgramSnapshot}
 | {status:'error';day:string;error:OperationalFailure};

export function createOperationalProgramStore(service:OperationalServices,onChange:(view:ProgramView)=>void){
 let view:ProgramView={status:'idle',day:null},generation=0;
 const update=(next:ProgramView)=>{view=next;onChange(next)};
 const invalidResponse=():OperationalFailure=>({kind:'unavailable',message:'La respuesta no corresponde a la jornada solicitada.'});
 const attempt=async<T>(operation:()=>Promise<OperationalResult<T>>):Promise<OperationalResult<T>>=>{try{return await operation()}catch{return {ok:false,error:{kind:'network',message:'No se pudo consultar el servicio.'}}}};
 const validate=(day:string,snapshot:ProgramSnapshot|null|undefined):snapshot is ProgramSnapshot=>!!snapshot&&typeof snapshot==='object'&&snapshot.day===day&&typeof snapshot.revision==='string'&&snapshot.revision.length>0&&(snapshot.previousRevision===null||typeof snapshot.previousRevision==='string');
 function invalidate(){generation++;update({status:'idle',day:null});}
 async function load(day:string){
  const id=++generation;update({status:'loading',day});
  const result=await attempt(()=>service.program(day));if(id!==generation)return;
  if(result.ok===false){update({status:'error',day,error:result.error});return}
  if(!validate(day,result.value)){update({status:'error',day,error:invalidResponse()});return}
  update({status:'ready',day,snapshot:result.value});
 }
 async function change(command:unknown){
  if(view.status!=='ready')return;
  const {day,snapshot}=view,id=++generation;update({status:'saving',day});
  const result=await attempt(()=>service.changeProgram({day,expectedRevision:snapshot.revision},command));if(id!==generation)return;
  if(result.ok===false){update({status:'error',day,error:result.error});return}
  if(!validate(day,result.value)){update({status:'error',day,error:invalidResponse()});return}
  if(result.value.previousRevision!==snapshot.revision||result.value.revision===snapshot.revision){update({status:'error',day,error:{kind:'conflict',message:'La respuesta no confirma una nueva revisión de la programación. Consulte el estado vigente.'}});return}
  update({status:'ready',day,snapshot:result.value});
 }
 return {load,change,invalidate,getState:()=>view};
}
