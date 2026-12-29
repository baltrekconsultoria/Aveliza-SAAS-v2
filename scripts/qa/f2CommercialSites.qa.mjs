// Sede comercial: Bambúes = ATE + BAMBUES + BRASA + SJL; zona vacía queda sin asignar; una zona no informada queda sin asignar.
import assert from 'node:assert/strict';
import {ordersOfSite,resolveSite,sites,operationalSite} from '../../src/f2Live/sites.ts';
const o=(id,zone)=>({id,zone});
const r=ordersOfSite(operationalSite,[o('1','ATE'),o('2',' sjl '),o('3','BAMBUES'),o('4','BRASA'),o('5','TRAPICHE'),o('6',null),o('7',''),o('8','ICA')]);
assert.deepEqual(r.orders.map(x=>x.id),['1','2','3','4']);assert.equal(r.unassigned,2);assert.equal(r.other,2);
const legacy=ordersOfSite(operationalSite,[{id:'9'}]);assert.deepEqual([legacy.orders.length,legacy.unassigned,legacy.other],[0,1,0]);
assert.equal(operationalSite.id,'bambues');assert.ok(sites.filter(s=>s.id!=='bambues').every(s=>s.commercialZones.length===0));
// Configuración de la base sobre el respaldo: la base manda cuando define zonas o destinos; sin ella se conserva el respaldo.
const rows={sites:[{id:'s1',code:'bambues'}],zones:[{zone_value:' ate ',site_id:'s1'},{zone_value:'JESUS MARIA',site_id:'s1'},{zone_value:'XX',site_id:'s2'}],destinations:[]};
const fromDb=resolveSite(operationalSite,rows);assert.deepEqual(fromDb.commercialZones,['ATE','JESUS MARIA']);assert.deepEqual(fromDb.destinationIds,operationalSite.destinationIds);
assert.equal(resolveSite(operationalSite,null),operationalSite);assert.equal(resolveSite(operationalSite,{sites:[],zones:[],destinations:[]}),operationalSite);
assert.deepEqual(resolveSite(operationalSite,{sites:rows.sites,zones:[],destinations:[]}).commercialZones,operationalSite.commercialZones);
console.log('F2_COMMERCIAL_SITES_PASS: Bambúes zones, missing and blank zones remain unassigned');
