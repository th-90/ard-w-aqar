# Security review — contact-reveal guardrails #3 (distinct-target cap) and #4 (audit log)

- **Date:** 2026-10-12
- **Reviewer:** `security-expert`
- **Scope:** the just-implemented guardrails from `audits/2026-10-12-security-expert-profile-contact-exposure.md`:
  `UserProfileController.php` (`contactInfoFor`, `guardDistinctTargetVelocity`), `Models/ContactReveal.php`,
  `database/migrations/2026_10_12_130000_create_contact_reveals_table.php`, `config/profile.php`,
  `tests/Feature/ProfileContactVisibilityTest.php` (the 6 new tests), `routes/api.php:150-151`,
  `AppServiceProvider.php:70-74`.
- **Nature:** post-implementation, **read-only**. No code was edited. This report reviews someone else's implementation.
- **Verdict:** The two guardrails are a real improvement and the core logic is correct (the cap fires at exactly N distinct
  targets; every non-self, non-null reveal is logged). They are **not** a wall: the cap is defeated by concurrency
  (Finding 1) and by multi-account (Finding 4, as expected), and the audit arm does not actually cover *every* reveal
  (Finding 3) and can be flooded without bound (Finding 2). Ranked worst first.

---

## Summary

| # | Severity | Finding | Location |
|---|----------|---------|----------|
| 1 | **Medium** | Distinct-target cap is a non-atomic check-then-insert (TOCTOU). N concurrent reveals of distinct targets all read the same pre-insert count and all pass, so a burst exceeds the 30/window cap by the concurrency factor. | `UserProfileController.php:157-165` (guard) vs `:123-130` (insert); limiter `AppServiceProvider.php:70-74` |
| 2 | **Medium** | Every reveal writes an audit row, including repeat views of an already-revealed target (`test_re_viewing…` proves re-views are free for the cap but they still insert). No retention/pruning exists → unbounded table growth and audit-log flooding at the limiter's 60/min/account. | `UserProfileController.php:118-131`; probe output below; no prune (grep) |
| 3 | **Low** | Guardrail #4's claim that "each contact reveal is audited" is false for the privileged bulk path: `GET /admin/all-users` returns `email`+`phone_number` for the **entire** user table via `collectionWithContact` with **no** `contact_reveals` row. | `AuthController.php:158-172`, `:170`; `routes/api.php:218`; `UserResource.php:53-54` |
| 4 | **Low** | Cap is keyed on `viewer_id` alone; registration is 3/min/IP. Multi-account defeats it, as expected — the effective ceiling is ~5,400 distinct/hour per IP. | `UserProfileController.php:157`; `AppServiceProvider.php:54-56`; friction `RegisterationRequest.php:85-93` |
| 5 | **Low** | Audit rows are `cascadeOnDelete` on both FKs, so deleting a user erases their entire reveal trail (as viewer and as target). | migration `:30-31`; `AuthController.php:359` |
| 6 | **Low** | Coverage gaps: no test pins that a *privileged* reveal is logged, that a 429 writes no row, or that repeat views keep inserting. | `ProfileContactVisibilityTest.php:231-245`, `:247-259` |

---

## Answer to the question

**Can a non-privileged authenticated viewer bypass the cap, or evade the audit, to harvest at scale?**

- **Evade the audit on this endpoint: no path found.** `UserProfileController.php:81` is the sole publisher of
  `contact_info` (`grep -rn "contact_info" backend/app` → only `UserProfileController.php:80,90` use sites plus this one),
  and `contactInfoFor` writes a `ContactReveal` row on every reveal to a non-self viewer (`:118-131`). There is no branch
  that returns contact to a non-privileged non-self viewer without logging, and anonymous requests never reach the
  controller (`routes/api.php:100,150`; pinned by `ProfileContactVisibilityTest.php:124-132`). **Caveat:** the audit is
  not complete across the *system* — see Finding 3.
