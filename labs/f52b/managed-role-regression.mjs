// Isolated PG17 only: reproduce the managed login/effective-role distinction.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db = new URL(process.env.DB_URL ?? '');
if (process.env.NET09_LOCAL_STACK !== 'yes' || db.hostname !== '127.0.0.1' || db.port !== '58422' || db.pathname !== '/postgres') throw Error('LOCAL_STACK_REQUIRED');
// supabase_admin exists only inside this named disposable local stack; postgres is managed/non-superuser.
const run = (sql) => execFileSync('docker', ['exec', '-i', 'supabase_db_f48b-local-disposable', 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-X', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-Atq'], {input: sql, encoding: 'utf8', stdio: ['pipe','pipe','pipe']}).trim();
const candidate = readFileSync('labs/f52b/net09-route-supply-candidate.sql', 'utf8');
const enter = 'SET SESSION AUTHORIZATION f56b_role_login; SET ROLE postgres;\n';
const exists = () => run("select (to_regprocedure('public.t1_ro_route_supply_v1(uuid,integer)') is not null)::text || ':' || (to_regprocedure('net09_t1_private.route_supply(uuid,integer)') is not null)::text || ':' || has_schema_privilege('aveliza_net09_reader','net09_t1_private','CREATE')::text || ':' || has_column_privilege('aveliza_net09_reader','public.routes','destination_id','SELECT')::text");
try {
  assert.equal(exists(), 'false:false:false:false');
  run('create role f56b_role_login login noinherit; grant postgres to f56b_role_login with set true, inherit false;');
  const legacy = candidate.replace("SELECT set_config('role', current_setting('f52b.admin_role'), true);", 'RESET ROLE;');
  assert.notEqual(legacy,candidate);
  assert.throws(() => run(enter + legacy), e => /42501/.test(String(e.stderr)) && /permission denied for schema/.test(String(e.stderr)));
  assert.equal(exists(), 'false:false:false:false', 'failed original migration must roll back');
  const injected = candidate.replace('REVOKE CREATE ON SCHEMA net09_t1_private FROM aveliza_net09_reader;', "SELECT 1/0;\nREVOKE CREATE ON SCHEMA net09_t1_private FROM aveliza_net09_reader;");
  assert.throws(() => run(enter + injected), e => /22012/.test(String(e.stderr)));
  assert.equal(exists(), 'false:false:false:false', 'injected failure must roll back');
  const verify = `DO $$ BEGIN
    IF current_user <> 'postgres' OR session_user <> 'f56b_role_login' THEN RAISE EXCEPTION 'ROLE_NOT_RESTORED'; END IF;
    IF has_schema_privilege('aveliza_net09_reader','net09_t1_private','CREATE') THEN RAISE EXCEPTION 'TEMP_CREATE_LEFT'; END IF;
    IF NOT has_column_privilege('aveliza_net09_reader','public.routes','destination_id','SELECT') THEN RAISE EXCEPTION 'MISSING_COLUMN'; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_roles r ON r.oid=p.proowner WHERE n.nspname='net09_t1_private' AND p.proname='route_supply' AND r.rolname='aveliza_net09_reader') THEN RAISE EXCEPTION 'BAD_OWNER'; END IF;
    IF EXISTS (SELECT 1 FROM pg_auth_members m JOIN pg_roles p ON p.oid=m.roleid JOIN pg_roles u ON u.oid=m.member WHERE p.rolname='aveliza_net09_reader' AND u.rolname='postgres' AND (m.set_option OR m.inherit_option)) THEN RAISE EXCEPTION 'TEMP_MEMBERSHIP_LEFT'; END IF;
  END $$; ROLLBACK;`;
  assert.match(candidate, /COMMIT;\s*$/);
  run(enter + candidate.replace(/COMMIT;\s*$/, () => verify));
  assert.equal(exists(), 'false:false:false:false', 'verification transaction rolled back');
  console.log('F56B_ROLE_SWITCH_ROLLBACK_PASS');
} finally {
  run('drop role if exists f56b_role_login');
}
