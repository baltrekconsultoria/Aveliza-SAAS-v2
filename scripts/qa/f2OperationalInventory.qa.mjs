// Contrato de la pantalla con f2_inventory_post/balance. Datos sinteticos, sin red.
import assert from 'node:assert/strict';
import {balanceLines,emptyForm,inventoryError,inventoryLine,requestKey} from '../../src/f2Live/operationalInventoryModel.ts';

const form={...emptyForm,location:' fijo ',lot:'r1',supplier:'S',product:'P',kg:'100.5',birds:'70',crates:'10'};
assert.deepEqual(inventoryLine('COUNT',form),{location:'fijo',zone:'STOCK',lot:'r1',supplier:'S',product:'P',kg:100.5,birds:70,crates:10});
assert.equal(inventoryLine('COUNT',{...form,kg:''}),null,'vacio no es cero');
assert.equal(inventoryLine('COUNT',{...form,birds:'1.5'}),null);
assert.equal(inventoryLine('COUNT',{...form,kg:'-1'}),null);
assert.ok(inventoryLine('COUNT',{...form,kg:'0',birds:'0',crates:'0'}),'un conteo en cero es valido');
assert.equal(inventoryLine('RECEIVE',{...form,kg:'0',birds:'0',crates:'0'}),null);
assert.equal(inventoryLine('MOVE',form),null,'sin destino');
assert.equal(inventoryLine('MOVE',{...form,toLocation:'fijo',toZone:'STOCK'}),null,'destino igual al origen');
assert.equal(inventoryLine('MOVE',{...form,toLocation:'camion'}).toZone,'MOVIL');

let n=0;const create=()=>'k'+(++n);
const first=requestKey(null,'a',create);
assert.equal(requestKey(first,'a',create),first,'reintento con la misma clave');
assert.equal(requestKey(first,'b',create).key,'k2');

for(const [code,word] of [['INVENTORY_DISABLED','desactivado'],['INVENTORY_DENIED','función'],['INVENTORY_INSUFFICIENT','suficiente']])assert.ok(inventoryError(code).includes(word));
assert.ok(inventoryError(undefined).startsWith('No se confirmó'));
assert.equal(balanceLines(null),null);
assert.equal(balanceLines({lines:[{location:'a'}]}),null,'respuesta incompleta no se muestra como saldo');
assert.equal(balanceLines({lines:[{location:'a',zone:'STOCK',lot:'l',product:'p',kg:1,birds:2,crates:3,anchored:false}]}).length,1);
console.log('F2_OPERATIONAL_INVENTORY_PASS: explicit amounts, stable retry key, honest errors and balance');
