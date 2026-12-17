// Sede comercial: Bambúes = ATE + BAMBUES + BRASA + SJL; zona vacía queda sin asignar; sin informe de zona no se descarta nada.
import assert from 'node:assert/strict';
import {ordersOfSite,sites,operationalSite} from '../../src/f2Live/sites.ts';
const o=(id,zone)=>({id,zone});
const r=ordersOfSite(operationalSite,[o('1','ATE'),o('2',' sjl '),o('3','BAMBUES'),o('4','BRASA'),o('5','TRAPICHE'),o('6',null),o('7',''),o('8','ICA')]);
assert.deepEqual(r.orders.map(x=>x.id),['1','2','3','4']);assert.equal(r.unassigned,2);assert.equal(r.other,2);
const legacy=ordersOfSite(operationalSite,[{id:'9'}]);assert.deepEqual([legacy.orders.length,legacy.unassigned,legacy.other],[1,0,0]);
assert.equal(operationalSite.id,'bambues');assert.ok(sites.filter(s=>s.id!=='bambues').every(s=>s.commercialZones.length===0));
console.log('F2_COMMERCIAL_SITES_PASS: Bambúes zones, unassigned blanks, legacy reads kept');
