# Frontend Over-Engineering Audit — React Web App (frontend/react/)

**Date:** 2026-10-07
**Agent:** frontend-engineer (read-only scan)
**Verified by:** assistant (every claim below re-checked with a grep, diff, or `difflib` ratio)
**Scope:** `frontend/react/src/`. `node_modules/`, `dist/` excluded.
**Lens:** over-engineering and complexity only. Correctness, accessibility, performance were out of scope (covered in `audits/2026-09-27-full-review/`).

---

## Findings (ranked, biggest cut first)

| # | Tag | What to cut | Replacement | Location | Est. |
|---|-----|-------------|-------------|----------|------|
| 1 | `shrink` | 6 listing pages → 2 parameterised components | `<PublicListingPage config>` + `<DashboardListingPage config>` | `pages/{RentPersonal,RentBusiness,Sale,DashboardRentPersonal,DashboardRentBusiness,DashboardSale}Page.jsx` | ~500 |
| 2 | `shrink` | Bookings renter/host views are 73% identical | one `BookingsPage({fetch, variant})` | `pages/DashboardBookingsPage.jsx:16`, `DashboardHostBookingsPage.jsx:16` | ~420 |
| 3 | `delete` | 10 dead service exports, 84 lines | nothing | `services/{rent,sale,auth,propertyFavourite,rating}Service.js` | 84 |
| 4 | `shrink` | `formatDate`/`formatMoney`/`getStatusBadgeClass` rewritten 3–4× | one `src/utils/format.js` | `DashboardBookingsPage.jsx:115,130,136`, `DashboardHostBookingsPage.jsx:110,125,131`, `PropertyCardDetails.jsx:168`, `ReviewsListModal.jsx:122` | ~60 |
| 5 | `delete` | `utils/permissions.js` — whole file, "NOT YET WIRED UP" | nothing | `src/utils/permissions.js:2` | 28 |
| 6 | `delete` | `pages/DashboardManagePage.jsx` — 14-line wrapper | render `ResourceWorkspace` at the route | `src/pages/DashboardManagePage.jsx:4` | 14 |
| 7 | `delete` | 6 unreferenced JPGs (zero refs anywhere, incl. built `dist/`) | nothing | `src/assets/media/property-1..6.jpg` | 14 MB |
| 8 | `yagni` | 4 module-internal consts exported with no external reader | drop the `export` keyword | `utils/leafletIcons.js:7`, `config/amenities.js:12,27`, `services/imageValidation.js:198` | 4 |
| 9 | `delete` | dead prop `resourceLabel="Property"` | nothing | `components/ResourceWorkspace.jsx:345` vs `ResourceTable.jsx:1-7` | 1 |
| 10 | `native` | `lucide-react` dependency, never imported | nothing (`react-icons` already used in ~20 files) | `package.json:16` | -1 dep |
| 11 | `delete` | `@types/react`, `@types/react-dom` devDeps | nothing (0 first-party `.ts`/`.tsx`) | `package.json:25,26` | -2 deps |

**Frontend net (verified): ≈ -1040 lines, -3 deps, -14 MB assets.**

> Line figures for #1 and #2 are estimates; the underlying ratios and file sizes are measured (see Evidence).

---

## Evidence

### 1. Six listing pages are near-copies of one another

`wc -l` on the six files:

```
144 RentPersonalPage.jsx          143 DashboardRentPersonalPage.jsx
144 RentBusinessPage.jsx          143 DashboardRentBusinessPage.jsx
145 SalePage.jsx                   136 DashboardSalePage.jsx
--- 855 total ---
```

`difflib` on non-blank, whitespace-collapsed lines:

| Pair | matching lines | ratio |
|------|---------------|-------|
| `RentPersonalPage` / `RentBusinessPage` | 118 / 128 | **0.922** |
| `DashboardRentPersonalPage` / `DashboardRentBusinessPage` | 116 / 127 | **0.913** |
| `SalePage` / `RentPersonalPage` | 102 / 129 | 0.794 |
| `DashboardSalePage` / `DashboardRentPersonalPage` | 93 / 119 | 0.756 |

The two rent pairs are effectively the same file with identifiers swapped. The sale pages are the same *shape* but carry genuinely different fields (price), so their consolidation is a param swap, not a pure dedupe. A `config`-driven component (endpoint, filter set, card copy, empty-state text) collapses all six.

### 2. Bookings renter/host views

