'use strict';
// Independent synthetic fixture tests, zero Graph, Supabase or network access.
// Facts are based on T2 sales order source discovery and R3 mapping docs.
const assert = require('node:assert/strict');

function validate(header, detail) {
  if (!header || !detail) return {accepted:false, reason:'missing_records'};
  if (typeof header.id !== 'string' || typeof detail.id !== 'string') {
    return {accepted:false,reason:'invalid_external_id'};
  }
  if (!header.fields || !detail.fields) return {accepted:false,reason:'invalid_fields'};
  if (header.fields.Estado_venta !== 'Confirmado') {
    return {accepted:false,reason:'not_confirmed'};
  }
  if (!header.fields.Title || detail.fields.Title !== header.fields.Title) {
    return {accepted:false,reason:'title_join_unresolved'};
  }
  const names=['cantidad','cantidadhembra','cantidadmacho',
    'Cantidad_confirmada','Hembra_Confirmado','Macho_confirmado'];
  if (!names.every(name=>detail.fields[name] === null ||
      detail.fields[name] === undefined ||
      (typeof detail.fields[name] === 'number' && Number.isFinite(detail.fields[name])))) {
    return {accepted:false,reason:'quantity_invalid_or_missing'};
  }
  return {accepted:true,technicalHeaderId:header.id,technicalDetailId:detail.id,
    title:header.fields.Title,quantities:{
      confirmedQuantity:detail.fields.cantidad,
      confirmedFemale:detail.fields.cantidadhembra,
      confirmedMale:detail.fields.cantidadmacho,
      presaleQuantity:detail.fields.Cantidad_confirmada,
      presaleFemale:detail.fields.Hembra_Confirmado,
      presaleMale:detail.fields.Macho_confirmado,
    },quantityReadyForWeighing:typeof detail.fields.cantidad==='number' && Number.isFinite(detail.fields.cantidad),departureAuthorized:false};
}
function mapUniqueHeaders(headers, details) {
  const index=new Map();const duplicate=new Set();
  for(const h of headers){
    const title=h.fields?.Title;
    if(!title){continue;}
    if(index.has(title))duplicate.add(title);
    else index.set(title,h);
  }
  return details.map(d=>{
    const title=d.fields?.Title;
    if(!title||duplicate.has(title)||!index.has(title)){
      return {accepted:false,reason:!title?'blank_title':
        duplicate.has(title)?'duplicate_header_title':'orphan_detail_title'};
    }
    return validate(index.get(title),d);
  });
}

const header={id:'8123',fields:{Title:'ORD-SINT-01',Estado_venta:'Confirmado',cliente:'Cliente A'}};
const detail={id:'9911',fields:{Title:'ORD-SINT-01',
  cantidad:8,cantidadhembra:5,cantidadmacho:3,
  Cantidad_confirmada:15,Hembra_Confirmado:9,Macho_confirmado:6}};
const normalized=validate(header,detail);
assert.equal(normalized.accepted,true);
assert.equal(normalized.technicalHeaderId,'8123');
assert.equal(normalized.technicalDetailId,'9911');
assert.equal(normalized.quantities.confirmedQuantity,8);
assert.equal(normalized.quantities.presaleQuantity,15);
assert.equal(normalized.departureAuthorized,false);
assert.equal(validate({...header,fields:{...header.fields,Estado_venta:'Pre-venta'}},detail).accepted,false);
assert.equal(validate(header,{...detail,fields:{...detail.fields,cantidad:undefined}}).accepted,true);
assert.equal(validate(header,{...detail,fields:{...detail.fields,cantidad:undefined}}).quantityReadyForWeighing,false);
assert.equal(validate(header,{...detail,fields:{...detail.fields,cantidad:'8'}}).accepted,false);
const duplicated=mapUniqueHeaders([header,{...header,id:'8999'}],[detail]);
assert.equal(duplicated[0].reason,'duplicate_header_title');
const orphan=mapUniqueHeaders([header],[{...detail,id:'9999',fields:{...detail.fields,Title:'OTHER'}}]);
assert.equal(orphan[0].reason,'orphan_detail_title');
const sameAddressDifferentOrders=mapUniqueHeaders([
  header,{id:'8124',fields:{...header.fields,Title:'ORD-SINT-02',cliente:'Cliente B'}}
],[detail,{...detail,id:'9912',fields:{...detail.fields,Title:'ORD-SINT-02'}}]);
assert.equal(sameAddressDifferentOrders.length,2);
assert.equal(new Set(sameAddressDifferentOrders.map(x=>x.technicalHeaderId)).size,2);
assert.equal(new Set(sameAddressDifferentOrders.map(x=>x.technicalDetailId)).size,2);
assert.ok(sameAddressDifferentOrders.every(x=>x.accepted&&!x.departureAuthorized));
console.log('DB02C commercial contract QA PASS: external technical IDs, Title join, six quantities, Confirmado not Auxiliar, duplicate/orphan handling.');
