// AVZ-INT-04B: applies the DES candidates and never leaves the temporary install window behind.
// On a failure it rolls back, in reverse order, what this run applied and then closes the window.
// Connection through the usual PG* variables (role `postgres`); this script reads no password.
// Dry run: node scripts/ops/f2DesInstall.mjs            (add --rut for the delivery chain, --fun for accreditation and adjustments)
// The destination already has 20261222236000: the DES chain uses 20261222236100, which leaves session_save alone.
// Apply (requires prior authorization): node scripts/ops/f2DesInstall.mjs --apply --host <value of PGHOST>
import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export const DES_ORDER=['20261219000000','20261219100000','20261221100000','20261221110000','20261222130000','20261222140000','20261222120000','20261222150000','20261222160000',
 '20261222170000','20261222180000','20261222190000','20261222200000','20261222210000','20261222220000','20261222230000','20261222235000','20261222236100','20261222240000'];
/** Delivery chain (AVZ-ENTREGA-02). Needs the DES chain installed. */
export const RUT_ORDER=['20261223000000','20261223010000','20261223020000','20261223030000','20261223040000','20261223050000','20261223060000','20261223070000','20261223080000','20261223090000'];
const dir=resolve(import.meta.dirname,'../../supabase/candidates');
/** AVZ-FUN-04/04B/02/04C: accreditation, excess preparation, operational targets and adjusted closure. Needs the delivery chain installed.
 * 04C patches the body of f2_eval_close_load and keeps the previous definition for its rollback.
 * Rollbacks refuse once their history exists (adjusted closures, adjustments, scopes). */
export const FUN_ORDER=['20261223100000','20261223110000','20261223120000','20261223130000'];
function installChain(name,order,apply){
 const applied=[];
 try{for(const version of order){apply(desCandidate(version));applied.push(version);}}
 catch(cause){
  const failed=order[applied.length];let left=' Everything applied by this run was rolled back.';
  for(const version of [...applied].reverse()){try{apply(desCandidate(version,true));}catch{left=` Rollback incomplete at: ${version}.`;break;}}
  throw new Error(`${name}_INSTALL_FAILED at ${failed}.${left}\n${cause.message}`,{cause});
 }
 return applied;
}
export const installRut=apply=>installChain('RUT',RUT_ORDER,apply);
export const installFun=apply=>installChain('FUN',FUN_ORDER,apply);
export const FUN04D_ORDER=['20261223140000'];
export const installFun04d=apply=>installChain('FUN04D',FUN04D_ORDER,apply);
export function desCandidate(version,rollback=false){
 const found=readdirSync(dir).filter(n=>n.startsWith(version+'_')&&!n.includes('.verify')&&n.endsWith('.rollback.sql')===rollback);
 if(found.length!==1)throw new Error(`Candidate ${version}${rollback?' rollback':''}: ${found.length} files.`);
 return join(dir,found[0]);
}
/** `apply(file)` runs one candidate in its own transaction and throws when it fails. */
export function installDes(apply){
 const applied=[];
 try{for(const version of DES_ORDER){apply(desCandidate(version));applied.push(version);}}
 catch(cause){
  const failed=DES_ORDER[applied.length],pending=[];
  // 20261219000000's rollback is the window close: it runs last, whatever happens to the others.
  for(const version of applied.filter(v=>v!==DES_ORDER[0]).reverse()){
   try{apply(desCandidate(version,true));}catch{pending.push(version);break;}
  }
  if(applied.length){try{apply(desCandidate(DES_ORDER[0],true));}catch{pending.push(DES_ORDER[0]+' (WINDOW STILL OPEN)');}}
  const left=pending.length?` Rollback incomplete at: ${pending.join(', ')}.`:' Everything applied by this run was rolled back.';
  throw new Error(`DES_INSTALL_FAILED at ${failed}.${left}\n${cause.message}`,{cause});
 }
 return applied;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2),host=args[args.indexOf('--host')+1];
 const [name,order,install]=args.includes('--fun04d')?['FUN04D',FUN04D_ORDER,installFun04d]:args.includes('--fun')?['FUN',FUN_ORDER,installFun]:args.includes('--rut')?['RUT',RUT_ORDER,installRut]:['DES',DES_ORDER,installDes];
 if(!args.includes('--apply')){console.log(order.map(v=>desCandidate(v)).join('\n'));console.log('Dry run: nothing was applied.');}
 else{
  if(!args.includes('--host')||!process.env.PGHOST||host!==process.env.PGHOST)throw new Error('Refused: --host must repeat PGHOST.');
  const psql=process.env.PES_PSQL||'psql';
  install(file=>{
   const r=spawnSync(psql,['-X','-q','-v','ON_ERROR_STOP=1','-f',file],{encoding:'utf8',timeout:120_000});
   if(r.status!==0)throw new Error((r.stderr||r.stdout||String(r.error)).slice(-800));
   console.log('applied',file.replaceAll('\\','/').split('/').at(-1));
  });
  console.log(name+'_INSTALL_DONE');
 }
}
