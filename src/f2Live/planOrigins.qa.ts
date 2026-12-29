import assert from 'node:assert/strict';
import {validateOrigins,parseOrigins,resolveCaptureOrigin,originRemaining,type PlanOrigin} from './planOrigins';

const plan={id:'p1',crates:10,male:6,female:4};
const o=(id:string,crates:number,male:number|null,female:number|null,rowId='r1'):PlanOrigin=>({id,assignmentId:'p1',rowId,routeId:'route',route:'R-1',supplier:'S',product:'P',crates,male,female,routeVersion:1});

assert.equal(validateOrigins([plan],[]),null);
assert.equal(validateOrigins([plan],[o('a',6,4,2),o('b',4,2,2,'r2')]),null);
assert.match(validateOrigins([plan],[o('a',6,4,2),o('b',5,1,4,'r2')])!,/superan las jabas/);
assert.match(validateOrigins([plan],[o('a',6,6,0),o('b',4,1,3,'r2')])!,/machos/);
assert.match(validateOrigins([plan],[o('a',6,2,4),o('b',4,2,2,'r2')])!,/hembras/);
assert.match(validateOrigins([plan],[o('a',5,1,1)])!,/M \+ H/);
assert.match(validateOrigins([plan],[o('a',0,null,null)])!,/mayor que cero/);
assert.match(validateOrigins([plan],[o('a',3,null,null),o('a',3,null,null,'r2')])!,/duplicado/);
assert.match(validateOrigins([plan],[{...o('a',3,null,null),assignmentId:'gone'}])!,/inexistente/);
assert.match(validateOrigins([plan],[o('a',6,null,null)],[{id:'r1',crates:5}])!,/previstas/);
assert.equal(validateOrigins([plan],[o('a',6,null,null)],[{id:'r1',crates:null}]),null);
assert.equal(validateOrigins([{...plan,male:null,female:null}],[o('a',6,5,1)]),null);

assert.deepEqual(parseOrigins(undefined),[]);
assert.equal(parseOrigins({}),null);
assert.equal(parseOrigins([{id:'a'}]),null);
assert.deepEqual(parseOrigins([o('a',3,null,null)]),[o('a',3,null,null)]);

assert.deepEqual(resolveCaptureOrigin([],'',2,[]),{ok:true,origin:null});
const one=o('a',3,null,null);
assert.deepEqual(resolveCaptureOrigin([one],'',2,[]),{ok:true,origin:one});
assert.equal(resolveCaptureOrigin([one],'',4,[]).ok,false);
assert.deepEqual(resolveCaptureOrigin([one],'',4,[],true),{ok:true,origin:one},'el exceso exige validación de disponibilidad en servidor');
assert.equal(resolveCaptureOrigin([one],'',2,[{originId:'a',crates:2}]).ok,false);
assert.equal(originRemaining(one,[{originId:'a',crates:1},{originId:'x',crates:5},{crates:9}]),2);
const two=[o('a',3,null,null),o('b',2,null,null,'r2')];
assert.equal(resolveCaptureOrigin(two,'','1' as unknown as number,[]).ok,false);
assert.deepEqual(resolveCaptureOrigin(two,'b',2,[]),{ok:true,origin:two[1]});
assert.equal(resolveCaptureOrigin(two,'zz',1,[]).ok,false);
console.log('F2_PLAN_ORIGINS_PASS');