- **Bypass the cap: yes, two ways.** A **concurrent burst** (Finding 1) exceeds the stated 30/window; **multiple accounts**
  (Finding 4) each get an independent 30/window bucket. Neither is a code bug in the narrow sense — but together the cap
  is a speed bump, not a wall, which corrects the framing in the request.
- **Privileged-branch bypass: not reachable by a normal viewer.** `$isPrivileged` reads `$viewer->role->slug`
  (`UserProfileController.php:102-103`); role changes are admin-only (`AuthController.php:268`) and `toggleRole` only
  swaps `user`↔`host` (`AuthController.php:393`); registration forces the `user` role (`AuthController.php:46`). A null
  role falls through to the capped branch (`?? null`), i.e. fail-closed. Checked, nothing to report.
- **Wrong count / off-by-one: none.** The cap allows exactly `cap` distinct targets and blocks the next — verified by
  `ProfileContactVisibilityTest.php:209-229` (cap=2, third distinct → 429) and the whole file passing 15/15.

---

## Detail

### Finding 1 — Medium: the distinct-target cap is a TOCTOU and is bypassed by concurrency

**Location:** `UserProfileController.php:157-165` (read count, then abort) and `:123-130` (insert), called via `:118-121`.
Rate limit that gates the burst: `AppServiceProvider.php:70-74` (`profile-contact`, 60/min per `user:{id}|ip`).

**Path:** `guardDistinctTargetVelocity` runs a `SELECT DISTINCT target_id` (`:157-160`), decides (`:162-165`), and returns;
the caller only *afterwards* does `ContactReveal::create(...)` (`:123-130`). There is no transaction, no row lock, and no
unique constraint spanning the window. Two or more requests that arrive before the first `INSERT` commits each observe the
same pre-insert set, so each passes the `count() >= $cap` check (`:163`). The effective cap is therefore
`cap + (number of requests in flight before the first commit)`.

**Reproduction (reasoned from the code above; not live-fired in this review — the test DB is `sqlite :memory:` under a
single process per `phpunit.xml`, which cannot express true concurrency):**
1. Authenticate `viewer` (has revealed 0 targets).
2. Fire ~60 parallel `GET /users/{id}/profile` for 60 *distinct* opted-in ids from one IP. The `profile-contact` limiter
   admits 60/min (`AppServiceProvider.php:71`), and none has inserted yet, so all 60 pass the guard and insert.
3. Repeat from additional source IPs — the limiter is keyed `user:{id}|ip` but the **cap is keyed on `viewer_id` alone**
   (`:157`), so each new IP contributes another 60-request burst before the window fills.

**Impact:** a coordinated burst reveals `60 × (IPs in the burst)` distinct contacts in the first window instead of 30. This
directly defeats the guardrail's stated guarantee; it does not remove the per-window ceiling entirely (once the rows land,
new distinct targets are blocked for the window), so it multiplies rather than eliminates the limit.

**Recommended fix (structural):** make check-and-insert atomic so concurrent requests serialise:
- wrap the guard + insert in `DB::transaction(...)` with a per-viewer lock — e.g. `Cache::lock("contact-reveal:{$viewerId}")`
  around the pair, or a `SELECT … FOR UPDATE` on a per-viewer counter row — **reason:** a lock re-establishes the ordering
  the check assumes, so the count a request reads is the count that will be committed; or
- enforce it in the data layer with a `(viewer_id, target_id, window_bucket)` row and a DB unique constraint, incremented
  atomically — **reason:** the database, not application timing, then guarantees the ceiling.

### Finding 2 — Medium: re-viewing a revealed target still inserts, and nothing prunes the table

**Location:** `UserProfileController.php:118-131`. The guard at `:162-165` short-circuits only the *abort* for a target
already in the window; the `ContactReveal::create` at `:123` runs unconditionally whenever `! $isSelf` and at least one
field is non-null (`:110-112`).

