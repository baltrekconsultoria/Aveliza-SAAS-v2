# PERSIST-06C.3.3b — Cloud installation gates
25/11/2026 · Same Supabase project; no additional environment. Installation is NO GO as of this commit.

## Evidence
- Git migration inventory and hosted migration history: 79 versions each, no missing/extra versions. This is version-set reconciliation, not an SQL checksum comparison.
- Hosted PostgreSQL reports 17.6. Supabase changelog documents later security fixes for 17.11; TI must check hosted patch status with platform before activation. See https://supabase.com/changelog/postgres-15-19-17-11-breaking-changes.
- 33 T2 tables previously verified FORCE RLS; latest SQL confirms no persist06 schemas, A3 no active control/grants, pilot NOLOGIN. Issue #51 remains OPEN; Edge flag not independently attested.
- Security advisors: 1 INFO (RLS enabled without policy), 3 WARN (anon and authenticated SECURITY DEFINER access, leaked-password protection). Review their exact objects and intentional grants; do not revoke public functions blindly. No new DDL.
- A3 log query failed (UNKNOWN_IDENTIFIER body; schema description backend error). No attribution of HTTP 503 possible from those results.

## Migration boundaries
Do not copy or remove the disposable guard from existing SQL. It uses fixture public.profiles/fleet/driver rows and operational t2 tables; fixture policies are not hosted policies. New cloud schema must own synthetic operational tables exclusively; only narrowly reviewed read-only Auth/profile identity dependency, no writes or broad SELECT on live T1 or canonical t2. All fixture identities must be newly mapped to admitted actual QA users, not inserted into auth.sessions. Do not use t2_inventory_qa/A3 as if it implemented the P06 contracts.
1. Prepare full isolated schema/commands/projections migration, default OFF, no grants web, NOLOGIN gateway and no seed secrets; review and test from clean PG17 using actual hosted schema compatibility evidence.
2. Generate timestamp via pinned Supabase CLI migration new; verify migration history, schema fingerprint, rollback of new isolated objects and restore procedure. Obtain TI backup/window and QA actor/permission matrix. No db push from disposable artifacts.
3. Install reviewed migration with control disabled, verify ownership/RLS/grants/advisors; provision dedicated aveliza_p06_cloud_ro credential and separate HMAC via approved secret channel. No credentials in GitHub.
4. Deploy independent JWT-verified QA endpoint with dedicated secret config and approved origins only after review. Do not alter A3. Prove TLS and current_user/session_user/read_only, actual Auth session and own/foreign receipt denial.
5. Temporarily enable read-only admission for approved accounts; verify READ/SNAPSHOT and revocation; close controls and record audit. Only then address write certification and 06C.3.4.

## Transport artifact
persist06HostedSqlPort.ts fixes one parameterized invocation of future persist06_cloud_gate.invoke; validates known pooler/project/role/port, explicit CA and hostname verification, disallows default postgres/A3, checks effective/login role and read-only transaction before invocation, rejects all mutation opcodes, returns coarse error categories without raw messages. Shared review adapter pins postgres.js 3.4.7; it has no serving entrypoint and is not deployed. Node tests exercise config and injected transaction, not network/TLS or runtime Deno. The actual gateway, roles, schema, secrets, admissions and endpoint remain uninstalled. No claim of Cloud connectivity.
