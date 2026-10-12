# Code Review — Close findings #2 and #4 (DashboardAdminPage, AuthContext/banner)

Date: 2026-10-12
Reviewer: code-reviewer
Scope: uncommitted working-tree diff in `/home/admin/AGY/ard-w-aqar`, 4 files:
`contexts/AuthContext.jsx`, `services/authService.js`, `components/EmailVerificationBanner.jsx`,
`pages/DashboardAdminPage.jsx`.
Basis: `git -C /home/admin/AGY/ard-w-aqar diff` (read-only; no application code edited).

## Summary

| # | Severity | Location | Finding |
|---|----------|----------|---------|
| — | **Closed** | `DashboardAdminPage.jsx:58-74,110,123,141,155,409-520` | **#2 closed.** The Set of in-flight ids removes the "A's `finally` clears B" race. |
| — | **Closed** | `AuthContext.jsx:28-48`, `EmailVerificationBanner.jsx:27-33`, `authService.js:127-128` | **#4 closed.** No stale full-snapshot write to context or localStorage from the banner; updater resolves against latest state. |
| A | Low (pre-existing, informational) | `ProfileSettingsPage.jsx:115,163` | Only the banner was converted to the updater form. Other awaited-then-`setUser` full-snapshot flows can still clobber each other (e.g. profile-save vs role-toggle). Not introduced by this diff. |
| B | Low (missing tests) | `AuthContext.jsx:30-36`, `DashboardAdminPage.jsx:58-74` | The two changed behaviours (Set concurrency, updater `setUser`) have no test; repo has no frontend harness. Project-level, non-blocking. |

**No blocking findings. The diff is sound and does what it claims.**

## Verdicts

### Q1 — Do the changes close #2 and #4, including the described interleavings?

**#2 — YES.** The original defect: a single `verificationActionId` meant row B could start
while row A was in flight, and A's `finally` cleared the shared value. The fix uses a `Set`
of in-flight ids (`DashboardAdminPage.jsx:58-60`) with a functional-update helper
(`DashboardAdminPage.jsx:67-74`). Replaying the exact interleaving:

1. Approve A -> `setVerificationAction(A, true)` -> `{A}` (`:110`).
2. Approve B -> `{A,B}` (`:110`). Both stay individually disabled
   (`disabled={verificationActionIds.has(v.id)}`, `:409,416`; modal `:511,518,520`).
3. A resolves -> `finally` `setVerificationAction(A, false)` -> `{B}` — **B stays pending** (`:123`).
4. B resolves -> `{}` (`:123`).

In-flight state for B is no longer cleared by A. `handleConfirmReject` correctly captures the
id before the request (`DashboardAdminPage.jsx:140`) because success nulls `rejectingVerification`
at `:146`; the `finally` still has the id. No stale `verificationActionId` reference remains
(`grep -rn verificationActionId src/**/*.jsx` -> only the new `verificationActionIds`, 7 hits).

Same-id double-fire is not reachable: both the list buttons (`:409,416`) and the modal buttons
(`:511,518`) gate on `has(v.id)`, and React flushes the discrete click update before the second
click of a double-click.

**#4 — YES.** The original defect: the banner's awaited `getMe()` could land *after* a
concurrent role toggle and revert the role in context **and** localStorage. Three mechanisms
now block it:

- `refreshCurrentUser` is a pure fetch (`authService.js:127-128`) — it can no longer write
  `auth_user` at all. (Only caller is the banner; verified `grep -rn refreshCurrentUser src`.)
- The banner merges one field: `setUser((prev) => ({ ...prev, email_verified: isVerified }))`
  (`EmailVerificationBanner.jsx:33`).
- `setUser` resolves the updater against `userRef.current`, the latest user
  (`AuthContext.jsx:31-33`), not the render closure it started in.

Replaying the described interleaving (stale profile lands last):

1. Banner sends GET `/auth/profile` (`EmailVerificationBanner.jsx:27`); server handles it with
   the old role.
2. User toggles role; `toggleRole` writes localStorage (`authService.js:83`) and
   `setUser(updatedUser)` runs (`ProfileSettingsPage.jsx:163`) -> `userRef.current` = new role.
3. Stale banner response lands -> `prev` = new role -> merged = new role + `email_verified`.
   Role is preserved in both context and localStorage.

