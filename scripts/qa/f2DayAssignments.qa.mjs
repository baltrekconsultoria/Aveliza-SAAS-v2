import assert from 'node:assert/strict';
import {parseDayAssignments,assignableOrders,assignmentError,notInstalled} from '../../src/f2Live/dayAssignmentsModel.ts';

const view={level:'supervisor',canListDay:false,team:[{actor:'a',name:'P',level:'operador',orders:1,routes:0}],orders:['11'],routes:[{id:'r',code:'R1',plate:null}]};
assert.ok(parseDayAssignments(view));
for(const bad of [null,{...view,level:'operador'},{...view,orders:['x']},{...view,team:[{actor:'a'}]},{...view,routes:[{}]}])assert.equal(parseDayAssignments(bad),null);
const loaded=[{id:'12',delivery_date:'2026-12-16'},{id:'13',delivery_date:'2026-12-17'},{id:'11',delivery_date:'2026-12-16'}];
// Sin lectura del listado solo se entrega lo que se tiene.
assert.deepEqual(assignableOrders(view,loaded,'2026-12-16'),['11']);
assert.deepEqual(assignableOrders({...view,level:'superior',canListDay:true},loaded,'2026-12-16'),['11','12']);
assert.ok(notInstalled({code:'PGRST202'}));assert.ok(!notInstalled({code:'42501'}));
assert.ok(!assignmentError('relation secreta does not exist').includes('secreta'));
console.log('F2_DAY_ASSIGNMENTS_PASS');
