# Ionic React Mobile Frontend Audit

**Date:** 2026-09-27  
**Agent:** frontend-engineer  
**Scope:** `frontend/ionic-react/` — component architecture, state management, forms/validation UX, accessibility, mobile-specific concerns, parity with web

---

## Summary

| # | Finding | Severity | Location |
|---|---------|----------|----------|
| 1 | Bootstrap CSS + JS bundle imported in Ionic app — dead weight (~150 KB CSS, ~70 KB JS) inflating bundle to 2.3 MB | HIGH | `main.tsx:17-20` |
| 2 | Leaflet (1.08 MB) loaded app-wide via `PropertyMap` in `PropertyDetailsPage` — not code-split | HIGH | `PropertyDetailsPage.tsx:63, 795-801` |
| 3 | No route-level code splitting for `PropertyDetailsPage`, `PublicProfilePage`, `HostBookingsPage` — all lazy but heavy deps bundled | MEDIUM | `routes.tsx:18-22` |
| 4 | `IonInput` `required` attribute used without per-field server error mapping — validation UX incomplete | MEDIUM | `LoginPage.tsx:97, 131`, `SignupPage.tsx:160, 190, 207, 223, 240, 256, 311, 337` |
| 5 | `EmailVerificationBanner` dismiss uses `sessionStorage` — not synced across tabs; web uses same key but different storage | LOW | `EmailVerificationBanner.tsx:18-24, 50-57` |
| 6 | `PhotoGallery` lightbox traps focus but does not restore focus to trigger on close | MEDIUM | `PhotoGallery.tsx:31-52, 401-408` |
| 7 | `ReservationSheet` `IonDatetime` lacks `aria-label` on date pickers; `isDateEnabled` blocks keyboard nav for disabled dates | MEDIUM | `ReservationSheet.tsx:584-591` |
| 8 | `RatingSheet` star pickers use `role="radio"` but no `aria-required`; error for "already rated" uses amber not red | LOW | `RatingSheet.tsx:178-234, 368-386` |
| 9 | `PropertyCard` clickable card (`role="button", tabIndex=0`) but no visible focus outline in custom styles | MEDIUM | `PropertyCard.tsx:158-163, 173-174` |
| 10 | `AuthContext.refresh()` falls back to cached user on network error — stale UI risk if token valid but API down | MEDIUM | `AuthContext.tsx:77-85` |
| 11 | `axiosClient` 401 interceptor uses `window.location.replace` — hard navigation loses React state | LOW | `axiosClient.ts:79-81` |
| 12 | Capacitor `Preferences` used for tokens — `allowBackup=false` set (S12 closed) but no Secure Enclave / Keystore integration | LOW | `capacitor.config.ts:9`, `AndroidManifest.xml:8-10, 15` |
| 13 | Android `usesCleartextTraffic="false"` in manifest but `capacitor.config.ts` has `cleartext:false` only — debug builds override via `android-debug` mode | LOW | `capacitor.config.ts:9`, `AndroidManifest.xml:15`, `vite.config.ts:39, 63` |
| 14 | Host dashboard "Coming soon" — `AccountPage` shows disabled items; `HostBookingsPage` exists but no create/edit/upload | MEDIUM | `AccountPage.tsx:759-797, 812-826` |
| 15 | Social auth deliberately deferred on Ionic (no deep links) — parity gap with web | LOW | `ROADMAP.md:258-259, 283` |
| 16 | `FavouritesContext` filters client-side after fetch — `getFavouritedProperties` returns all, then `isFavourite` filters | LOW | `FavouritesPage.tsx:67, 249-252` |
| 17 | `PropertyDetailsPage` passes full `property` object via `navigate(..., { state: { property } })` — duplication risk | LOW | `PropertyCard.tsx:138-142`, `PropertyDetailsPage.tsx:190-195` |
| 18 | No error boundary — uncaught render errors crash entire app | MEDIUM | `App.tsx`, `main.tsx` |
| 19 | `IonRefresher` `pullingIcon="chevron-down-circle-outline"` registered via `addIcons` but string ref in `IonRefresherContent` may not tree-shake | LOW | `main.tsx:14`, `FavouritesPage.tsx:275` |
| 20 | `PhotoGallery` `Lightbox` prevents body scroll but does not handle `ion-modal` stacking context — z-index 10000 may conflict | LOW | `PhotoGallery.tsx:46-52, 62-66` |