Applies in either completion order (verified by walking both).

### Q2 — Does the function-form `setUser` + `userRef` regress existing callers?

**No.** `setUser` only treats the argument as an updater when `typeof nextUser === "function"`
(`AuthContext.jsx:31-32`); every existing caller passes a plain object, so behavior is unchanged.
`userRef` is written by *every* path that writes `user` state, so it cannot drift:

| Path | Writer | `userRef` sync |
|---|---|---|
| `setUser(obj)` | `AuthContext.jsx:30-36` | `:33` (before `setState`) |
| `refreshUser()` | `AuthContext.jsx:38-42` | `:40` |
| `clearUser()` | `AuthContext.jsx:44-48` | `:45` (`{}`, matches `:47`) |
| login | `authService.js:24` -> `App.jsx:85 refreshUser()` | `:40` |
| social callback | `socialAuthService.js:54` -> `SocialAuthCallbackPage.jsx:60` -> `App.jsx:85` | `:40` |
| logout | `authService.js:57` -> `App.jsx:96 clearUser()` | `:45` |
| toggleRole | `authService.js:83` -> `ProfileSettingsPage.jsx:163 setUser` | `:33` |
| impersonate | `DashboardAdminPage.jsx:212` -> `:213 setUser` | `:33` |
| return-to-admin | `DashboardLayout.jsx:82` -> `:83 setUser` | `:33` |
| ConnectedAccounts `onUserChange` | `ConnectedAccounts.jsx:70` (object) -> `setUser` | `:33` |
| 401 interceptor (removes) | `axiosClient.js:66` | full-page `window.location.replace` (`:67`) |

`setState` is reached only at the three AuthContext lines above; there is no fourth writer of
the `user` state, so `userRef` and `user` stay equal. No caller invokes `setUser()` with no
argument (`grep -rn "setUser()" src` -> no hits), which is the one input that would poison
localStorage with the string `"undefined"`.

The 401 interceptor is the only writer that does not touch state or `userRef`, but it does a
hard navigation (`axiosClient.js:67`), so the provider remounts from `getUser()`
(`AuthContext.jsx:23`); the old `userRef` is discarded with the page. This divergence is
transient and pre-existing — not a regression.

### Q3 — Any remaining path where a stale full snapshot overwrites the user?

**One, pre-existing and outside the two findings.** The banner is now the only awaited flow
that uses the merge form. Every other awaited-then-`setUser` flow still writes a full snapshot,
so two of them racing can revert each other's field — including the role:

- Save profile: `handleSubmit` awaits `updateMyProfile` then `setUser(updatedUser)` with the
  full user (`ProfileSettingsPage.jsx:111,115`), submit disabled only by `loading` (`:501`).
- Toggle role: `handleToggleRole` awaits `toggleRole` then `setUser(updatedUser)` with the full
  user (`ProfileSettingsPage.jsx:160,163`), button disabled only by `roleLoading` (`:537,589`).

Trigger: on `/dashboard/profile`, click "Save Changes" and the host-role toggle before either
resolves; whichever response lands last overwrites context + localStorage with the other's
then-role. Same class as #4, but it predates this diff and this diff does not touch
`ProfileSettingsPage.jsx`. Worth a separate ticket, not a blocker here. The new docstring
already sets the standard it does not yet meet everywhere (`AuthContext.jsx:16-18`).

## What I verified / did not verify

**Ran:**
- `git -C /home/admin/AGY/ard-w-aqar diff` and `git status` — 4 files, scope confirmed.
- `npx vite build` -> `552 modules transformed ... built in 598ms` (pass; only the pre-existing
  500 kB chunk warning).
- `npm run lint` (oxlint) -> only pre-existing warnings. The `EmailVerificationBanner.jsx:54`
  `set-state-in-effect` and `AuthContext.jsx:57` `only-export-components` warnings are on
  pre-existing lines, not introduced here.
- `npm run verify` -> `OK — 8 page wrappers wired correctly.`
- Greps listed inline above (`verificationActionId`, `setUser(`, `setUser()`, `onUserChange`,
  `refreshCurrentUser`, `toggleRole`).

**Did not:** run any browser-level exercise of the two interleavings — static trace only. No
frontend test harness exists in this repo, so findings A and B are reasoned from code, not from
executed tests.
