// Server-only adapter; no credentials or scheduler in this module.
export function createWorkerRpcAdapters({rpc,uuid,scope}) {
  if (!['PRODUCTIVE','SYNTHETIC_QA'].includes(scope)) throw Error('WORKER_SCOPE_DENIED');
  const call=async(lease,op,payload=null)=>{
    const {data,error}=await rpc('p07_sales_worker_step',{p_scope:scope,p_list:lease.list,p_fence:lease.fence,p_op:op,p_payload:payload});
    if(error) throw Error('WORKER_RPC_'+op); // do not leak cursor or raw data
    return data;
  };
  const journal={
    async withLease(s,list,fn){
      if(s!==scope||!['TBR_CLIENTES','TBR_CLIENTES_DETALLE'].includes(list))throw Error('WORKER_SCOPE_DENIED');
      const lease={list,fence:uuid()};
      const result=await call(lease,'ACQUIRE');
      if(result?.fence!==lease.fence)throw Error('WORKER_FENCE_MISMATCH');
      try{return await fn(lease)}finally{try{await call(lease,'RELEASE')}catch{/* expiry permits recovery */}}
    },
    load:lease=>call(lease,'LOAD'),
    save:(lease,pending)=>call(lease,'SAVE',pending),
    clear:(lease,requestKey)=>call(lease,'CLEAR',{requestKey}),
    newKey:uuid
  };
  const port={
    resumeOrStart:({scope:s,list,lease})=>{
      if(s!==scope||list!==lease.list)throw Error('WORKER_SCOPE_DENIED');
      return call(lease,'RESUME');
    },
    graphExpired:({lease,runId})=>call(lease,'GRAPH_EXPIRED',{runId}),
    applyPage:({lease,requestKey})=>call(lease,'APPLY',{requestKey})
  };
  return {journal,port};
}
