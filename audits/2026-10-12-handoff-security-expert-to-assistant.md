# Handoff — Security → Front Office

**Task:** Pre-build threat model for the confirmed in-app chat feature (renter ↔ host), requested by the user as a required build gate.
**State:** `done` (the review is complete; it **blocks** `12.1` until the two decisions below are made).

## Changed

None. This is a design review — no application code was written and `ROADMAP.md` was not edited. The security-first rule (`project-docs/AGENTS.md:3-11`) and `TEAM.md:53-56` ("Security is a stop, not a note") require this to reach you before Build starts.

## Verified

```
$ rg -l "conversation|messages|in-app chat|messaging" backend/app frontend/react/src frontend/ionic-react/src
(no matches)
$ rg -l "SoftDeletes" backend/app/Models
(no matches)
$ grep -n "nudge-only" project-docs/SESSION_NOTES.md
236:- Verification is **nudge-only, no enforcement** (user decision) — nothing is gated, so the 9 existing seeded accounts with a null `email_verified_at` are not locked out.
$ sed -n '226,231p' backend/vendor/laravel/framework/src/Illuminate/Routing/Middleware/ThrottleRequests.php
        if ($user = $request->user()) {
            return $this->formatIdentifier($user->getAuthIdentifier());
        } elseif ($route = $request->route()) {
            return $this->formatIdentifier($route->getDomain().'|'.$request->ip());
        }
```

Full findings, ranked, with `file:line` citations: `audits/2026-10-12-security-expert-in-app-chat-threat-model.md`.

## Not done / do not redo

**Deliberately not done:**
- No code, migrations, or roadmap edits — per role and per the task.
- No live HTTP probing — this is a pre-build design review; there is no chat endpoint to probe yet. Findings are design-level, which is the point of a pre-build gate.

**Do not redo:**
- Do not re-litigate the transport choice. Polling-vs-websockets was decided (architecture `:64-81`); it adds no new auth surface and is not the risk here.
- Do not treat "store plain text / render as text" as an open XSS question — it is correct for React and is only a *pin it with a test* item (audit Finding 10).
- Do not re-derive the abuse anchor; it was verified to prevent arbitrary user↔user DMs and host-initiated cold outreach (audit "Checked, found nothing").

**Open questions for Front Office (the human decides):**
1. **Does v1 ship the open `sale`/`rent_business` pre-booking path at all?** Its stated dependency (P4 report/block + moderation, `ROADMAP.md:261-265,287-290`) is unbuilt. This is the top finding and the one decision that changes the scope.
2. **What does "confirmed booking" mean over time?** Cancellation must be a hard stop on new messages, and the `long_term` `rent_personal` case must be resolved — as written, the gate is unsatisfiable for a long-term personal listing (`StoreRentPersonalRequest.php:28` vs `BookingController.php:100-104`).

## Evidence

- Design under review: `audits/2026-10-12-senior-dev-in-app-chat-architecture.md`, `audits/2026-10-12-product-analyst-in-app-chat-scope.md`, `project-docs/ROADMAP.md:274-302`.
- Confirmed scope (open path): `ROADMAP.md:279-281`; its dependency: `ROADMAP.md:287-290`, `:261-265`.
- Booking gate mechanics: `BookingController.php:100-104,144-146`; scope `:116,:187`.
- Server-derived-key precedent: `Rating.php:14-28`.
- Throttle keyed per user: vendor `ThrottleRequests.php:224-233`; cheap registration `AppServiceProvider.php:54-56`; nudge-only verification `SESSION_NOTES.md:236`.
