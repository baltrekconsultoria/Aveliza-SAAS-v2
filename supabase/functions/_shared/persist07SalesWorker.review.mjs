// Server-only orchestration contract. No credentials, scheduler or live adapter.
const lists=['TBR_CLIENTES','TBR_CLIENTES_DETALLE'];
const scopes=['SYNTHETIC_QA','PRODUCTIVE'];
function safe(url, endpoint) {
  try {const u=new URL(url), e=new URL(endpoint);
    return u.origin==='https://graph.microsoft.com' && e.origin===u.origin &&
      decodeURIComponent(u.pathname)===decodeURIComponent(e.pathname) && /^\/v1\.0\/sites\/[^/]+\/lists\/[^/]+\/items\/delta$/.test(u.pathname) &&
      !u.username && !u.password && !u.hash && !u.port;
  } catch {return false;}
}
export function createSalesWorker({scope,endpoints,port,graph,journal,productiveAuthorized=false}) {
  if (!scopes.includes(scope) || (scope==='PRODUCTIVE' && !productiveAuthorized) ||
      !lists.every(l=>safe(endpoints[l],endpoints[l])) ||
      new URL(endpoints[lists[0]]).pathname===new URL(endpoints[lists[1]]).pathname) throw Error('WORKER_SCOPE_DENIED');
  // Journal must durably store the exact projected page and key before apply.
  // withLease must be a distributed, fenced lease keyed by scope/list.
  return async function step(list) {
    if(!lists.includes(list)) throw Error('WORKER_LIST_DENIED');
    return journal.withLease(scope,list,async lease=>{
      let pending=await journal.load(lease);
      if(!pending) {
        const run=await port.resumeOrStart({scope,list,lease});
        if(run.scope!==scope || run.source_list!==list || run.status!=='RUNNING' ||
          !Number.isSafeInteger(run.cursor_version) || run.cursor_version<0 ||
          !['INITIAL','NEXT_PAGE','DELTA'].includes(run.cursor_state)) throw Error('WORKER_RUN_MISMATCH');
        const url=run.cursor_url??endpoints[list];
        if((run.cursor_state==='INITIAL') !== (run.cursor_url==null) || !safe(url,endpoints[list])) throw Error('WORKER_CURSOR_DENIED');
        let page;
        try{page=await graph.readProjectedPage({scope,list,url,run})}
        catch(error){if(error?.message==='GRAPH_410'&&port.graphExpired)await port.graphExpired({lease,runId:run.run_id});throw error}
        if(page.scope!==scope || page.list!==list || !safe(page.nextCursor,endpoints[list]) ||
          typeof page.final!=='boolean' || (!page.final && page.nextCursor===url) ||
          !Array.isArray(page.items) || !Array.isArray(page.issues)) throw Error('WORKER_PAGE_DENIED');
        pending={scope,list,runId:run.run_id,version:run.cursor_version,requestKey:journal.newKey(),page};
        await journal.save(lease,pending);
      }
      if(pending.scope!==scope || pending.list!==list || pending.page.scope!==scope || pending.page.list!==list ||
        !safe(pending.page.nextCursor,endpoints[list])) throw Error('WORKER_JOURNAL_MISMATCH');
      // Ambiguous failure deliberately leaves the exact request in the journal.
      const result=await port.applyPage({lease,runId:pending.runId,requestKey:pending.requestKey,
        expectedVersion:pending.version,nextCursor:pending.page.nextCursor,items:pending.page.items,
        issues:pending.page.issues,final:pending.page.final});
      if(result.run_id!==pending.runId || result.cursor_version!==pending.version+1 ||
        result.final_page!==pending.page.final) throw Error('WORKER_RECEIPT_MISMATCH');
      await journal.clear(lease,pending.requestKey);
      return {list,final:result.final_page,replayed:result.replayed===true};
    });
  };
}
