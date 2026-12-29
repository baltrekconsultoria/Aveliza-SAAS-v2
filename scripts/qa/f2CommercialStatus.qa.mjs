// AVZ-T2-14: el estado comercial es referencia; solo anulados o cancelados quedan fuera de la asignación T2.
import assert from 'node:assert/strict';
import {commercialKind,isAssignableStatus,isUnconfirmedStatus,statusLabel} from '../../src/f2Live/commercialStatus.ts';
const cases=[['Confirmado','confirmed',true,false],['confirmado ','confirmed',true,false],['Pre-venta','presale',true,true],['Preventa','presale',true,true],['PRE VENTA','presale',true,true],
 ['Pendiente','pending',true,true],['Por confirmar','pending',true,true],['No confirmado','pending',true,true],['Anulado','voided',false,false],['ANULADA','voided',false,false],
 ['Cancelado','voided',false,false],['Cancelación','voided',false,false],['Otro estado','other',true,true],['',"unknown",true,true],[null,'unknown',true,true],[undefined,'unknown',true,true]];
for(const [raw,kind,assignable,unconfirmed] of cases){
 assert.equal(commercialKind(raw),kind,String(raw));assert.equal(isAssignableStatus(raw),assignable,'asignable '+raw);assert.equal(isUnconfirmedStatus(raw),unconfirmed,'sin confirmar '+raw);
}
assert.equal(statusLabel('  Pre-venta '),'Pre-venta');assert.equal(statusLabel(null),'no informado');assert.equal(statusLabel('x'.repeat(80)).length,30);
console.log('F2_COMMERCIAL_STATUS_PASS: confirmado, preventa, pendiente y otros se asignan; anulado y cancelado quedan fuera; el estado original se conserva como referencia');
