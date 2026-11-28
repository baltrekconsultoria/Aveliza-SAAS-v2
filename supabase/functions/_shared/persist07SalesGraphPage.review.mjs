// Server-only, one Graph page per request; no implicit rebaseline or token logging.
const lists=['TBR_CLIENTES','TBR_CLIENTES_DETALLE'];
const strings={display_label:'Title',customer_name:'cliente',sales_status:'Estado_venta',product_name:'Producto0',bird_type:'Ave',supplier_name:'Proveedor',unit:'unidades'};
const numbers={quantity:'cantidad',female_quantity:'cantidadhembra',male_quantity:'cantidadmacho',presale_quantity:'Cantidad_confirmada',presale_female_quantity:'Hembra_Confirmado',presale_male_quantity:'Macho_confirmado'};
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safe=(value,endpoint)=>{try{const u=new URL(value),e=new URL(endpoint);return u.origin==='https://graph.microsoft.com'&&e.origin===u.origin&&decodeURIComponent(u.pathname)===decodeURIComponent(e.pathname)&&/^\/v1\.0\/sites\/[^/]+\/lists\/[^/]+\/items\/delta$/.test(u.pathname)&&!u.username&&!u.password&&!u.hash&&!u.port&&value.length<=32768}catch{return false}};
export function projectPage(value,list,kind){
 if(!Array.isArray(value)||!lists.includes(list)||!['BASELINE','DELTA','REBASELINE'].includes(kind))throw Error('GRAPH_INVALID_PAGE');
 const latest=new Map();
 for(const item of value){if(!record(item)||typeof item.id!=='string'||!item.id.trim()||item.id.length>240)throw Error('GRAPH_INVALID_ITEM_ID');latest.set(item.id,item)}
 const items=[],issues=[];
 for(const item of latest.values()){
  const deleted=[item.deleted,item['@removed']].some(x=>x!==undefined&&x!==null&&x!==false);
  const issue=(code,field)=>issues.push({code,source_list:list,severity:'BLOCKING',external_id:list===lists[0]?item.id:null,external_line_id:list===lists[1]?item.id:null,details:{field}});
  let revision=item.eTag??item.cTag??null;
  if(revision!==null&&(typeof revision!=='string'||!revision.length||revision.length>240)){issue('invalid_source_revision','revision');revision=null}
  if(!deleted&&revision===null)issue('missing_source_revision','revision');
  let modified=item.lastModifiedDateTime??null;
  if(modified!==null&&(typeof modified!=='string'||!Number.isFinite(Date.parse(modified)))){issue('invalid_graph_field_type','lastModifiedDateTime');modified=null}
  const out={external_id:item.id,source_change:deleted?'deleted':kind==='DELTA'?'modified':'snapshot',source_revision:deleted?null:revision,source_modified_at:modified,raw_payload:item};
  if(!deleted){
   if(!record(item.fields))throw Error('GRAPH_INVALID_FIELDS');
   const keys=list===lists[0]?['display_label','customer_name','sales_status']:['display_label','customer_name','product_name','bird_type','supplier_name','unit'];
   for(const key of keys){const v=item.fields[strings[key]]??null;if(v!==null&&typeof v!=='string'){issue('invalid_graph_field_type',strings[key]);out[key]=null}else out[key]=v}
   if(list===lists[1])for(const [key,field] of Object.entries(numbers)){const v=item.fields[field]??null;if(v!==null&&(typeof v!=='number'||!Number.isFinite(v))){issue('invalid_graph_field_type',field);out[key]=null}else out[key]=v}
  }
  items.push(out);
 }
 return {items,issues};
}
export function createGraphPageAdapter({scope,endpoints,getToken,fetchFn=fetch,sleep=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now}){
 if(!['PRODUCTIVE','SYNTHETIC_QA'].includes(scope)||!lists.every(l=>safe(endpoints[l],endpoints[l]))||new URL(endpoints[lists[0]]).pathname===new URL(endpoints[lists[1]]).pathname)throw Error('GRAPH_SCOPE_DENIED');
 return {async readProjectedPage({scope:s,list,url,run}){
  if(s!==scope||!lists.includes(list)||!safe(url,endpoints[list]))throw Error('GRAPH_CURSOR_DENIED');
  const deadline=now()+45000;
  const token=await getToken();if(typeof token!=='string'||!token.length)throw Error('GRAPH_AUTH');
  for(let attempt=0;attempt<3;attempt++){
   const remaining=deadline-now();if(remaining<=0)throw Error('GRAPH_TIMEOUT');
   let response;try{response=await fetchFn(url,{method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(Math.min(remaining,15000))})}catch{throw Error('GRAPH_TRANSPORT')}
   if(response.status===410)throw Error('GRAPH_410');
   if(response.status===429){
    const raw=response.headers.get('Retry-After');const seconds=raw!==null&&/^\d+$/.test(raw)?Number(raw)*1000:raw?Math.max(0,Date.parse(raw)-now()):NaN;
    const delay=Number.isFinite(seconds)?seconds:1000*2**attempt;
    if(attempt===2||delay>=deadline-now())throw Error('GRAPH_429');await sleep(delay);continue;
   }
   if(response.status!==200)throw Error('GRAPH_HTTP_'+response.status);
   const body=await response.json();if(!record(body))throw Error('GRAPH_INVALID_PAGE');
   const next=body['@odata.nextLink'],delta=body['@odata.deltaLink'];
   if((next===undefined)===(delta===undefined)||!safe(next??delta,endpoints[list])||next===url)throw Error('GRAPH_INVALID_CURSOR');
   return {scope,list,nextCursor:next??delta,final:delta!==undefined,...projectPage(body.value,list,run.run_kind)};
  }
  throw Error('GRAPH_429');
 }};
}
