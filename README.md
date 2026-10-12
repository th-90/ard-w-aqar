# Ard W Aqar

**One platform to buy, sell, and rent property in Lebanon.**

There is no single place to do everything real-estate. Ard W Aqar puts sale
listings, personal rentals, and business rentals in one product, with the
account, booking, rating, and messaging pieces that make a marketplace usable
rather than a classifieds board.

This repository contains three applications that share one Laravel API:

- a **web app** (React + Vite),
- a **mobile app** (Ionic React + Capacitor), and
- the **API** (Laravel + Laravel Passport).

> This README is the entry point. The plan is not here — it lives in
> [`project-docs/ROADMAP.md`](project-docs/ROADMAP.md), which is the source of
> truth for what exists and when work is expected.

---

## Architecture

Both clients are pure consumers of the API. They share no code and no database;
all business logic, authorisation, and data live in the backend.

```
  frontend/react/          frontend/ionic-react/
   (Vite dev :5173)          (Vite dev :8100)
          \                        /
           \                      /
            v                    v
        backend/  — Laravel API on :8000, routes under /api
                    (MySQL, Passport bearer tokens)
```

Clients authenticate with a Passport bearer token and call `/api/*`. During
development both Vite servers proxy `/api` and `/storage` to
`http://127.0.0.1:8000`, so the browser/WebView talks to the API through the
same origin.

---

## Tech stack

Versions below are the installed/locked versions as of **2026-10-12**.

| Layer | Technology | Version |
|-------|------------|---------|
| Backend | Laravel | `13.26.1` (constraint `^13.17`) |
| Backend | PHP | `^8.3` |
| Backend | Laravel Passport (API auth) | `13.7.6` |
| Backend | Database | MySQL |
| Web | React | `^19.2.8` |
| Web | Vite | `^8.2.0` |
| Web | react-router-dom | `^7.18.2` |
| Web | Bootstrap | `^5.3.8` |
| Web | axios | `^1.19.0` |
| Web | oxlint (lint) | `^1.75.0` |
| Mobile | Ionic React | `^9.0.4` |
| Mobile | Capacitor | `^8.5.2` |
| Mobile | React | `^19.2.8` |
| Mobile | Vite | `^8.2.0` |

Sources: `backend/composer.lock`, `backend/composer.json`,
`frontend/react/package.json`, `frontend/ionic-react/package.json`.

---

## Prerequisites

- **PHP 8.3+** with the usual extensions Laravel needs (including GD for image
  processing — `intervention/image` is used for uploads).
- **Composer** 2.x.
- **Node.js** and npm (for both frontends).
- A database. The project is developed against **MySQL**; SQLite is also
  supported and is what the test suite uses. See
  [Environment variables](#environment-variables).

---

## Setup & run

### Backend (Laravel API)

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate

# Point the database at your own server (see Environment variables), then:
php artisan migrate

# Generate Passport's encryption keys. Required on a fresh checkout —
# backend/.gitignore excludes /storage/*.key, so a clean clone has none.
php artisan passport:keys

# Creates the Passport personal-access client (required for API login),
# roles, and demo data. Idempotent — safe to re-run.
php artisan db:seed

php artisan serve
```

Runs on **http://127.0.0.1:8000**. The API is served under `/api`
(`backend/bootstrap/app.php` registers `routes/api.php`).

Success signal: `GET http://127.0.0.1:8000/up` returns the health check, and
`GET http://127.0.0.1:8000/api/sales` returns a JSON payload.

> `php artisan db:seed` runs `DatabaseSeeder`, which seeds the Passport client,
> roles/permissions and admin users, plus demo listings. For login only, seed
> the client on its own:
> `php artisan db:seed --class=PassportClientSeeder`.

### Web app (React + Vite)

The backend must be running — the Vite dev server proxies `/api` to it.

```bash
cd frontend/react
npm install
npm run dev
```

Runs on **http://localhost:5173** (configured in `frontend/react/vite.config.js`).

Available scripts (`frontend/react/package.json`):

| Script | Command | Purpose |
|--------|---------|---------|
| `npm run dev` | `vite` | Dev server on :5173 |
| `npm run build` | `vite build` | Production build |
| `npm run preview` | `vite preview` | Serve the built output |
| `npm run lint` | `oxlint` | Lint |
| `npm run verify` | `node scripts/verify-page-wiring.mjs` | Asserts the listing/booking page wrappers point at the right services |

### Mobile app (Ionic React + Capacitor)

```bash
cd frontend/ionic-react
npm install
npm run dev
```

Runs on **http://localhost:8100** (configured in
`frontend/ionic-react/vite.config.ts`). As with the web app, the API proxy
expects the backend on `http://127.0.0.1:8000`.