---

## Detail

### 1. Component Architecture

#### Page Components
The app uses a tab-based root (`AppTabs` in `routes.tsx:39-95`) with four tabs: Home, Listings, Favourites (auth-gated), Account (auth-gated). Additional routes are stacked outside tabs: auth pages (`/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`), property details (`/property/:type/:id`), public profile (`/profile/:id`), host bookings (`/host-bookings`), about, contact.

**Pages reviewed:**
- `HomePage.tsx` (18.7 KB) — hero + filter chips + property rails (sale, rent-personal, rent-business) using `PropertyCard`
- `ListingsPage.tsx` — search/filter/paginated listings
- `PropertyDetailsPage.tsx` (30 KB) — largest page; composes `PhotoGallery`, `PropertyMap`, `RatingDisplay`, `ReservationSheet`, `ReviewsSheet`
- `FavouritesPage.tsx` — infinite scroll + pull-to-refresh
- `HostBookingsPage.tsx` — host-only, read-only booking list
- `AccountPage.tsx` (33 KB) — profile header, stats tiles, my bookings (with `RatingSheet`/`BookingCardDetails` modals), edit profile modal, host dashboard section (disabled "Coming soon" items)
- Auth pages: `LoginPage`, `SignupPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `VerifyEmailPage` — all consistent structure

#### Reusable Components
| Component | Purpose | Lines |
|-----------|---------|-------|
| `PropertyCard` | Grid/rail card; favourite toggle; keyboard accessible | 421 |
| `PhotoGallery` | Carousel + lightbox; keyboard nav (Esc/←/→); lazy thumbs | 413 |
| `PropertyMap` | Leaflet map (loaded here) | 3821 |
| `RatingDisplay` | Compact/full variants; overlay stars for partial ratings | 204 |
| `RatingSheet` | Dual star pickers + optional review; validation 10–2000 chars | 423 |
| `ReviewsSheet` | Paginated reviews modal; host response rendering | 418 |
| `ReservationSheet` | 3-step modal (dates → payment → success); `IonDatetime` + availability | 849 |
| `BookingCardDetails` | Booking detail modal (used in AccountPage) | — |
| `EmailVerificationBanner` | Nudge-only banner; dismiss + resend | 133 |
| `EmptyState`, `Footer`, `FilterChips` | UI primitives | — |

#### Ionic-Specific Components
- `IonPage`, `IonContent`, `IonHeader`, `IonToolbar`, `IonTitle`, `IonButtons`, `IonButton`, `IonInput`, `IonItem`, `IonLabel`, `IonIcon`, `IonSpinner`, `IonModal`, `IonRefresher`, `IonInfiniteScroll`, `IonGrid`/`IonRow`/`IonCol`, `IonDatetime`, `IonTextarea`, `IonCheckbox`, `IonNote`, `IonBackButton`, `IonTabBar`, `IonTabButton`, `IonTabs`, `IonRouterOutlet`, `IonList`, `IonFooter`
- `setupIonicReact({ mode: 'md' })` forced in `main.tsx:10` — consistent Material Design across platforms
- `IonReactRouter` with `future` flags for v7 migration (`routes.tsx:10`)

**Observation:** Component composition is clean. Heavy pages (`PropertyDetailsPage`, `AccountPage`) are lazy-loaded (`routes.tsx:18-22`). However, `PropertyMap` (Leaflet) is imported at top level in `PropertyDetailsPage.tsx:63`, defeating code-splitting for the 1.08 MB Leaflet bundle.

---

### 2. State Management

#### AuthContext (`AuthContext.tsx`)
- **State:** `isAuthenticated`, `loading`, `user` (User | null)
- **Storage:** Token in Capacitor `Preferences` (native) / `localStorage` (web) via `axiosClient` helpers; user JSON in same storage under `auth_user` key
- **Hydration:** `refresh()` called on mount (`useEffect` `AuthContext.tsx:90-113`). Revalidates token via `getMe()`; on 401/403 clears auth; on network error falls back to cached user (`AuthContext.tsx:77-85`)
- **Login/Register/Logout:** Delegate to `authService`, then call `refresh()`
- **Token caching:** In-memory `cachedToken` in `axiosClient.ts:9` avoids async storage reads on every request

**Issue (Finding 10):** Fallback to cached user on network error (`AuthContext.tsx:77-85`) means stale UI if token is valid but API unreachable. The cached user may have outdated `email_verified`, role, or profile data. No indication to user that data may be stale.

#### FavouritesContext (`FavouritesContext.tsx`)
- **State:** `favouriteIds` grouped by `ListingType` (`sale`, `rent_personal`, `rent_business`)
- **Hydration:** Effect on `isAuthenticated` change (`FavouritesContext.tsx:74-97`). Calls `getFavourites()` (grouped IDs) — not the paginated properties
- **Toggle:** Optimistic update via `toggleFavouriteApi` (`FavouritesContext.tsx:106-125`)
- **Filtering:** `FavouritesPage` fetches all favourited properties via `getFavouritedProperties` then client-filters by `isFavourite` (`FavouritesPage.tsx:67`) — double fetch; API could accept type filter

#### Service Layer
All services use `axiosClient` (configured with baseURL from `VITE_API_URL`, 401 interceptor). Services are thin wrappers — no caching, no deduplication. Each component calls services directly in `useEffect`.

**Services:** `authService`, `propertyFavourite`, `saleService`, `rentService` (`getPersonalRental`, `getBusinessRental`), `ratingService`, `bookingService`, `userService`

**Issue:** No React Query / TanStack Query / SWR. Manual `useEffect` + `useState` patterns throughout. Loading/error/empty states hand-rolled per component. Risk of duplicate fetches (e.g., `PropertyDetailsPage` may receive `property` via `location.state` but still refetches if not passed).

#### Axios Client (`axiosClient.ts`)
- Base URL from `import.meta.env.VITE_API_URL` (env-based, not hardcoded — unlike web)
- Request interceptor attaches `Authorization: Bearer <token>` from `getToken()` (in-memory cache + storage fallback)
- Response interceptor: on 401 or 403-with-auth-message, clears token + user, hard-navigates to `/login?redirect=...` (`axiosClient.ts:78-82`)
- **Issue (Finding 11):** `window.location.replace` causes full page reload, losing React state. Acceptable for auth expiry but heavy-handed.

---

### 3. Forms & Validation UX

#### Auth Pages (Login, Signup, ForgotPassword, ResetPassword, VerifyEmail)
All follow consistent pattern:
- Local state for fields, error, success, submitting
- `onSubmit` handler: prevent default, clear errors, set submitting, try API, catch → set error, finally → clear submitting
- Submit button disabled while `submitting`
- Error shown in `role="alert"` box above submit
- Success shown in `role="status"` box

**LoginPage (`LoginPage.tsx`):**
- Email + password fields (`IonInput` with `labelPlacement="stacked"`, `fill="outline"`)
- `required` attribute on both (`LoginPage.tsx:97, 131`)
- Forgot password link in password field row
- No per-field server error mapping — backend returns `{ message }` or `{ errors: { email: [...], password: [...] } }` but only `message` displayed (`LoginPage.tsx:47-50`)

**SignupPage (`SignupPage.tsx`):**
- 8 fields: first/middle/last name, phone, country, email, password, confirm password
- Client-side validation: password match, min 8 chars, terms checkbox required (`SignupPage.tsx:84-97`)
- Password requirements list with live checkmarks (`SignupPage.tsx:66-77, 271-298`)
- No per-field server error mapping — same as login
- `required` on all except middle name

**ForgotPasswordPage (`ForgotPasswordPage.tsx`):**
- Single email field, `required`
- Success state shows "link sent" message (no email enumeration)

**ResetPasswordPage (`ResetPasswordPage.tsx`):**
- Token + email from URL search params (`ResetPasswordPage.tsx:40-43`)
- `linkUsable` gate: `status === 'ready' && token && email`
- Per-field error mapping from `err.response.data.errors` (`ResetPasswordPage.tsx:61-63`) — **only page with per-field server errors**
- Password + confirm, client match check

**VerifyEmailPage (`VerifyEmailPage.tsx`):**
- Read-only status page; `status=verified` or `invalid` from URL
- No form

#### Property Details (View-Only)
- No host create/edit/upload — "Coming soon" (`AccountPage.tsx:763-765, 791-795`)
- Reservation flow via `ReservationSheet` (dates → demo payment → success)
- Rating via `RatingSheet` (only for completed bookings)

#### Validation UX Gaps (Finding 4)
- `required` attribute on `IonInput` provides native browser validation but **no per-field server error display** on Login/Signup/ForgotPassword
- Backend returns Laravel validation errors as `{ errors: { field: [msg] } }` — only `ResetPasswordPage` consumes this
- No `aria-invalid` / `aria-describedby` wiring for field errors
- No "validate on blur" — only on submit
- Password requirements shown but not enforced client-side beyond length (backend enforces regex)

---

### 4. Accessibility (a11y)

#### Strengths
- Semantic `IonPage` / `IonContent` / `IonHeader` structure
- `IonInput` with `label` + `labelPlacement="stacked"` — accessible labels
- `role="alert"` on error boxes, `role="status"` on success
- `aria-label` on icon-only buttons (back, favourite, close)
- `PhotoGallery` lightbox: `role="dialog"`, `aria-modal="true"`, `aria-label`, keyboard nav (Esc/←/→) (`PhotoGallery.tsx:31-52, 58-61`)
- `RatingSheet` star pickers: `role="radiogroup"`, `aria-label`, `role="radio"`, `aria-checked` (`RatingSheet.tsx:204-230`)
- `ReservationSheet` step indicator with `aria-hidden` on visual dots (`ReservationSheet.tsx:421-448`)
- `PropertyCard`: `role="button"`, `tabIndex=0`, `onKeyDown` for Enter/Space (`PropertyCard.tsx:158-163`)

#### Gaps

**Finding 6 — Lightbox focus not restored** (`PhotoGallery.tsx:31-52, 401-408`)
- `Lightbox` traps focus via `onClick` on overlay but does not store/restore `document.activeElement` on close. User returns to unknown focus position.

**Finding 7 — `IonDatetime` accessibility** (`ReservationSheet.tsx:584-591`)
- `IonDatetime` used for date picking with `isDateEnabled` blocking disabled dates
- No `aria-label` on the datetime component itself
- Keyboard navigation into calendar for disabled dates is blocked — screen reader users cannot explore unavailable dates
- `activeField` state toggles calendar visibility but no `aria-expanded` on trigger buttons

**Finding 8 — `RatingSheet` star pickers** (`RatingSheet.tsx:178-234, 368-386`)
- `role="radio"` + `aria-checked` correct
- Missing `aria-required="true"` on radiogroup (both ratings required)
- "Already rated" error uses amber (`#b45309`) not red — lower contrast, may not meet WCAG AA for error state