**Reproduction (run, exact output):**
```
$ ./vendor/bin/phpunit /tmp/opencode/TmpSecurityProbeTest.php   # throws away test, DB :memory:
[PROBE] rows after 5 identical re-views of one target = 5
{"tool":"phpunit","result":"passed","tests":1,"passed":1,"assertions":6,"duration_ms":321}
```
The shipped test `test_re_viewing_the_same_target_does_not_count_twice` (`ProfileContactVisibilityTest.php:231-245`)
asserts only that both re-views return 200 — it never checks the row count, so the growth is unpinned.

**Impact:** an already-capped viewer can keep posting to the same target and each request appends a row. The
`profile-contact` limiter allows 60/min/account → ~86,400 rows/day/account before multi-account multiplication, with no
retention or pruning (`grep -rn "contact_reveals|prune|schedule" backend/app backend/routes backend/config` → no prune
job; the only `contact_reveals` references are the model, controller, config comment, migration and tests). Two effects:
(a) unbounded growth of an audit table on the primary DB, and (b) the actor being audited can flood the log, diluting the
signal Finding 3 is meant to preserve. It also enlarges the per-viewer `distinct()->pluck()` scan the cap itself runs.

**Recommended fix:** dedupe within the window — `updateOrCreate`/`firstOrCreate` keyed on
`(viewer_id, target_id, window bucket)`, or skip the insert when the pair is already present in the window — **reason:**
the cap already counts `DISTINCT target_id` (`:159`), so collapsing repeat rows does not weaken it, and it removes the
write amplification. Pair with a retention/pruning policy for `contact_reveals` so the audit trail has a bounded size.

### Finding 3 — Low: the bulk admin reveal is not audited

**Location:** `AuthController::allUsers` `:158-172`, reached by `GET /admin/all-users` (`routes/api.php:218`, admin-only
per `:160`). It returns `UserResource::collectionWithContact($users)` (`:170`), which emits `email` and `phone_number`
for every user (`UserResource.php:53-54`, gated off only by `hideContact`).

**Path:** a privileged token calls `/admin/all-users` once and receives the contact details of the entire user table. No
`ContactReveal` row is written — the audit is implemented only inside `UserProfileController::contactInfoFor`
(`:118-131`), whose comment claims "Revealing someone else's contact is audited" (`:114`).

**Impact:** privileged-only and the *capability* pre-existed, so this is not a new harvest primitive. The defect is that
guardrail #4 advertises "audit logging on each contact reveal" while the single largest reveal path has no audit row — a
detection control that gives false assurance, and exactly the path an insider/compromised-admin bulk dump would use.

**Recommended fix:** write an audit event in `allUsers` (one `contact_reveals`/bulk-audit row per request, or per target),
or explicitly narrow the documented claim to the public-profile endpoint. **Reason:** an audit control is only worth its
cost if its coverage matches its description.

### Finding 4 — Low: the cap is per account; multi-account defeats it (confirms the request's expectation)

**Location:** count keyed `where('viewer_id', …)` `UserProfileController.php:157`; registration limiter
`AppServiceProvider.php:54-56` (3/min/IP).

**Math:** 3 registrations/min/IP = 180 accounts/hour/IP; each account is independently capped at 30 distinct/hour → ~5,400
distinct contacts/hour/IP, and the `profile-contact` limiter (`:71`, per user+IP) never binds because the cap is far lower.
The request's expectation ("speed bump, not a wall") is **confirmed**.

**One correction / added friction:** each registration requires an `email` **and** a `phone_number` that are globally
unique (`RegisterationRequest.php:85-93`), and `phone_number` must match `^\+?[1-9]\d{0,2}\d{7,14}$` (`:49`). Phone is not
verified (no SMS step), so an attacker can synthesise unique, regex-valid numbers — but they cannot simply reuse one. This
raises the cost slightly above "free throwaway accounts" without changing the conclusion.

