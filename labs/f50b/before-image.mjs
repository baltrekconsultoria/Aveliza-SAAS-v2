// Pure preparation only: SQL rechecks state under locks before any mutation.
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export function buildBeforeImages({actor,expiry,orders,routes,approvalReference},now=Date.now()){
 const expiryMs=Date.parse(expiry);
 if(!uuid(actor)||!Number.isFinite(expiryMs)||!Number.isFinite(now)||expiryMs<=now||expiryMs>now+86400000||typeof approvalReference!=='string'||!approvalReference.trim()||!Array.isArray(orders)||!Array.isArray(routes))throw Error('INVALID_INPUT');
 const seenOrders=new Set(),seenRoutes=new Set();
 const p07=orders.map(m=>{
  if(!m||typeof m.header_id!=='string'||!/^[1-9]\d{0,9}$/.test(m.header_id)||!day(m.delivery_date)||m.delivery_date<'2026-11-01'||m.delivery_date>'2026-12-07'||!['create','renew'].includes(m.action))throw Error('INVALID_ORDER');
  const key=`${m.delivery_date}:${m.header_id}`;if(seenOrders.has(key))throw Error('DUPLICATE_ORDER');seenOrders.add(key);
  const prior=m.action==='renew'?m.expected_expires_at:null;
  if(m.action==='renew'&&(typeof prior!=='string'||!Number.isFinite(Date.parse(prior))))throw Error('INVALID_PRIOR');
  return {actor,header_id:m.header_id,delivery_date:m.delivery_date,action:m.action,prior_expiry:prior,new_expiry:expiry};
 });
 const net09=routes.map(m=>{
  if(!m||!uuid(m.route_id)||!uuid(m.purchase_order_id)||!['create','renew'].includes(m.action)||seenRoutes.has(m.route_id))throw Error('INVALID_ROUTE');seenRoutes.add(m.route_id);
  if(m.action==='renew'&&!Object.hasOwn(m,'expected_expires_at'))throw Error('INVALID_PRIOR');
  const prior=m.action==='renew'?m.expected_expires_at:null;
  if(prior!==null&&(typeof prior!=='string'||!Number.isFinite(Date.parse(prior))))throw Error('INVALID_PRIOR');
  return {actor,route_id:m.route_id,purchase_id:m.purchase_order_id,action:m.action,prior_expiry:prior,new_expiry:expiry};
 });
 return {version:1,approval_reference:approvalReference,p07,net09};
}
