# Mobile App Plan — Ionic React

## 1. Goal

Build a separate, mobile-first **Ionic React** app for the Ard W Aqar property platform
in `frontend/ionic-react`, targeting **iOS + Android via Capacitor** and the web.
It reuses the existing Laravel backend's REST API and the web app's service layer, but
does **not** touch the existing `frontend/react` app.

## 2. Current state (reference)

- Backend: Laravel, REST API at `http://127.0.0.1:8000/api` (`APP_URL=http://localhost:8000`)
- Web frontend: React 19 + Vite + Bootstrap + `react-router-dom` v7 at `frontend/react`
  - API client: `src/api/axiosClient.js` (token in `localStorage`)
  - Services (reusable): `saleService`, `rentService`, `authService`, `bookingService`,
    `propertyFavourite`, `userService`, plus `config/amenities.js`
  - Core pages present today: Home, Sale, RentPersonal, RentBusiness, Login, Signup,
    PublicProfile (host), DashboardFavourites (favourites), and full dashboard/admin set
  - Core building blocks: `PropertyCard`, `PropertyCardDetails` (gallery, specs,
    amenities, host, map, reservation), `RatingDisplay`, `PropertyMap` (Leaflet),
    `RentalReservationModal` (availability + mock payment)
- `frontend/ionic-react` currently **exists and is empty**
- Environment: Node v24, npm 12, Ionic CLI 7 via `npx`. **No Android SDK / Xcode**
  installed → native builds require an additional installation step (below).

## 3. Scope — first mobile version ("core user pages")

| Area | Pages | Notes |
|---|---|---|
| Auth | Login, Signup | Reuses `authService` + JWT |
| Browse | Home, All Listings, For Sale, Rent Personal, Rent Business | Search + type filters + infinite scroll/pagination |
| Details | Property Details | Gallery, specs, amenities, host card, map, video |
| Reserve | Reservation flow (short-term personal rentals) | Availability check + mock payment + confirmation |
| Favourites | My Favourites | View + remove |
| Host | Public profile (read-only) | View listings + info |
| Account | Profile, Logout | Lightweight |

Dashboard (property management), host bookings, and admin are **out of scope** for v1.

## 4. Architecture

```
frontend/ionic-react/           (new app)
├── capacitor.config.ts         (platform ids: android, ios)
├── src/
│   ├── main.tsx                IonApp + IonReactRouter
│   ├── theme/                  CSS vars matching the web brand colors
│   ├── api/axiosClient.ts      token-backed axios (Capacitor-safe storage)
│   ├── storage/storage.ts      abstraction: localStorage (web) ⇄ Preferences (native)
│   ├── services/…              copied & adapted from frontend/react/src/services
│   ├── config/amenities.ts     copied from frontend/react/src/config
│   ├── components/             PropertyCard, RatingDisplay, PropertyMap, ReservationSheet, …
│   └── pages/                  tab pages + stack pages
├── tsc / vite build            standard Vite pipeline
```

### 4.1 Shared service layer
Copy `api/axiosClient.js`, all `services/*`, and `config/amenities.js` from the web app.
The only functional change: token storage goes through a small adapter:

- Web (browser `npm run dev`): `localStorage`
- Native (Capacitor runtime): `@capacitor/preferences` (needed because `localStorage`
  is unreliable/persistent-restricted inside the native WebView)

### 4.2 Auth flow
Same JWT backend. On success, `authService.login` saves `auth_token` + `auth_user`
via the storage adapter, then a global auth state refreshes. Users log in once per app
(no shared session with the web app — decided).

### 4.3 Navigation
`@ionic/react-router` (built on `react-router-dom` v7). Root uses `IonTabs`:

- **Home** tab — latest listings across types + CTA
- **Listings** tab — For Sale / For Rent Personal / For Rent Business segments
- **Favourites** tab — gated behind login
- **Account** tab — profile summary, log in / sign up, logout

Stack routes (pushed over tabs): `/login`, `/signup`, `/property/:type/:id`
(details/reserve), `/profile/:id` (host).

### 4.4 Key components ported to Ionic
- `PropertyCard` → `IonCard` grid; heart = favourite (API toggle)
- `PropertyCardDetails` → full page with `IonSlides`/photo gallery, specs grid,
  amenities chips, host card, `PropertyMap`, and the reservation sheet
- `RatingDisplay` → keeps star logic; icons via `ionicon` mapping (amenity slug → ionicon)
- `PropertyMap` → Leaflet works in the WebView; reused as-is from web app
- Reservation → sheet/page with `ion-datetime` date-range picker, booked dates disabled
  (reuse `getAvailability`/`checkAvailability` from `bookingService`), demo confirmation step
  that collects no payment details
- Favourites → list via `getFavouritedProperties` + toggle

## 5. API connectivity (critical for device testing)

The web app's client hardcodes `http://127.0.0.1:8000/api`. That never works on a phone.

- Make base URL configurable: `import.meta.env.VITE_API_URL`
- Defaults:
  - Web/browser dev: `http://localhost:8000/api`
  - Android emulator: `http://10.0.2.2:8000/api`
  - Physical device: `http://<dev-machine-LAN-IP>:8000/api`
- Backend must run on `0.0.0.0` for device access:
  `php artisan serve --host=0.0.0.0 --port=8000`
- **Android cleartext HTTP**: debug-only source overrides permit local HTTP for
  device testing. The main/release manifest blocks cleartext and release builds
  require an absolute HTTPS API URL. Do not add iOS ATS exceptions.

