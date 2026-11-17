import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {hasSourceChanges,statusPathspec} from './build-status.mjs';
const dir=mkdtempSync(join(tmpdir(),'avz-qa-status-'));
const git=(...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8'}).trim();
const dirty=()=>hasSourceChanges(git('status','--porcelain','--untracked-files=all','--',...statusPathspec));
try {
 git('init','-q');git('config','user.email','qa@example.invalid');git('config','user.name','QA');
 writeFileSync(join(dir,'source.ts'),'initial');git('add','source.ts');git('commit','-qm','fixture');
 assert.equal(dirty(),false);writeFileSync(join(dir,'source.ts'),'modified');assert.equal(dirty(),true);
 git('checkout','--','source.ts');writeFileSync(join(dir,'new.ts'),'new');assert.equal(dirty(),true);
 rmSync(join(dir,'new.ts'));for(const p of ['.vite-qa','dist-qa-standalone']){mkdirSync(join(dir,p));writeFileSync(join(dir,p,'generated'),'generated')};assert.equal(dirty(),false);
 console.log('CV-03 controlled clean, tracked, untracked and generated PASS');
} finally {rmSync(dir,{recursive:true,force:true})}
