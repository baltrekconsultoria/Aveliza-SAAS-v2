// AVZ-DES-06: la salida la autoriza el pesador por su función vigente, con las RPC y los disparadores reales y una
// jornada de hoy, sin concesión individual. Lo usa desEvalStack.qa.mjs --des06.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const FILE='supabase/candidates/20261224180000_f2_eval_exit_by_duty';
const definition=psql=>psql(`select md5(pg_get_functiondef('public.f2_eval_authorize_departure(date,bigint,uuid,text)'::regprocedure));`);
const duty=(psql,who,code,set='null')=>psql(`delete from t2.operational_duties where profile_id='${who}';insert into t2.operational_duties values('${who}','${code}',null,${set});`);

/** Antes de cerrar la carga: instala el candidato y comprueba que la función por sí sola no salta ninguna condición. */
export async function des06Before({psql,read,rpc,ok,login,uid,day,step},token){
 const load=()=>ok(rpc('f2_eval_session_load',{p_day:day},token)),refusal=async(as,truck='T2-A')=>{const before=(await load()).revision;
  const reply=await rpc('f2_eval_authorize_departure',{p_day:day,p_expected:before,p_request:randomUUID(),p_truck:truck},as);
  assert.ok(reply.status>=400&&reply.status<500,JSON.stringify(reply));assert.equal((await load()).revision,before,'una negativa no escribe');return reply.data.message;};
 const holders=read('supabase/candidates/20261216280000_t2_operational_days.sql').match(/create function public\.f2_t2_duty_holders\(\)[\s\S]*?\$\$;/)[0];
 psql(`\\c - postgres\ncreate table t2.operational_duties(profile_id uuid,duty_code text,valid_until timestamptz,revoked_at timestamptz);\n${holders}\nrevoke all on function public.f2_t2_duty_holders() from public,anon,authenticated;grant execute on function public.f2_t2_duty_holders() to f2_eval_executor;`);
 const original=definition(psql);
 psql(`\\c - postgres\n${read(FILE+'.sql')}`);assert.notEqual(definition(psql),original);
 psql(`\\c - postgres\n${read(FILE+'.rollback.sql')}`);assert.equal(definition(psql),original);
 psql(`\\c - postgres\n${read(FILE+'.sql')}\nnotify pgrst,'reload schema';`);step('the candidate installs, reverts to the same definition and installs again');
 assert.equal(await refusal(token),'DES_EXIT_DENIED');step('without an operating duty nobody gains the permission');
 duty(psql,uid(2),'T2_PESADOR');
 assert.equal(await refusal(token),'DES_EXIT_CLOSURE_REQUIRED');step('the weigher cannot authorise a load that is not closed');
}

export async function des06Exit({psql,rpc,ok,login,uid,day,step},token){
 const load=()=>ok(rpc('f2_eval_session_load',{p_day:day},token));
 const exit={p_day:day,p_expected:(await load()).revision,p_request:randomUUID(),p_truck:'T2-A'};
 const refusal=async(as,request={...exit,p_request:randomUUID()})=>{const reply=await rpc('f2_eval_authorize_departure',request,as);
  assert.ok(reply.status>=400&&reply.status<500,JSON.stringify(reply));assert.equal((await load()).revision,exit.p_expected,'una negativa no escribe');return reply.data.message;};
 assert.equal(psql(`select count(*) from f2_eval_private.des_exit_scope;`),'0');
 for(const [code,revoked] of [['CHOFER','null'],['AUXILIAR','null'],['T2_PESADOR','now()']]){duty(psql,uid(2),code,revoked);assert.equal(await refusal(token),'DES_EXIT_DENIED',code+revoked);}
 step('drivers, assistants and a revoked duty are refused');
 duty(psql,uid(2),'T2_PESADOR');
 psql(`insert into f2_eval_private.des_exit_scope(actor,day,expires_at,revoked_at) values('${uid(2)}','${day}',now()+interval '1 hour',now());`);
 assert.equal(await refusal(token),'DES_EXIT_DENIED');psql(`delete from f2_eval_private.des_exit_scope;`);step('an explicit revocation of the day still refuses');
 // Otra sede: misma jornada compartida y función vigente, pero la persona pertenece a otra sede.
 duty(psql,uid(5),'T2_PESADOR');psql(`update f2_eval_private.day_members set owner='${uid(2)}' where actor='${uid(5)}' and day='${day}';`);
 assert.match(await refusal(await login(5)),/^(DES_EXIT_DENIED|EVAL_)/);step('a weigher of another site is refused');
 assert.equal(psql(`select string_agg(f2_eval_private.exit_allowed('${uid(2)}',date '${day}'+n)::int::text,'' order by n) from unnest(array[-2,-1,0,3]) n;`),'0111');step('days older than yesterday are never opened by the duty');
 const history=()=>psql(`select count(*)||':'||coalesce(md5(string_agg(h::text,',' order by h::text)),'') from f2_eval_private.session_history h where h.actor='${uid(2)}' and h.day='${day}' and h.revision<=${exit.p_expected};`);
 const total=()=>Number(psql(`select count(*) from f2_eval_private.session_history where actor='${uid(2)}' and day='${day}';`)),kept=history(),before=total();
 assert.equal((await ok(rpc('f2_eval_authorize_departure',exit,token))).authorization.trailer,'T2-A');
 assert.equal((await ok(rpc('f2_eval_authorize_departure',exit,token))).replayed,true);
 assert.equal(total(),before+1);assert.equal(history(),kept);assert.equal((await load()).payload.exitAuthorizations.length,1);
 step('the weigher authorises with no per-day grant; the retry does not duplicate and earlier history is intact');
 psql(`update t2.operational_duties set revoked_at=now() where profile_id='${uid(2)}';`);
 const replay=await rpc('f2_eval_authorize_departure',exit,token);assert.equal(replay.data.message,'DES_EXIT_DENIED',JSON.stringify(replay));
 assert.equal((await load()).payload.exitAuthorizations.length,1);step('after the duty is revoked even the retry is refused and the departure stays recorded');
}