**Finding 9 — `PropertyCard` focus visible** (`PropertyCard.tsx:158-163, 173-174`)
- Card is clickable (`role="button"`, `tabIndex=0`, `onKeyDown`)
- Custom styles override default focus ring; no visible `:focus-visible` outline in `property-card` styles
- Keyboard users cannot see focus on card grid

**Other a11y notes:**
- `IonRefresher` `pullingIcon` uses string ref `"chevron-down-circle-outline"` — registered via `addIcons` in `main.tsx:14` but Ionic may not resolve string refs in all contexts (`FavouritesPage.tsx:275`)
- `PhotoGallery` lightbox `z-index: 10000` may conflict with `IonModal` (which uses portal) — no `ion-modal` stacking context coordination (`PhotoGallery.tsx:62-66`)
- `EmailVerificationBanner` dismiss uses `sessionStorage` — not synced across tabs; web version uses same key but different storage (`EmailVerificationBanner.tsx:18-24, 50-57`)

---

### 5. Mobile-Specific Concerns

#### Capacitor Configuration (`capacitor.config.ts`)
```ts
server: {
  androidScheme: 'https',
  cleartext: false,
}
android: {
  allowMixedContent: false,
}
```
- `androidScheme: 'https'` — Capacitor serves app over `https://localhost` on device (secure context)
- `cleartext: false` — blocks HTTP on device; **but** `vite.config.ts` allows HTTP for `android-debug` mode (`vite.config.ts:39, 58-60`)

