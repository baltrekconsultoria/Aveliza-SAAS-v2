import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as ts from 'typescript';
const read=(file:string)=>readFileSync(new URL(`../features/warehouseT2/${file}`,import.meta.url),'utf8');
const a=read('WarehouseT2PreviewPage.tsx'),b=read('WarehouseT2StandalonePreview.tsx');
function functions(source:string) {const f=ts.createSourceFile('x.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX); const result=new Map<string,string>();function visit(n:ts.Node){if(ts.isFunctionDeclaration(n)&&n.name&&n.name.text!=='WarehouseT2PreviewPage'&&n.name.text!=='WarehouseT2StandalonePreview')result.set(n.name.text,n.getText(f));ts.forEachChild(n,visit)}visit(f);return result}
const left=functions(a),right=functions(b);assert.deepEqual([...right.keys()],[...left.keys()]);for(const [name,body] of left)assert.equal(right.get(name),body,`preview QA diverges in ${name}`);
const start='  const [cantidadJabas, setCantidadJabas]';const end='  function capture(';assert.equal(b.slice(b.indexOf(start),b.indexOf(end)),a.slice(a.indexOf(start),a.indexOf(end)),'shared state, derived values and context effects differ');
const hmi=(s:string)=>s.split('\n').find(x=>x.includes('<WarehouseT2WeighingHmi readings='))?.trim();assert.equal(hmi(a),hmi(b),'HMI props differ');
assert.match(b,/const provider = simulator;/);assert.match(b,/const onQaCaptureAccepted = \(\) => simulator\.advanceAfterAcceptedCapture\(\)/);
console.log('QA capture composition equivalence PASS');