For device/Android builds the proxy does not exist, so `VITE_API_URL` must be an
absolute URL. An `android/` Capacitor project is already scaffolded.

Scripts (`frontend/ionic-react/package.json`) include `dev`, `build`
(`tsc && vite build`), `build:android:debug`, `build:android:production`,
`preview`, `lint`, `cap:sync`, `cap:add:android`, `cap:add:ios`.

> Android **production** builds require an absolute HTTPS `VITE_API_URL`; the
> config throws otherwise (`frontend/ionic-react/vite.config.ts:63-65`).

---

## Environment variables

Aligned with `backend/.env.example`. Copy it to `.env` and set your values.

| Variable | Example / default | Notes |
|----------|-------------------|-------|
| `APP_NAME` | `Laravel` | Application name |
| `APP_ENV` | `local` | `local`, `production`, … |
| `APP_KEY` | *(empty)* | Generate with `php artisan key:generate` |
| `APP_DEBUG` | `false` | Must stay `false` for any public build |
| `APP_URL` | `http://localhost:8000` | Base URL of the API |
| `FRONTEND_URL` | `http://localhost:5173` | Base URL the web client that emailed reset/verify links redirect to |
| `TRUSTED_PROXIES` | *(empty)* | Comma-separated; a wildcard `*` is rejected at boot |
| `APP_LOCALE` / `APP_FALLBACK_LOCALE` | `en` | |
| `BCRYPT_ROUNDS` | `12` | |
| `LOG_CHANNEL` / `LOG_LEVEL` | `stack` / `debug` | |
| `DB_CONNECTION` | `sqlite` | The example ships SQLite; set `mysql` for the MySQL dev database |
| `DB_HOST` / `DB_PORT` | `127.0.0.1` / `3306` | Commented in the example; required for MySQL |
| `DB_DATABASE` / `DB_USERNAME` / `DB_PASSWORD` | | Commented in the example; required for MySQL |
| `SESSION_DRIVER` | `database` | |
| `QUEUE_CONNECTION` | `database` | |
| `CACHE_STORE` | `database` | |
| `MAIL_MAILER` | `log` | Mail is written to the log in development |
| `MAIL_FROM_ADDRESS` / `MAIL_FROM_NAME` | `hello@example.com` / `${APP_NAME}` | |

**Social sign-in (Google / Apple).** Off by default: `SOCIAL_AUTH_ENABLED=false`
and each provider has its own `SOCIAL_AUTH_<PROVIDER>_ENABLED` flag plus
credentials. A provider is only offered when the master switch, its own switch,
and a complete credential set are all present. Do **not** commit real values and
do **not** invent placeholder secrets. Before enabling anything, run:

```bash
php artisan social:check
```

It reports whether a provider would actually work, prints the exact callback URL
to register, and never prints a secret. Variables: `SOCIAL_AUTH_GOOGLE_CLIENT_ID`,
`SOCIAL_AUTH_GOOGLE_CLIENT_SECRET`, `SOCIAL_AUTH_GOOGLE_REDIRECT`,
`SOCIAL_AUTH_APPLE_CLIENT_ID`, `SOCIAL_AUTH_APPLE_REDIRECT`,
`SOCIAL_AUTH_APPLE_TEAM_ID`, `SOCIAL_AUTH_APPLE_KEY_ID`,
`SOCIAL_AUTH_APPLE_PRIVATE_KEY`.

