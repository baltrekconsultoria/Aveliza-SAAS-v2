# 3B.3.4C.2 / 3B.4 — Review contract
Previous seven jobs: not independently confirmed; connector SHA lookup returned no PR runs. Obtain exact push run ID.
Private candidate freshness_server_candidate.sql: uses server clock, PRODUCTIVE scope, FOR SHARE lock, no API grants. Not bound to existing commands. Must inventory exact write RPCs, review their owners and ACL/RLS, and invoke assertion after authentication/idempotent receipt lookup and before new mutation, within same transaction. A replay of a committed request must not become a new mutation. Preserve already committed operations.
Important: the existing page-wise replica can expose intermediate mutations; freshness alone does not certify a coherent published snapshot. Require publication barrier or versioned snapshot and lock ordering with ingestion; do not activate worker until resolved.

## Worker port contract (design, not deployed)
- Separate QA and production configuration, credentials, site/list identity, cursor and run scope. Default disabled; QA only after explicit authorization; production separate gate.
- Schedule target every five minutes, non-overlapping per scope/list. No scheduler configured in this cut.
- Acquire persistent run ownership via p07_sales_sync_start; a crashed RUNNING run needs explicit fenced recovery, never mark an active run failed just because a timer fired.
- GET Graph using persisted cursor; validate next/delta link origin and list; project with existing mapper. Atomic p07_sales_apply_page with expected cursor version and stable request key per run/page. Retry uncertain response with identical request key and payload; do not fetch replacement page until receipt reconciled. Persist/recover pending request identity and payload securely; do not log tokens or cursors.
- Final page only updates successful freshness. 429 bounded retry; 410 stop and request approved rebaseline. Never silently reset cursor. No SharePoint writes.
- Baseline both lists before publication; retention pending; no production data loading.
## Required tests
- Real PG17 disposable: missing baseline, stale one list, future/infinite timestamps, fresh state, QA-only state, ACL denials. Boundary 15 min exact via pure policy tests; server clock tests use margin.
- Two sessions: hold freshness row lock while attempting rebaseline/update; verify serialization and no new mutation on stale state. Test lock ordering/deadlocks. Verify receipt replay after expiry, different payload conflict, cursor CAS and takeover fencing.
- Worker transport doubles: crash before and after commit, lost acknowledgement, duplicate requests, two competing workers, separate scopes/lists, 429/410, partial baseline and publication barrier.
- No installation or publication. Both original SQL blobs remain unchanged. This candidate is not a formal migration and no server integration or new tests have been certified yet.
