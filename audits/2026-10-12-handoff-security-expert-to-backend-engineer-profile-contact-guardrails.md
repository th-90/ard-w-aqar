# Handoff — Security → Build (backend-engineer)

**Task:** Review the implementation of guardrails #3 (dedicated rate limit + distinct-target cap) and #4 (audit logging on each contact reveal) on `GET /users/{id}/profile`, and report whether a non-privileged viewer can bypass the cap or evade the audit. Requested by the user (Front Office).
**State:** `done` (review complete, read-only). The **fixes below are not applied** — this is the report's action list for Build.

## Changed

No application code was edited — security reports, it does not patch.

| File | Change |
|---|---|
| `audits/2026-10-12-security-expert-profile-contact-guardrails.md` | New review report (summary, findings, repro, fixes). |
| `audits/2026-10-12-handoff-security-expert-to-backend-engineer-profile-contact-guardrails.md` | This handoff. |

## Verified

```
$ ./vendor/bin/phpunit tests/Feature/ProfileContactVisibilityTest.php
{"tool":"phpunit","result":"passed","tests":15,"passed":15,"assertions":40,"duration_ms":446}

$ ./vendor/bin/phpunit /tmp/opencode/TmpSecurityProbeTest.php    # temporary probe, not left in-tree
[PROBE] rows after 5 identical re-views of one target = 5
{"tool":"phpunit","result":"passed","tests":1,"passed":1,"assertions":6,"duration_ms":321}
```

Every claim carries a `file:line` in the report. Key anchors: `UserProfileController.php:157-165` (guard) vs
`:123-130` (insert); `AppServiceProvider.php:70-74` (limiter), `:54-56` (register); `AuthController.php:158-172,218`
(`allUsers` bulk reveal); migration `:30-31` (cascade FKs).

## Not done / do not redo

**Deliberately not done:**
- No fix applied for any finding — all are code changes owned by Build (the concurrency fix, the audit-row dedupe, the
  `allUsers` audit gap).
- Guardrail #6 (verified viewer) is still unimplemented; the review did **not** treat that as a regression, per instruction.

**Do not redo:**
- Do not "fix" this by lowering the shared `throttle:300,1` group (`routes/api.php:100`) — it covers every authenticated
  endpoint. The dedicated `profile-contact` limiter is already the right shape.
- The cap firing at exactly N is **correct** (30 allowed, 31st blocked; `ProfileContactVisibilityTest.php:209-229`). There
  is no off-by-one to chase.
- Audit evasion from the profile endpoint itself was **checked and found impossible** — do not re-investigate the happy
  path. The real gaps are concurrency (Finding 1), write amplification (Finding 2) and the admin bulk path (Finding 3).
- The multi-account ceiling (Finding 4) is **by design**; do not "fix" the per-account keying without deciding the
  account-cost question first (that is where guardrail #6 belongs).

**Open questions for backend-engineer / product owner:**
- For Finding 1: transaction+lock, or a DB `(viewer_id, target_id, window_bucket)` constraint? Security prefers the
  constraint (the database guarantees it, application timing does not).
- For Finding 3: audit `allUsers`, or narrow the documented claim? A control that overstates its coverage is worse than a
  named gap.

## Evidence

Full citations, severity reasoning, reproduction (including the exact probe output) and recommended fixes are in
`audits/2026-10-12-security-expert-profile-contact-guardrails.md`. The probe test was written to `/tmp/opencode/` and
never added to the repository; `git status` on `ard-w-aqar` shows no artifact from this review.
