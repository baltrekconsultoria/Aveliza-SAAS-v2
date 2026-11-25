import assert from "node:assert/strict";
import {createHostedSqlPort,reviewDbConfig,classifyTransportError,HOSTED_GATEWAY_ROLE,HOSTED_GATEWAY_QUERY,ROLE_QUERY,TIMEOUT_QUERY,type Diagnostic,type ReadOnlyTransaction} from "../../docs/persist06/persist06HostedSqlPort";
import type {Assertion} from "../../docs/persist06/persist06HttpBoundary";
const url="postgresql://aveliza_p06_cloud_ro.tvwjtuotawpamkgtiote:fixture%40password@aws-1-us-west-2.pooler.supabase.com:5432/postgres?sslmode=verify-full",ca="-----BEGIN CERTIFICATE-----\nZmFrZQ==\n-----END CERTIFICATE-----";
const cfg=reviewDbConfig({url,ca});assert.equal(cfg.password,"fixture@password");assert.equal(cfg.ssl.rejectUnauthorized,true);assert.equal(cfg.ssl.servername,cfg.host);assert.equal(cfg.prepare,false);
for(const bad of [url.replace("verify-full","require"),url.replace("5432","6543"),url.replace("aveliza_p06_cloud_ro","postgres"),url.replace("aveliza_p06_cloud_ro","aveliza_t2_pilot_rw"),url.replace("supabase.com","supabase.com.evil.invalid"),url+"&foo=1",url.replace("postgresql:","http:")])assert.throws(()=>reviewDbConfig({url:bad,ca}),/P06_DB_CONFIG/);
assert.throws(()=>reviewDbConfig({url,ca:""}),/P06_DB_CONFIG/);
const a:Assertion={actor:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",session:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",module:"DISPATCH",operation:"SNAPSHOT",requestKey:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",body:JSON.stringify({load_id:"dddddddd-dddd-4ddd-8ddd-dddddddddddd",test:"'); select 1;--"}),expiry:1800000000,signature:"a".repeat(64)};
let calls: {statement:string;parameters:readonly (string|number)[]}[]=[],diagnostics:Diagnostic[]=[],transactions=0;
let role:Record<string,unknown>={effective_role:HOSTED_GATEWAY_ROLE,login_role:HOSTED_GATEWAY_ROLE,read_only:"on"},result:readonly Record<string,unknown>[]=[{result:null}],failure:unknown=null;
const transaction:ReadOnlyTransaction=async fn=>{transactions++;return fn(async(statement,parameters)=>{calls.push({statement,parameters});if(failure)throw failure;if(statement===ROLE_QUERY)return [role];if(statement===HOSTED_GATEWAY_QUERY)return result;return [];});};
const port=createHostedSqlPort({enabled:true,transaction,onDiagnostic:c=>diagnostics.push(c)});
await assert.rejects(createHostedSqlPort({enabled:false,transaction})(a),/P06_DB_UNCONFIRMED/);assert.equal(transactions,0);
await assert.rejects(port({...a,operation:"ASSIGN"}),/P06_DB_UNCONFIRMED/);assert.equal(transactions,0);assert.equal(diagnostics.at(-1),"CONFIG_DENIED");
assert.equal(await port(a),null);
assert.deepEqual(calls.map(c=>c.statement),[TIMEOUT_QUERY,ROLE_QUERY,HOSTED_GATEWAY_QUERY]);
assert.deepEqual(calls.at(-1)?.parameters,[a.actor,a.session,a.module,a.operation,a.requestKey,a.body,a.expiry,a.signature]);
assert.ok(!HOSTED_GATEWAY_QUERY.includes(a.body));
for(const bad of [{effective_role:"postgres",login_role:"postgres",read_only:"on"},{effective_role:HOSTED_GATEWAY_ROLE,login_role:"postgres",read_only:"on"},{effective_role:HOSTED_GATEWAY_ROLE,login_role:HOSTED_GATEWAY_ROLE,read_only:"off"}]){role=bad;calls=[];await assert.rejects(port(a),/P06_DB_UNCONFIRMED/);assert.equal(diagnostics.at(-1),"ROLE_DENIED");assert.ok(!calls.some(c=>c.statement===HOSTED_GATEWAY_QUERY));}
role={effective_role:HOSTED_GATEWAY_ROLE,login_role:HOSTED_GATEWAY_ROLE,read_only:"on"};
result=[{}];await assert.rejects(port(a),/P06_DB_UNCONFIRMED/);
for(const [code,expected] of [["28P01","CONNECTION_AUTH"],["ERR_TLS_CERT_ALTNAME_INVALID","CONNECTION_TLS"],["ETIMEDOUT","CONNECTION_NETWORK"],["42883","GATEWAY_MISSING"],["42501","GATEWAY_DENIED"],["57014","QUERY_TIMEOUT"],["unknown","UNCONFIRMED"]]){failure={code,message:"fixture sensitive details"};await assert.rejects(port(a),/P06_DB_UNCONFIRMED/);assert.equal(diagnostics.at(-1),expected);assert.equal(classifyTransportError(failure),expected);}
console.log("PERSIST06_HOSTED_SQL_PORT_PASS: dedicated role, strict TLS configuration, read-only transaction, fixed parameterized statement, sanitized diagnostics; no actual hosted connection");