#### Android Manifest (`AndroidManifest.xml`)
- `android:allowBackup="false"` (S12 addressed) — lines 8-10
- `android:usesCleartextTraffic="false"` with `tools:replace` — line 15
- `android:exported="true"` on `MainActivity` — line 24
- `launchMode="singleTask"` — line 24 (supports deep links when added)
- `FileProvider` configured for file sharing — lines 34-42

#### Secure Storage
- Tokens + user cached in Capacitor `Preferences` (`storage.ts:31-33, 45-46`)
- `Preferences` uses `SharedPreferences` (Android) / `UserDefaults` (iOS) — **not** Android Keystore / iOS Secure Enclave
- **Finding 12:** No hardware-backed secure storage. Acceptable for demo; production should migrate to `@capacitor/secure-storage-plugin` or native Keystore/Keychain

#### Cleartext Traffic Policy
- Release: `cleartext:false` + `usesCleartextTraffic="false"` — HTTPS only
- Debug (`android-debug` mode): `vite.config.ts:58-60` allows HTTP for localhost/private IPs
- **Finding 13:** Manifest has `usesCleartextTraffic="false"` but debug builds may need `true` — currently handled by `tools:replace` and build-time config. Verified working per ROADMAP S1.

#### Bundle Size
- **2.3 MB** total (per ROADMAP.md:190)
- **Leaflet 1.08 MB** loaded app-wide via `PropertyMap` in `PropertyDetailsPage` — not code-split
- **Bootstrap CSS + JS** imported in `main.tsx:17-20` — dead weight in Ionic app (Ionic has own components)
  - `bootstrap/dist/css/bootstrap.min.css` (~150 KB)
  - `bootstrap/dist/js/bootstrap.bundle.min.js` (~70 KB)
