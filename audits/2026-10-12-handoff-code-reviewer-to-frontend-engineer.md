# Handoff — code-reviewer → frontend-engineer

**Task:** Independent review of the uncommitted diff closing findings #2 and #4 (requested by the author).
**State:** `done` — review complete, no blocking findings; one pre-existing issue handed off.

## Changed

Read-only review. No application code touched. One artifact written:

| File | Change |
|---|---|
| `audits/2026-10-12-code-reviewer-close-two-findings.md` | New review report (verdicts on #2/#4, regression table, residual finding A) |

## Verified

```
$ git -C /home/admin/AGY/ard-w-aqar diff
(4 files: AuthContext.jsx, authService.js, EmailVerificationBanner.jsx, DashboardAdminPage.jsx)

$ npx vite build          # in frontend/react
552 modules transformed ... built in 598ms

$ npm run lint            # oxlint — pre-existing warnings only, none on changed lines
$ npm run verify
OK — 8 page wrappers wired correctly.
```

## Not done / do not redo

**Deliberately not done:**
- Did not edit any code (code-reviewer is read-only by design).
- Did not re-review the rest of the host-verification feature — out of scope per the request.

**Do not redo:**
- Findings #2 and #4 **are closed**; the interleavings were replayed against the new code. No need
  to re-open them.
- The banner's `refreshCurrentUser` no longer writing `auth_user` is **intentional** — do not add
  the write back when "fixing" something else; it was the source of #4.

**Open questions for frontend-engineer:**
- Finding A (report §Q3, `ProfileSettingsPage.jsx:115,163`): the profile-save and role-toggle
  handlers both `setUser` a full user snapshot after an `await`, guarded only by independent flags
  (`:501` vs `:537,589`). Concurrent clicks can revert each other's fields in context + localStorage.
  Same class as #4 and pre-existing; decide whether to convert them to the `(prev) => next` merge
  form the diff introduced (`AuthContext.jsx:16-18`). Confirm whether Q3's scenario is considered in scope.

## Evidence

- Report: `audits/2026-10-12-code-reviewer-close-two-findings.md` (all claims carry `file:line`).
- The two in-flight id usages in the admin page: `grep -rn verificationActionId frontend/react/src`
  returns only `verificationActionIds` (7 hits, no stale single-id reference).
- `refreshCurrentUser` single caller: `grep -rn refreshCurrentUser frontend/react/src`.