**Passport.** No Passport variables are needed by default — keys are generated
into `storage/oauth-private.key` / `storage/oauth-public.key` by
`php artisan passport:keys`. Optional overrides exist for storing keys in the
environment instead (`PASSPORT_PRIVATE_KEY`, `PASSPORT_PUBLIC_KEY`,
`PASSPORT_CONNECTION`; see `backend/config/passport.php`).

**Chat toggles.** Not present in `.env.example`; read through
`backend/config/chat.php` with safe defaults:

| Variable | Default | Notes |
|----------|---------|-------|
| `CHAT_OPEN_CONTACT_ENABLED` | `false` | **Leave off.** Open-contact threads let any signed-in non-owner message a listing owner. It stays disabled until the verified-email gate exists. |
| `CHAT_START_DISTINCT_HOST_CAP` | `20` | Max distinct hosts one account may start a thread with per window |
| `CHAT_START_DISTINCT_HOST_WINDOW_MINUTES` | `60` | Window for the cap above |

**Frontends.** Both clients read `VITE_API_URL` (default `/api`, which the dev
proxy handles). Each app has its own `.env` / `.env.example`.

---

## Testing

Backend tests run from `backend/`:

```bash
cd backend
php artisan test
```

Last verified **2026-10-12**:

```
Tests:    281 passed
Assertions: 986
```

The suite runs against an in-memory SQLite database and the array mail/cache
drivers (`backend/phpunit.xml`), so no database setup is required to run it. The
test suite is `tests/Feature`.

---

## Key features

Derived from `project-docs/ROADMAP.md`:

- **Three listing types** — sale, personal rental (`rent_personal`), and
  business rental (`rent_business`), each with full owner-scoped CRUD, search,
  filtering, and pagination.
- **Listings** — up to 15 photos with a primary, amenities, YouTube tour embeds,
  and Leaflet maps.
- **Bookings** — short-term personal rentals, availability checks with race
  protection, mock payment, and a 10% commission deducted host-side (not
  charged to the renter).
- **Ratings** — renter rates host and listing after a completed booking, once
  per booking, with aggregation.
- **Favourites** — polymorphic, across listing types.
- **Profiles** — public profile, profile picture, and per-field contact
  visibility (email/phone, default private).
- **In-app chat** — renter ↔ host messaging; v1 is booking-gated for short-term
  personal rentals, with report/block and an admin moderation queue.
- **Accounts & auth** — registration, login, email verification, password reset,
  Passport bearer tokens (24h TTL), social sign-in (Google web live; Apple
  pending real credentials), four roles (`user`, `support`, `admin`,
  `super_admin`), host verification, and audit-logged impersonation.
- **Moderation** — reports, blocks, and account suspension.

---

## Project structure

```
ard-w-aqar/
├── backend/               Laravel API (routes under /api, Passport auth)
├── frontend/
│   ├── react/             React + Vite web app
│   └── ionic-react/       Ionic React + Capacitor mobile app
├── project-docs/          Planning and working notes (see below)
├── audits/                Dated specialist review reports
└── README.md
```

---

## Where the docs live

- **[`project-docs/ROADMAP.md`](project-docs/ROADMAP.md)** — master roadmap and
  the source of truth for what work exists and when.
- **[`project-docs/SESSION_NOTES.md`](project-docs/SESSION_NOTES.md)** —
  operational rules and traps.
- **[`project-docs/SKILLS.md`](project-docs/SKILLS.md)** — lessons-learned log;
  read it before writing tests or running commands that rewrite files.
- **[`project-docs/AGENTS.md`](project-docs/AGENTS.md)** — project conventions.
- **[`audits/`](audits/)** — dated review reports; every claim cites a file and
  line. See [`audits/README.md`](audits/README.md) for the convention.

---

## Security posture

**Security is priority #1** — above functionality, UX, performance, and
timeline. Every change is evaluated for auth/authz, input validation, output
encoding, PII exposure, rate limiting, injection, IDOR, mass assignment, file
uploads, and error-message leakage before it is written, and a vulnerability in
existing code is flagged for review rather than worked around. Never trade
security for speed. The full policy is the **TOP RULE** at the top of
[`project-docs/ROADMAP.md`](project-docs/ROADMAP.md).