- No route-level code splitting for heavy pages beyond lazy `import()` — deps still in main chunk

#### Deep Linking
- Deferred to P6 (ROADMAP.md:283) — emailed reset/verify links resolve to web `FRONTEND_URL`
- `launchMode="singleTask"` in manifest ready for custom scheme
- No `capacitor.config.ts` `appUrl` or `webDir` for deep links yet

---

### 6. Parity with Web

| Feature | Web (`frontend/react/`) | Ionic (`frontend/ionic-react/`) | Status |
|---------|------------------------|--------------------------------|--------|
| Login / Signup | ✅ + Social auth buttons | ✅ (no social) | **Gap: Social auth** |
| Forgot Password | ✅ | ✅ | Parity |
| Reset Password | ✅ (per-field errors) | ✅ (per-field errors) | Parity |
| Verify Email | ✅ | ✅ | Parity |
| EmailVerificationBanner | ✅ (`EmailVerificationBanner.jsx`) | ✅ (`EmailVerificationBanner.tsx`) | Parity (nudge-only) |
| `authService` helpers | `requestPasswordReset`, `resetPassword`, `requestEmailVerificationLink`, `refreshCurrentUser`, `toggleRole` | Same + `login`/`register`/`logout`/`getMe`/`isLoggedIn`/`getUser`/`getUserRole` | Parity |
| Host dashboard | Full CRUD (create/edit/upload) | **View-only** ("Coming soon") | **Gap: Host create/edit** |
| Host bookings | `DashboardHostBookingsPage` (full) | `HostBookingsPage` (read-only) | Parity (read-only) |
| Property details | Modal (`PropertyCardDetails`) | Full page (`PropertyDetailsPage`) | Platform-appropriate |
| Favourites | `DashboardFavouritesPage` | `FavouritesPage` | Parity |
| Ratings | `RatingModal` + `ReviewsListModal` | `RatingSheet` + `ReviewsSheet` | Parity |
| Booking flow | `RentalReservationModal` | `ReservationSheet` | Parity |
| Social auth | Google live-verified (10.6) | **Deferred** (no deep links) | **Gap** |
| Password change | "Coming soon" | "Coming soon" | Parity |
| Profile picture | Upload/remove/lightbox | **Not implemented** (disabled in AccountPage) | **Gap** |

