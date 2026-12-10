import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync, writeFileSync, readFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {tmpdir} from "node:os";
import {spawnSync} from "node:child_process";
test("private before-image is synced, verified and never overwritten", () => {
  const dir=mkdtempSync(join(tmpdir(),"f51b-before-"));
  const source=join(dir,"source.json"), target=join(dir,"before.json");
  const actor="00000000-0000-4000-8000-000000000001";
  writeFileSync(source,JSON.stringify({actor,expiry:new Date(Date.now()+3600000).toISOString(),
    approvalReference:"fixture",orders:[{header_id:"42",delivery_date:"2026-12-01",action:"create"}],routes:[]}));
  const invoke=(out)=>spawnSync(process.execPath,[resolve("labs/f50b/before-image-cli.mjs"),source,out],{encoding:"utf8"});
  assert.equal(invoke(target).status,0);
  const image=readFileSync(target,"utf8");assert.equal(JSON.parse(image).p07.length,1);
  assert.notEqual(invoke(target).status,0);
  assert.equal(readFileSync(target,"utf8"),image);
  assert.notEqual(invoke(join(dir,"missing","before.json")).status,0);
});