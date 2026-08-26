# AUTH_BOOTSTRAP.md

See also: [BUSINESS_RULES.md](BUSINESS_RULES.md) · [DATABASE.md](DATABASE.md) · [AUTH_USER_PROVISIONING.md](AUTH_USER_PROVISIONING.md) (invite-based provisioning for every subsequent user, once an administrator exists)

Conceptual procedure for provisioning the **first administrator** of Aveliza.

> This document contains **no** real UUIDs, emails, passwords, or executable
> commands with real data. It describes *what* must happen and *why*, not a
> copy-paste script. Every concrete value is provided at run time by an
> operator working in a trusted environment.

---

## 1. The bootstrap problem

The `auth_roles_foundation` migration deliberately ships with:

- no seed data,
- no hard-coded administrator,
- `role` NULL and `is_active = false` for every newly created profile.

This is intentional. Authorization is never derived from the sign-up payload
(`raw_user_meta_data`), so a brand-new project has **zero** administrators. The
guards in `admin_set_user_role` / `admin_set_user_active` require an *already
active administrator* to promote anyone — a deliberate chicken-and-egg lock.

Breaking that lock **once**, safely, is the entire purpose of bootstrapping.

---

## 2. Trust boundary

The first promotion must be performed with a **privileged database role**
(the service/owner role) from a **trusted environment**, never from the
frontend and never with the `anon`/`authenticated` keys.

Acceptable environments:

- Local Docker (`supabase start`) against the local database.
- A one-off maintenance session using the project's service-role connection,
  executed by a human operator, over a secure channel.

Unacceptable:

- SQL run from the browser / client bundle.
- Embedding the service-role key anywhere in frontend code or `.env` files
  that ship to the client.
- Committing any command that contains the real administrator's identifiers.

---

## 3. Ordered steps (conceptual)

1. **Create the identity through normal Auth.**
   The future administrator signs up (or is invited) through Supabase Auth like
   any other user. The `on_auth_user_created` trigger automatically creates the
   matching `public.profiles` row with `role = NULL` and `is_active = false`.
   At this point the account exists but can do nothing.

2. **Locate the new profile id — out of band.**
   The operator identifies the correct `auth.users` row (for example by the
   email the person used to register) and notes its `id`. This lookup happens
   inside the trusted session; the identifier is never written into version
   control.

3. **Promote, using the privileged role, bypassing the guards.**
   Because there is no existing administrator, the RPCs cannot be used yet.
   The operator therefore performs a **direct, privileged update** of that one
   profile row: set `role` to the administrator value and `is_active` to true,
   and stamp `role_changed_at` / `status_changed_at`. This is the single
   manual write that seeds the system. (There is no `email` column to set —
   `auth.users` remains the source of truth for it.)

4. **Record the bootstrap in the audit trail.**
   Insert two `profile_access_audit` rows documenting the manual promotion
   (one `set_role`, one `set_active`). Both `profile_id` and `actor_user_id`
   are `NOT NULL`; since there is no interactive actor, use the documented
   bootstrap sentinel `00000000-0000-0000-0000-000000000000` as
   `actor_user_id` (the columns carry no foreign key, so the sentinel is
   accepted and preserved as a technical identity snapshot). `profile_id` is
   the new administrator's own id.

5. **Verify.**
   Confirm exactly one active administrator exists and that
   `public.is_admin()` returns true when evaluated as that user. From here on,
   **all** further role/status changes must go through the RPCs, never manual
   updates.

---

## 4. Invariants the bootstrap must not violate

- Exactly **one** manual promotion. Every subsequent administrator is created
  through `admin_set_user_role` + `admin_set_user_active` by the first admin.
- The `profiles_active_requires_role` constraint still holds: never set
  `is_active = true` while `role` is NULL.
- The service-role credential used for the bootstrap is **never** persisted in
  client-facing configuration and is rotated according to project policy.
- The manual step is the only place the guards (no self-demotion, no zero-admin,
  no self-deactivation) are bypassed. Never disable those guards in the RPCs to
  "make bootstrap easier."

---

## 5. Recovery / lock-out

If the organization ever reaches **zero** active administrators (the RPC guards
make this hard, but operational accidents happen), recovery is the same
privileged, out-of-band operation as the initial bootstrap: a trusted operator
promotes a chosen existing profile back to an active administrator using the
service/owner role, then records it in `profile_access_audit`.

---

## 6. What this document deliberately omits

- Real emails, UUIDs, passwords, or connection strings.
- Copy-paste SQL with concrete identifiers.
- Any bootstrap value committed to the repository.

Those are supplied by the operator at execution time, in the trusted
environment, and discarded afterwards.

---

## 7. Driver profile linkage

Bootstrapping an `administrator` (above) is a separate concern from linking a
`driver` profile to an actual `public.drivers` row — the latter is not a
one-time bootstrap, it happens for every driver onboarded.

A `driver` sign-up (via `admin-create-driver-user` or `admin-invite-user`,
see [AUTH_USER_PROVISIONING.md](AUTH_USER_PROVISIONING.md)) creates the
`auth.users` + `profiles` row exactly like any other role. That alone is
**not** enough for the person to use Mi Carga: every Chofer-facing RPC
resolves `auth.uid()` to a `public.drivers` row via `drivers.profile_id`, and
if no such row exists, every one of those RPCs raises the domain error
`driver.profile_not_linked` (mapped to a friendly message in the frontend,
never a raw 400). This was confirmed against a real case during QA: a
`driver` profile existed with no matching `drivers.profile_id` — code and
RPC behaved correctly (a data-integrity error, not a bug); the fix is
linking (or creating) the correct `drivers` row, done deliberately by an
administrator with real evidence of which driver the profile belongs to,
never inferred automatically.

Chain that must hold for Mi Carga to work for a given person:

```
auth.users (id)
  → profiles.id = auth.users.id, profiles.role = 'driver', profiles.is_active = true
    → drivers.profile_id = auth.users.id
```

See [DRIVER_APP.md](DRIVER_APP.md#login-y-vínculo-choferperfil) for the
user-facing behavior.