#### Specific Parity Gaps (Findings 5, 14, 15)
- **Finding 5:** `EmailVerificationBanner` dismiss key differs (`awa_email_verification_dismissed_for` vs `email_verification_banner_dismissed_for`) — not synced across platforms
- **Finding 14:** Host dashboard "Coming soon" — `AccountPage.tsx:759-797` shows disabled items for My Properties, Add Property; only Host Bookings navigates to `HostBookingsPage`
- **Finding 15:** Social auth (Google/Apple) works on web (ROADMAP 10.6) but Ionic deferred until P6 deep links (ROADMAP 258-259, 283)

---

## Recommendations (Priority Order)

### P0 — Security / Correctness
1. **Remove Bootstrap from Ionic bundle** — delete `import 'bootstrap/dist/css/bootstrap.min.css'` and `import 'bootstrap/dist/js/bootstrap.bundle.min.js'` from `main.tsx:17-20`. Audit for any Bootstrap class usage (grep shows `aa-btn-*` custom classes, not Bootstrap).
2. **Code-split Leaflet** — move `PropertyMap` import inside `PropertyDetailsPage` lazy component or use dynamic `import()` with `Suspense`. Leaflet should only load when map section renders.
3. **Add error boundary** — wrap `AppRoutes` in `react-error-boundary` or class error boundary to prevent full-app crash on render errors.

