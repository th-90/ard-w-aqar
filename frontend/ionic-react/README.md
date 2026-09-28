# Ard W Aqar — Mobile App (Ionic React)

Mobile-first Ionic React client for the Ard W Aqar platform (iOS + Android + web).
Reuses the Laravel backend's REST API. The existing web app (`../react`) is untouched.

## Stack
- Ionic 9 + React 19 + TypeScript (Vite)
- Capacitor 8 (native iOS/Android shells)
- `@capacitor/preferences` for native user-profile storage (falls back to `localStorage` on web)
- Leaflet maps, ionicons

## Local web development
```bash
php artisan serve --host=0.0.0.0 --port=8000
npm install
npm run dev
```

The default `VITE_API_URL=/api` is same-origin and Vite proxies `/api` and
`/storage` to `http://127.0.0.1:8000` during local development.

## Build and verification
```bash
npm run build
npx tsc --noEmit
```

`npm run lint` is not currently available because ESLint is not installed.

Production mode rejects an absolute HTTP API URL. A same-origin `/api` URL remains
valid for an HTTPS-hosted web deployment.

## Android production
Provide a real HTTPS API URL at build time:
```bash
VITE_API_URL=https://<api-host>/api npm run build:android:production
npx cap sync android
```

`build:android:production` requires an absolute `https://` API URL. The Android
release manifest blocks cleartext traffic, and Capacitor mixed content is disabled.
The backend and its `APP_URL` must also use a trusted HTTPS certificate; do not add a
self-signed certificate or certificate bypass to the app.

## Android debug-only LAN workflow
The checked-in Android debug source set permits cleartext only for debug builds.
```bash
printf 'VITE_API_URL=http://<lan-ip>:8000/api\n' > .env.android-debug
npm run build:android:debug
npx cap sync android
cd android && ./gradlew assembleDebug
```

Set the backend `APP_URL` to the matching LAN HTTP URL for debug photos. Never use
this debug output for a release build. iOS local HTTP is not enabled; use HTTPS.

## iOS
Add iOS on macOS with a trusted HTTPS backend:
```bash
npm run build:android:production
npx cap add ios
npx cap open ios
```

## Notes
- Auth uses a Laravel Passport personal access token. The native client keeps the access token in memory; user profile data is stored in Capacitor Preferences and removed on logout.
- Reservation is a demo flow: no card details are collected and no payment is processed.
- v1 scope: browse, property details, demo reservation, favourites, host public profile, and account.