**Recommended fix:** treat this as an accepted ceiling or tie the viewer requirement to something costlier
(guardrail #6, verified viewer / verified phone on the *viewer*) — **reason:** a per-account cap is only as strong as the
cost of an account, and phone-verifying the viewer is the cheapest lever that raises it.

### Finding 5 — Low: deleting a user erases their reveal trail

**Location:** migration `2026_10_12_130000_create_contact_reveals_table.php:30-31` (`cascadeOnDelete` on both
`viewer_id` and `target_id`); deletion path `AuthController::deleteUser` `:359` (`$targetUser->delete()`).

**Impact:** an admin deletion (the only deletion path; there is no self-delete route) destroys both "who this user
revealed" and "who revealed this user" history. Audit records are meant to outlive the subject where lawful. Low because
deletion is admin-only and gated by role hierarchy (`:342-357`).

**Recommended fix:** `nullOnDelete` + soft-delete users, or a dedicated append-only audit store not FK-coupled to `users`.

### Finding 6 — Low: coverage gaps in the new tests

**Location:** `ProfileContactVisibilityTest.php`. The six new tests pin the happy paths and the cap boundary, but:
- `test_a_privileged_viewer_is_not_capped` (`:247-259`) asserts only 200s; it never asserts the privileged reveal *was*
  logged, so the "privileged are audited" branch (`:118-131`, `:123`) is unpinned.
- Nothing asserts a 429 leaves **no** audit row (the abort at `:164` precedes the insert at `:123`; correct today, unguarded).
- `test_re_viewing…` (`:231-245`) does not assert row growth (Finding 2).

**Recommended fix:** three small assertions in the existing style (see the audit table directly, `assertDatabaseCount`).
**Reason:** the whole point of guardrail #5 in the prior report was to stop silent regression; a branch with no assertion
is the branch that regresses.

---

## Checked, found nothing

- **Audit evasion on `/users/{id}/profile` for a non-self, non-privileged viewer** — no path; sole publisher is
  `UserProfileController.php:81`, and every non-null reveal to a non-self viewer inserts at `:123`. Anonymous cannot reach
  the controller (`routes/api.php:100,150`).
- **Reaching the uncapped privileged branch as a normal viewer** — not possible: role is server-assigned
  (`AuthController.php:46`), admin-only to change (`:268`), and `toggleRole` is `user`↔`host` only (`:393`).
- **Off-by-one / wrong distinct count** — none; `cap=2` blocks the third distinct target (`:209-229`).
- **Cap leaking raw PII** — the `contact_reveals` row stores `viewer_id`, `target_id`, `ip`, and two booleans; no email or
  phone (`migration:30-35`, `ContactReveal.php:24-31`). Correct: the log is not a second copy of the data it protects.
- **Config disabled-guard path** — `cap <= 0` disables the guard (`:151-153`); it defaults to 30 (`config/profile.php:20`),
  so this is opt-out for the operator, not attacker-reachable.

## Verification

```
$ ./vendor/bin/phpunit tests/Feature/ProfileContactVisibilityTest.php
{"tool":"phpunit","result":"passed","tests":15,"passed":15,"assertions":40,"duration_ms":446}

$ ./vendor/bin/phpunit /tmp/opencode/TmpSecurityProbeTest.php   # temporary probe, not left in-tree
[PROBE] rows after 5 identical re-views of one target = 5
{"tool":"phpunit","result":"passed","tests":1,"passed":1,"assertions":6,"duration_ms":321}
```

Probe file written to `/tmp/opencode/TmpSecurityProbeTest.php` only; no application code or test was modified, and no file
was added to the repository. `git status` on `ard-w-aqar` shows `UserProfileController.php`,
`ProfileContactVisibilityTest.php`, `ContactReveal.php`, `config/profile.php` and the migration as the implementation
under review (`git diff` of the controller confirms the guard and audit blocks are the only new logic).
