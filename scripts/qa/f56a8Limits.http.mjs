import assert from 'node:assert/strict';
const origin='http://127.0.0.1:4186',program='20000000-0000-0000-0000-000000000009',day='2026-01-01';
async function call(kind,body){const r=await fetch(origin+'/__f56qa/'+kind,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};}
const before=await call('load',{p_day:day,p_program:program});assert.equal(before.status,200);
const d={id:'40000000-0000-0000-0000-000000000009',demand_id:'30000000-0000-0000-0000-000000000009',demand_version:1,supply_version:1,compatibility_version:1,quantity:25,route_id:'00000000-0000-0000-0000-000000000002',route_line_id:'00000000-0000-0000-0000-000000000003',purchase_order_id:'00000000-0000-0000-0000-000000000004',purchase_order_item_id:'00000000-0000-0000-0000-000000000005',destination_id:'00000000-0000-0000-0000-000000000006',route_version:1,assignments:[{id:'50000000-0000-0000-0000-000000000099',resource_system:'SYNTHETIC_QA',resource_id:'QA-A',capacity_version:1,quantity:16,sequence:1}]};
const req={p_request:'a8000000-0000-0000-0000-000000000099',p_day:day,p_items:[{id:program,expected:before.data.revision,distributions:[d]}]};
assert.equal((await call('save',req)).status,422,'server must reject truck capacity');
assert.equal((await call('load',{p_day:day,p_program:program})).data.revision,before.data.revision,'rejected write must roll back');
d.assignments=[];d.demand_version=2;
assert.equal((await call('save',req)).status,409,'server must reject stale demand version');
assert.equal((await call('load',{p_day:day,p_program:program})).data.revision,before.data.revision);
console.log('F56A8_QA_HTTP_LIMITS_PASS');