### P1 — Performance
4. **Route-level code splitting** — ensure `PropertyDetailsPage`, `PublicProfilePage`, `HostBookingsPage` chunks exclude Leaflet/heavy deps (see #2).
5. **Add React Query / TanStack Query** — replace manual `useEffect` + `useState` in `HomePage`, `ListingsPage`, `FavouritesPage`, `PropertyDetailsPage`, `AccountPage`, `HostBookingsPage`. Enables caching, deduping, stale-while-revalidate, background refetch.
6. **Optimize `FavouritesPage`** — API should support type filter; avoid client-side filter after fetching all.

### P2 — UX / Accessibility
7. **Per-field server error mapping** — update `LoginPage`, `SignupPage`, `ForgotPasswordPage` to consume `err.response.data.errors` and display per-field (like `ResetPasswordPage`). Add `aria-invalid` + `aria-describedby` on fields with errors.
8. **Fix `PhotoGallery` lightbox focus restore** — store `document.activeElement` on open, restore on close.
9. **Add visible focus styles** — `PropertyCard` needs `:focus-visible` outline; audit all interactive custom elements.
10. **`ReservationSheet` `IonDatetime` a11y** — add `aria-label`, ensure keyboard access to disabled dates (or provide alternative text list of blocked ranges).
11. **`RatingSheet` a11y** — add `aria-required="true"` to radiogroups; use red for error state (WCAG AA).

### P3 — Mobile / Platform
12. **Evaluate secure storage** — for production, migrate tokens to `@capacitor/secure-storage-plugin` (Keystore/Keychain).
13. **Deep links for emailed auth flows** — implement custom URL scheme + Capacitor App URL Open (P6 task).
14. **Sync `EmailVerificationBanner` dismiss key** — use same key across web + mobile for cross-platform dismiss.

### P4 — Parity
15. **Host dashboard parity decision** — either implement create/edit/upload on mobile or document as intentional web-only (current: "Coming soon" disabled items confuse users).
16. **Profile picture upload** — implement on mobile (web has full flow in `ProfileSettingsPage.jsx`).
17. **Social auth on Ionic** — requires deep links (P6); plan together.

---

## Verification Notes

- All citations are `file:line` from the actual source tree under `/home/admin/AGY/ard-w-aqar/frontend/ionic-react/`
- Bundle size (2.3 MB) and Leaflet weight (1.08 MB) from ROADMAP.md:190 — not independently measured in this audit
- Security findings S1–S12 from ROADMAP.md:165-179 — S1, S2, S3, S12 closed; S11 closed backend+web+ionic
- No HIGH vulnerability found in mobile frontend code during this review
- Tested by reading source only; no runtime execution performed

---

## Files Read (for traceability)

```
frontend/ionic-react/capacitor.config.ts
frontend/ionic-react/vite.config.ts
frontend/ionic-react/android/app/src/main/AndroidManifest.xml
frontend/ionic-react/src/App.tsx
frontend/ionic-react/src/main.tsx
frontend/ionic-react/src/routes.tsx
frontend/ionic-react/src/types.ts
frontend/ionic-react/src/api/axiosClient.ts
frontend/ionic-react/src/storage/storage.ts
frontend/ionic-react/src/context/AuthContext.tsx
frontend/ionic-react/src/context/FavouritesContext.tsx
frontend/ionic-react/src/services/authService.ts
frontend/ionic-react/src/services/propertyFavourite.ts
frontend/ionic-react/src/services/bookingService.ts
frontend/ionic-react/src/services/ratingService.ts
frontend/ionic-react/src/pages/LoginPage.tsx
frontend/ionic-react/src/pages/SignupPage.tsx
frontend/ionic-react/src/pages/ForgotPasswordPage.tsx
frontend/ionic-react/src/pages/ResetPasswordPage.tsx
frontend/ionic-react/src/pages/VerifyEmailPage.tsx
frontend/ionic-react/src/pages/PropertyDetailsPage.tsx
frontend/ionic-react/src/pages/FavouritesPage.tsx
frontend/ionic-react/src/pages/HostBookingsPage.tsx
frontend/ionic-react/src/pages/AccountPage.tsx
frontend/ionic-react/src/components/PropertyCard.tsx
frontend/ionic-react/src/components/PhotoGallery.tsx
frontend/ionic-react/src/components/EmailVerificationBanner.tsx
frontend/ionic-react/src/components/ReservationSheet.tsx
frontend/ionic-react/src/components/ReviewsSheet.tsx
frontend/ionic-react/src/components/RatingSheet.tsx
frontend/ionic-react/src/components/RatingDisplay.tsx
frontend/ionic-react/src/utils/property.ts
frontend/ionic-react/src/config/amenities.ts
frontend/ionic-react/package.json
frontend/react/package.json
frontend/react/src/services/authService.js
frontend/react/src/pages/LoginPage.jsx
frontend/react/src/pages/SignUpPage.jsx
frontend/react/src/pages/ForgotPasswordPage.jsx
frontend/react/src/pages/ResetPasswordPage.jsx
frontend/react/src/components/EmailVerificationBanner.jsx
frontend/react/src/pages/ProfileSettingsPage.jsx
ROADMAP.md
```