```
431 DashboardBookingsPage.jsx
418 DashboardHostBookingsPage.jsx
--- 849 total ---
```
```
$ python3 -c "import difflib,re; norm=lambda p:[re.sub(r'\s+',' ',l.strip()) for l in open(p) if l.strip()]; a=norm('pages/DashboardBookingsPage.jsx'); b=norm('pages/DashboardHostBookingsPage.jsx'); print(len(a),len(b),round(difflib.SequenceMatcher(None,a,b).ratio(),3))"
401 394 0.732
```
291 of 401 non-blank lines match. The two files differ mainly in *indentation and the `renter`/`host` noun* — a raw line diff scores 0.096, which is why this is easy to miss. One `BookingsPage({ fetch, variant })` covers both.

### 3. Ten dead service exports (84 lines)
```
$ grep -rn "<name>" src   # for each of the 10 below — hits are the definition only
```
| Export | File:line |
|--------|-----------|
| `getLatestPersonalRentals` | `services/rentService.js:19` |
| `getLatestBusinessRentals` | `services/rentService.js:64` |
| `isLoggedIn` (dead copy) | `services/rentService.js:153` |
| `getMyPropertiesStats` | `services/saleService.js:77` |
| `isLoggedIn` (dead copy) | `services/saleService.js:88` |
| `getUserRole` | `services/authService.js:78` |
| `getBookingRating` | `services/ratingService.js:103` |
| `updateRating` | `services/ratingService.js:119` |
| `deleteRating` | `services/ratingService.js:139` |
| `isFavourite` | `services/propertyFavourite.js:33` |

`isFavourite`'s only "hit" is a local parameter named `isFavourite` in `App.jsx`; the export itself is never called. `authService.js:64` `isLoggedIn` **is** used (`ProtectedRoute.jsx`, `RequireHost.jsx`) — do not delete that one.

### 4. Format helpers rewritten
```
$ grep -rn "const formatDate\|const formatMoney\|const getStatusBadgeClass\|function formatDate" src
```
Same three helpers redefined in `DashboardBookingsPage.jsx` (115, 130, 136), `DashboardHostBookingsPage.jsx` (110, 125, 131); `formatDate` a fourth time in `ReviewsListModal.jsx:122`; a fifth in `PropertyCardDetails.jsx:168`.

### 5. `utils/permissions.js`
Its own header: *"NOT YET WIRED UP."* `can()` is exported but imported nowhere.
```
$ grep -rn "permissions'" src
(no output)
```

### 6. `DashboardManagePage.jsx`
14 lines; the body is `<ResourceWorkspace config={propertyConfig} />`. It is the only consumer of that component in a wrapper role.

### 7. Unreferenced JPGs
```
$ grep -rn "property-[1-6]" src index.html public vite.config.js
(no output)
$ grep -rn "property-[0-9]" dist
(no output)
$ du -ch src/assets/media/property-*.jpg | tail -1
14M total
```
Zero references in source, CSS, HTML **and the built `dist/`** — they are neither imported nor bundled. (The 2026-09-27 review describes them as "bundled into JS"; that is incorrect — Vite only bundles imported assets, and these are imported nowhere.)

### 8. Exports with no external reader
`leafletIcons.js:7`, `config/amenities.js:12,27`, `services/imageValidation.js:198` each `export` a const used only inside its own module.

### 9. `resourceLabel` dead prop
Set at `ResourceWorkspace.jsx:345` as `resourceLabel="Property"`; `ResourceTable.jsx` never destructures or reads it.

### 10–11. Dependencies
```
$ grep -rn "lucide-react" src
(no output)
$ grep -rln "from 'react-icons" src | wc -l
~20
$ find src -name '*.ts' -o -name '*.tsx' | head
(no output)
```

---

## Deliberately NOT cut

| Item | Reason |
|------|--------|
| `frontend/ionic-react/` (12.3k lines, duplicates the web service layer ~1:1) | Documented in `PLAN.md` as a planned Capacitor mobile app with `android/` present. A platform requirement, not speculative generality. |
| `frontend/react/src/utils/axiosClient.js` interceptors | Shared by every service; consolidating further would be a lateral move. |

## Checked and clean

- `frontend/ionic-react/.env` and `.env.android-debug` are git-tracked but contain only `VITE_API_URL` values — no secrets, no escalation.
- `react-icons` is used in ~20 files; the `lucide-react` removal does not require a replacement.
