import assert from 'node:assert/strict';
import {visibilityFor} from '../../src/f2Live/navigationVisibility.ts';

for(const role of ['administrator','net09_viewer']){
 const v=visibilityFor(role);
 assert.deepEqual(v.primary,['purchases','grid','dispatch','weighing']);
 for(const view of ['t1','sales','assignment','sheet','stock'])assert.ok(v.allowed.includes(view));
}
assert.deepEqual(visibilityFor('buyer').allowed,['sales']);
assert.deepEqual(visibilityFor('t1_programmer').allowed,['t1']);
assert.deepEqual(visibilityFor('unknown').allowed,[]);
// Visibility is never proof of backend authorization or write access.
console.log('F2_LIVE_NAVIGATION_VISIBILITY_PASS');