### Photo URLs (risk)
Backend returns absolute image URLs built from `APP_URL` (`http://localhost:8000`).
Loaded inside the app WebView on a phone, `localhost` points at the phone, not the dev
box. For device testing, set `APP_URL` to the LAN address (or serve on a LAN-reachable
host) so `primary_photo_url` etc. resolve. Note this in the dev runbook.

## 6. Platform build prerequisites (this machine)

`node`/`npm` (v24) and npm registry access are present. **Not present:** Android SDK,
Java, Gradle, Xcode (macOS only).

Consequence: we implement, test, and verify the **web build** now and run the app in the
browser in iPhone/Android responsive modes. Native shells are scaffolded and configured
(`npx cap add android|ios`), and building APK/IPA becomes a documented follow-up once an
SDK-ready machine is used.

If you want Android builds on THIS machine, we can install the Android SDK command-line
tools + JDK + Gradle later (separate step, ~1–2 GB download).

## 7. Implementation phases

### Phase 0 — Scaffold & tooling
- Scaffold Ionic React app (Vite template) inside `frontend/ionic-react` with
  `@ionic/react@9`, `@ionic/react-router@9`, `@capacitor/core` + `@capacitor/cli` +
  `@capacitor/preferences`
- `npm run dev` boots and renders a blank `IonApp` at `/`

### Phase 1 — Shared layer & auth
- Port `api/axiosClient`, `services/*`, `config/amenities`; add storage adapter +
  env-based base URL (`vite-env.d.ts`, `.env.example`)
- Tab shell (`IonTabs`) + routing skeleton
- Login + Signup pages, auth context, protected favourites/account tabs

### Phase 2 — Browsing
- Home tab (latest listings, search, filters)
- Listings tab: For Sale / Rent Personal / Rent Business with search, filter chips,
  infinite scroll (IonInfiniteScroll) using existing services
- `PropertyCard` (Ionic) + `PropertyMap`

### Phase 3 — Property details & reservation
- Property details page: gallery, specs, amenities, host card, map, video, rating/reviews
- Reservation sheet using `bookingService` (availability → mock payment → confirmation)

### Phase 4 — Favourites, profile & polish
- Favourites tab
- Host public profile page
- Account tab (profile + logout)
- Brand theming (map CSS vars to existing brand colors), empty/loading states, offline-ish error handling

### Phase 5 — Capacitor & verification  *(done — web target)*
- `@capacitor/android` installed; `npx cap add android` done (Gradle skeleton + Preferences plugin wired)
- Cleartext is disabled in the main Capacitor/Android configuration; debug-only source
  overrides support LAN testing as described in `README.md`
- `npm run build` (tsc + vite) green after full integration; backend not running on this
  box for a live data smoke test (boot `php artisan serve --host=0.0.0.0` to run one)
- Native APK build deferred: no Android SDK / JDK here. iOS needs a macOS machine
  (`npx cap add ios`).

## 8. Verification  *(live smoke test run 2026-09-22)*

Headless-Chrome E2E against `http://localhost:8100` + live backend on
`http://127.0.0.1:8000` (MySQL running):

- Home renders after `/` → `/tabs/home` redirect; Listings loads real sales card
  data from the API; property detail (`/property/sale/84`) renders gallery/map
- Login/Signup pages render; `/tabs/account` and `/tabs/favourites` redirect to
  `/login` when signed out
- Full auth flow (signup → redirected to login → login → land on `/tabs/account`)
  passes; favourites toggle turns heart on, saved listing appears in the
  Favourites tab, toggling off empties it
- Reservation sheet opens from the Reserve button on a short-term personal
  rental; availability loads and the booked-dates notice shows; date picker and
  demo confirmation render without payment fields
- Booking API chain (used by the sheet) verified directly: POST
  `/bookings/check-availability` returns `{"available":true/false}` correctly for
  free vs. booked windows; POST `/bookings` → 201 confirmed with subtotal /
  commission / host payout / mock `payment_reference`
- `npm run build` (tsc + vite) green

**Backend fix made during the smoke test:** `GET /api/auth/profile` returned 500
(`Call to undefined method AuthController::profile()`). Added the missing
`profile()` method to `backend/app/Http/Controllers/Api/AuthController.php`
(returns `{data: UserResource}` like `updateProfile`). Now 200.

**Not verified in E2E:** internal day-cell clicks inside Ionic's `ion-datetime`
shadow DOM (headless-Chrome limitation), so completing a booking through the UI
date picker is left to on-device/manual QA — the underlying API and UI flow per
step are confirmed. Native APK still needs Android SDK/JDK.

## 9. Out of scope (later iterations)

- Dashboard / add–edit–delete property (PropertyWizard), host bookings, admin panel
- Push notifications, deep linking, offline caching/PWA service worker
- Real payments (backend is mock today), profile picture upload in mobile settings

## 10. Risks & notes

- **No Android/iOS SDK on this box** → native binaries deferred; web build is the
  verification target now
- **LAN HTTP is debug-only** → use `build:android:debug`; release requires a trusted
  HTTPS API and HTTPS backend `APP_URL` (see §5)
- Ionic Router uses its own page-transition lifecycle; some web-anchors (`#how-it-works`)
  and Bootstrap markup don't translate — pages are rebuilt with Ionic semantics, not copied
- Backend has no CORS restrictions listed for the API but is currently consumed from the
  same origin only in prod; API allows `Accept: application/json` — no CORS issue expected
  for the mobile WebView app (native HTTP), but note for the web-PWA route