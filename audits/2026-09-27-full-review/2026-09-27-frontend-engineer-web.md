# Frontend Web Audit — React App (frontend/react/)

**Date:** 2026-09-27  
**Agent:** frontend-engineer  
**Scope:** Component architecture, state management, forms/validation UX, accessibility, responsive design, security-relevant frontend

---

## Summary

| # | Finding | Severity | Location |
|---|---------|----------|----------|
| 1 | Hero video 19.6 MB autoplays on every page load — no compression, no poster, no `preload="none"` | **Critical** | `HomePage.jsx:149-157`, `public/assets/media/jordan-video.mp4` |
| 2 | About page image 4.35 MB served unoptimized — no WebP/AVIF, no responsive `srcset` | **High** | `AboutUsPage.jsx:40-47`, `public/assets/media/about-mission.png` |
| 3 | Property images 1–6 MB each in `src/assets/media/` — bundled into JS, not served as static assets | **High** | `src/assets/media/property-*.jpg` |
| 4 | Modals (RentalReservationModal, RatingModal, PropertyCardDetails, delete confirm) lack focus trapping and do not restore focus on close | **High** | `RentalReservationModal.jsx:176-190`, `RatingModal.jsx:106-121`, `PropertyCardDetails.jsx:336-350`, `ResourceWorkspace.jsx:397-454` |
| 5 | `StepBasicInfo` and `EditPropertyForm` accept bathroom values as free text — no half-step (0.5) enforcement per Rule 18 | **Medium** | `StepBasicInfo.jsx:197-203`, `EditPropertyForm.jsx:577-584`, `EditPropertyForm.jsx:626-633` |
| 6 | YouTube URL validation only client-side via `type="url"` — no pattern enforcement for `youtube.com/watch?v=` or `youtu.be/` | **Medium** | `StepBasicInfo.jsx:304-310`, `EditPropertyForm.jsx:651-657` |
| 7 | `RatingInput` star buttons use `role="radio"` but lack `aria-required` and group `aria-labelledby` | **Medium** | `RatingInput.jsx:101-146` |
| 8 | `SocialAuthButtons` icons have `aria-hidden="true"` but button accessible name relies on visible text only — OK, but `ProviderIcon` should be verified | **Low** | `SocialAuthButtons.jsx:69-70`, `ProviderIcon.jsx` (not read) |
| 9 | `PropertyCard` favourite button lacks `aria-pressed` and `aria-label` for screen readers | **Medium** | `PropertyCard.jsx:206-228` |
| 10 | `LocationStep` and `EditPropertyForm` map click handlers lack keyboard alternative for pin placement | **Medium** | `LocationStep.jsx:11-16`, `EditPropertyForm.jsx:28-50` |
| 11 | `axiosClient` 401 interceptor redirects via `window.location.replace` — full page reload loses React state, but acceptable for auth expiry | **Low** | `axiosClient.js:64-68` |
| 12 | `DashboardLayout` password modal and `ResourceWorkspace` edit/delete modals use inline styles — not themeable, hard to maintain | **Low** | `DashboardLayout.jsx:347-425`, `ResourceWorkspace.jsx:363-454` |
| 13 | `PropertyWizard` step progress indicator uses color-only (green/blue/gray) for completed/active/pending — fails WCAG 1.4.1 | **Medium** | `PropertyWizard.jsx:117-159` |
| 14 | `StepAmenities` toggle rows use `onClick` on entire `div` + checkbox — duplicate activation, no `role="switch"` on wrapper | **Low** | `StepAmenities.jsx:84-124` |
| 15 | `SearchInput` component not reviewed — need to verify accessible label and debounce behavior | **Low** | `SearchInput.jsx` (not read) |

---

## Detail

### 1. Component Architecture

#### Page Components
- **Structure:** 22 page components under `src/pages/` — clean separation, each imports its own CSS module.
- **Routing:** `App.jsx` declares all routes with `MainLayout` (public) and `DashboardLayout` (protected) wrappers. `ProtectedRoute` and `RequireHost` guards compose cleanly.
- **Props drilling:** `App.jsx:55-58` holds `isAuthenticated`, `favouriteIds`, `handleToggleFavourite` and passes them through `MainLayout` → pages → `PropertyCard`. Acceptable for this scale; consider Context if more consumers appear.

#### Reusable Components
- **PropertyCard** (`PropertyCard.jsx:33-306`): Memoized with `React.memo`. Handles favourite toggle in two modes (API + controlled). Renders amenities, specs, rating. Opens `PropertyCardDetails` modal on click.
- **PropertyCardDetails** (`PropertyCardDetails.jsx:38-955`): Large modal (956 lines) — does gallery, map, video, amenities, host info, booking details, reviews, reservation. **Should be split** into sub-components (Gallery, MapSection, HostInfo, BookingSection, AmenitiesSection).
- **Navbar** (`Navbar.jsx:5-348`): Mobile hamburger, dropdown for Properties, user dropdown on desktop. Uses `useRef` + document click listener for outside-close — works but `focus` not trapped in dropdown.
- **Footer** (`Footer.jsx:3-202`): Static links, semantic `<footer>`, good.
- **Modals:** `RentalReservationModal`, `RatingModal`, `ReviewsListModal`, `PhotosLightbox`, `ProfilePictureLightbox` — all use fixed-position overlay with `onClick` backdrop close. **None trap focus** (see a11y section).

#### Wizard Steps
- **PropertyWizard** (`PropertyWizard.jsx:7-221`): Orchestrates 3–4 steps based on listing type. Accumulates data in local state, passes to `onAddProperty`. Good separation.
- **StepBasicInfo** (`StepBasicInfo.jsx:3-354`): 350 lines — handles category, rental type/duration, name, location, price, type-specific fields (bedrooms, bathrooms, floors, apartments, roommates), video URL. **No validation** beyond HTML5 `required`.
- **LocationStep** (`LocationStep.jsx:35-230`): Address or coordinate mode, Leaflet map with click/drag pin. Good UX.
- **StepAmenities** (`StepAmenities.jsx:28-144`): Checklist with toggle switches. Descriptions state exists but not rendered.
- **StepPhotos** (`StepPhotos.jsx:10-214`): File upload with preview, primary selection, client-side validation via `imageValidation.js`. Good.

#### Layout Components
- **MainLayout** (`MainLayout.jsx:5-17`): Minimal — Navbar + main + Footer.
- **DashboardLayout** (`DashboardLayout.jsx:7-429`): Sidebar nav with role-based items, mobile drawer, impersonation "Return to Admin" flow, `EmailVerificationBanner`. Inline styles throughout — consider CSS modules.

---

### 2. State Management

#### Auth State
- **Token storage:** `axiosClient.js:3-15` — `auth_token` and `auth_user` in `localStorage`. `getToken()`, `saveToken()`, `clearToken()` helpers.
- **Auth service** (`authService.js:8-136`): `login`, `register`, `getMe`, `logout`, `toggleRole`, `requestPasswordReset`, `resetPassword`, `requestEmailVerificationLink`, `refreshCurrentUser`. All use `axiosClient`.
- **App-level state** (`App.jsx:55-58`): `isAuthenticated` (derived from `getToken()`), `favouriteIds` (three arrays), `loading`. `handleLogin`/`handleLogout` mutate these.
- **No global store** (Redux/Zustand) — acceptable for current size. `localStorage` is the source of truth for auth; React state mirrors it.

#### Axios Client & 401 Interceptor
- **Request interceptor** (`axiosClient.js:25-36`): Attaches `Authorization: Bearer <token>` from `localStorage`.
- **Response interceptor** (`axiosClient.js:38-71`): On 401/403 with unauthenticated message, clears token/user and redirects to `/login?redirect=...` **unless** current path is in `publicAuthPaths` allow-list (`/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/auth/social/callback`). **Correct** — prevents redirect loops on public auth pages.
- **StrictMode guard** (`SocialAuthCallbackPage.jsx:32-38`): `useRef` `started` prevents double-exchange in React 18 StrictMode. **Good.**

#### Service Layer
- **Services:** `authService`, `saleService`, `rentService`, `bookingService`, `ratingService`, `propertyFavourite`, `propertyPhotoService`, `socialAuthService`, `allmypropertiesService`, `imageValidation`.
- **Pattern:** Each exports async functions returning `response.data`. Errors thrown for non-2xx; callers catch and read `err.response?.data?.message` or `err.response?.data?.errors`.
- **No caching/deduplication** — each call hits the network. Acceptable for now; consider React Query/SWR if stale data becomes an issue.

---

### 3. Forms & Validation UX

#### PropertyWizard Multi-Step Form
- **Validation:** Only HTML5 `required` on inputs. No per-field error messages from server (`err.response.data.errors`) — wizard steps don't render field-level errors. If backend rejects on step 3, user sees generic alert at top (`PropertyWizard.jsx:176`).
- **Data persistence:** `initialData` prop pre-fills when user goes back. Good.
- **YouTube URL:** `type="url"` only (`StepBasicInfo.jsx:304-310`, `EditPropertyForm.jsx:651-657`). Accepts any valid URL — no pattern enforcement for YouTube. Backend should validate, but client should guide.
- **Bathroom half-step (Rule 18):** `bathrooms` is `<input type="number">` with no `step="0.5"` or validation. User can enter `1.5` but UI doesn't enforce or suggest it. **Missing.**

#### Login / Signup / ResetPassword / ForgotPassword
- **LoginPage** (`LoginPage.jsx:64-101`): Email/password, shows `err.response.data.message` in alert. No field-level errors.
- **SignUpPage** (`SignUpPage.jsx:29-67`): Client-side password match + length check. Server errors shown as generic alert (`SignUpPage.jsx:208-210`).
- **ResetPasswordPage** (`ResetPasswordPage.jsx:24-53`): **Best example** — reads `err.response.data.errors` into `fieldErrors` state, renders per-field under each input (`ResetPasswordPage.jsx:102-104`, `120-124`). Password match validated client-side.
- **ForgotPasswordPage** (`ForgotPasswordPage.jsx:13-29`): Only email, generic error.

#### EditPropertyForm
- **Similar to wizard** but all sections in one form. Photo management with delete/set primary/new uploads. Amenities toggle. Map for location. No per-field server error rendering.

#### General Validation UX Issues
- **No blur validation** — errors only on submit.
- **No `aria-invalid` / `aria-describedby`** linking errors to inputs.
- **Submit disabled only while `loading`** — not while client-side invalid (except `RatingInput` which disables via `canSubmit`).
- **`required` alone** — not sufficient for accessible error announcement.

---

### 4. Accessibility (a11y)

#### Semantic HTML & ARIA
- **Modals:** All use `<div role="dialog" aria-modal="true" aria-label="...">` — **RatingModal** does this (`RatingModal.jsx:106-121`). **RentalReservationModal** (`RentalReservationModal.jsx:176-190`), **PropertyCardDetails** (`PropertyCardDetails.jsx:336-350`), **ResourceWorkspace** delete/edit modals (`ResourceWorkspace.jsx:363-454`) — **missing** `role="dialog"`, `aria-modal`, `aria-label`.
- **Focus trapping:** **None** of the modals trap focus. Tab cycles to background content. On close, focus not restored to trigger element.
- **Escape key:** `RatingModal` handles Escape (`RatingModal.jsx:43-51`) but only when not submitting. `RentalReservationModal` has close button but no Escape handler. `PropertyCardDetails` has close button only.
- **Focus restoration:** Not implemented in any modal.

#### Forms
- **Labels:** All inputs have `<label htmlFor="...">` — **good**.
- **Error announcement:** `ResetPasswordPage` renders field errors but no `aria-invalid` or `aria-describedby`. `RatingInput` shows errors in `alert` div but not linked to fields.
- **Star ratings** (`RatingInput.jsx:101-146`): Uses `role="radiogroup"` + `role="radio"` buttons with `aria-checked`, `aria-label`. **Missing:** `aria-required="true"` on radiogroup, `aria-labelledby` pointing to label.

#### Buttons & Interactive Elements
- **PropertyCard favourite** (`PropertyCard.jsx:206-228`): `<button>` with icon only. No `aria-label` (icon is decorative), no `aria-pressed` to announce state. Screen reader hears "button" with no name.
- **SocialAuthButtons** (`SocialAuthButtons.jsx:62-75`): `<button type="button">` with `ProviderIcon` + text. Icon has `aria-hidden="true"` (assumed — `ProviderIcon` not read). Button name = "Continue with Google" — **good**.
- **Navbar toggler** (`Navbar.jsx:46-55`): `aria-controls`, `aria-expanded`, `aria-label` — **good**.
- **DashboardLayout sidebar toggle** (`DashboardLayout.jsx:101-112`): `aria-label`, `aria-expanded` — **good**.

#### Map & Location
- **LocationStep** (`LocationStep.jsx:11-16`) and **EditPropertyForm** (`EditPropertyForm.jsx:28-50`): Map click/drag to set pin. **No keyboard alternative** — keyboard users cannot place pin. Need input fields as fallback (coordinate inputs exist in LocationStep, good; EditPropertyForm has lat/lng inputs too).

#### Color & Contrast
- **PropertyWizard progress** (`PropertyWizard.jsx:117-159`): Completed=green, active=blue, pending=gray — **color only**, no text/icon indicator. Fails WCAG 1.4.1.
- **Amenities** (`PropertyCard.jsx:173-196`, `PropertyCardDetails.jsx:270-332`): Available=blue icon + black text, unavailable=gray icon + strikethrough gray text. **Color + text decoration** — passes.

#### Images
- **Alt text:** `PropertyCard` uses `alt={prop.name || "Property"}` — **good**. `PropertyCardDetails` same. `AboutUsPage` logo has `alt="Ard w Aqar Logo"` — **good**.

---

### 5. Responsive Design

#### Bootstrap Usage
- **Declared in `package.json:14`** — `bootstrap: "^5.3.8"`. Imported in `main.jsx:5-6` (CSS + JS bundle). Custom CSS overrides in `index.css` and page-specific CSS files.
- **Approach:** Mobile-first with Bootstrap breakpoints (`col-`, `col-md-`, `col-lg-`, `col-xl-`). Custom `@media` in `index.css:956-1084` and page CSS.

#### Breakpoints & Layout
- **Hero section** (`HomePage.jsx:148-191`, `HomePage.css:1-12`): Full-screen video background. `min-height: 100vh`. Buttons stack on `<768px` (`HomePage.css:190-194`).
- **Dashboard** (`DashboardLayout.jsx:99-132`, `index.css:976-1040`): Sidebar fixed on desktop, off-canvas drawer on `<992px` with backdrop. Content padding reduces on mobile.
- **Property grid** (`HomePage.jsx:370-377`, `index.css:589-593`): `grid-template-columns: repeat(auto-fill, minmax(300px, 1fr))` — responsive without media queries. Stacks to 1 column on mobile via `index.css:1034-1036`.
- **Forms:** Wizard steps use `row`/`col-md-6` — stack on mobile. Good.

#### Performance Concerns
| Asset | Size | Issue | Location |
|-------|------|-------|----------|
| `jordan-video.mp4` | **19.6 MB** | Autoplays, no `preload="none"`, no poster, no compression, no WebM fallback | `HomePage.jsx:149-157`, `public/assets/media/jordan-video.mp4` |
| `about-mission.png` | **4.35 MB** | PNG, no WebP/AVIF, no `srcset`, served from `/public` unoptimized | `AboutUsPage.jsx:40-47`, `public/assets/media/about-mission.png` |
| `property-1.jpg` | 2.4 MB | In `src/assets/media/` — bundled by Vite into JS | `src/assets/media/property-1.jpg` |
| `property-3.jpg` | 2.8 MB | Same | `src/assets/media/property-3.jpg` |
| `property-4.jpg` | **6.0 MB** | Same | `src/assets/media/property-4.jpg` |

**Recommendations:**
- Move hero video to CDN, compress to <2 MB, add `preload="none" poster="..."`, provide WebM.
- Convert `about-mission.png` to WebP (<500 KB), add `srcset` with multiple widths.
- Move property images to `/public/assets/media/` or CDN, serve optimized WebP/AVIF with `srcset`.
- Add `loading="lazy"` to all non-hero images (already on `PropertyCard` images).

#### Touch Targets
- **Buttons:** Bootstrap `.btn` has `min-height: 44px` (`index.css:207-210`) — meets 44×44 CSS px.
- **Favourite button** (`PropertyCard.jsx:210-225`): 36×36 px — **below** 44×44 minimum.
- **Star buttons** (`RatingInput.jsx:123-129`): 26px icon with 2px padding — **below** 44×44.
- **Map pin** — not a touch target concern.

---

### 6. Security-Relevant Frontend

#### Token Handling
- **No tokens in URLs:** Social auth uses code exchange via XHR (`socialAuthService.js:39-57`). Callback page receives `?code=...`, immediately calls `exchangeSocialCode`, scrubs URL (`SocialAuthCallbackPage.jsx:46`). **Good.**
- **StrictMode double-exchange guard:** `useRef` `started` in `SocialAuthCallbackPage.jsx:30,33,38` — prevents double fire in dev. **Good.**
- **401 interceptor allow-list:** `axiosClient.js:43-53` excludes public auth routes from redirect-on-401. **Good.**
- **Logout flow** (`App.jsx:84-104`): Fires revocation request (non-blocking), immediately clears local state, navigates to `/login` with `replace: true` (no back-button to authenticated page). **Good.**

#### Input Validation & Output Encoding
- **Client-side validation:** `imageValidation.js` validates MIME, magic bytes, dimensions, size — **defense in depth**, server must re-validate.
- **XSS:** React escapes by default. No `dangerouslySetInnerHTML` found in reviewed files. `RatingInput` review text rendered as text (`RatingInput.jsx:194-203`). **Good.**
- **YouTube embed** (`PropertyCardDetails.jsx:834-847`): `src` from `getYoutubeEmbedUrl` which extracts video ID via regex — safe. `allow` attribute restricted. **Good.**

#### Potential Issues
- **`DashboardLayout` password modal** (`DashboardLayout.jsx:49-96`): Posts admin email + password to `http://127.0.0.1:8000/api/auth/login` **hardcoded** — should use `axiosClient` baseURL. Works in dev but fragile.
- **`ResourceWorkspace` delete confirmation** (`ResourceWorkspace.jsx:181`): Uses `alert()` on failure — not accessible, blocks main thread. Replace with inline error state.

---

## Recommendations Priority Order

1. **Compress hero video** (19.6 MB → <2 MB), add `preload="none" poster`, WebM fallback. Critical for LCP and bandwidth.
2. **Optimize `about-mission.png`** (4.35 MB → WebP <500 KB) with `srcset`.
3. **Move property images** out of `src/assets/media/` to `/public/` or CDN; serve WebP/AVIF with responsive sizes.
4. **Add focus trapping + focus restoration** to all modals (RatingModal, RentalReservationModal, PropertyCardDetails, delete/edit modals).
5. **Add `aria-label` + `aria-pressed`** to PropertyCard favourite button.
6. **Enforce bathroom half-step**: `step="0.5"` on bathroom inputs + client validation.
7. **Add YouTube URL pattern validation** client-side (regex for `youtube.com/watch?v=` / `youtu.be/`).
8. **Add `aria-required`, `aria-labelledby`** to RatingInput star radiogroups.
9. **Add keyboard alternative** for map pin placement (coordinate inputs already exist — ensure they're reachable and announced).
10. **Fix PropertyWizard progress indicator** — add text/icons for completed/active/pending, not color-only.
11. **Extract PropertyCardDetails sub-components** (Gallery, Map, Host, Booking, Amenities, Reviews) for maintainability.
12. **Replace inline styles** in DashboardLayout/ResourceWorkspace modals with CSS modules.
13. **Add `aria-invalid` + `aria-describedby`** linking field errors to inputs (follow ResetPasswordPage pattern).
14. **Increase touch targets** to 44×44 CSS px minimum (favourite button, star buttons).
15. **Fix hardcoded API URL** in DashboardLayout password modal.

---

## Files Reviewed (Citations)

- `package.json` — dependencies, scripts
- `vite.config.js` — dev proxy, env validation
- `main.jsx` — entry, Bootstrap import, HTTPS enforcement
- `App.jsx` — routing, auth state, layout composition
- `axiosClient.js` — interceptors, token storage, 401 allow-list
- `authService.js` — auth API calls
- `socialAuthService.js` — provider list, code exchange, link/unlink
- `imageValidation.js` — client-side file validation
- `MainLayout.jsx`, `DashboardLayout.jsx` — layouts
- `Navbar.jsx`, `Footer.jsx` — shared chrome
- `HomePage.jsx`, `HomePage.css` — hero, listings, filter, search
- `AboutUsPage.jsx` — mission image
- `LoginPage.jsx`, `SignUpPage.jsx`, `ResetPasswordPage.jsx`, `ForgotPasswordPage.jsx` — auth forms
- `SocialAuthCallbackPage.jsx` — code exchange, StrictMode guard
- `PropertyWizard.jsx` + `wizard/StepBasicInfo.jsx`, `StepPhotos.jsx`, `StepAmenities.jsx`, `LocationStep.jsx`
- `PropertyCard.jsx`, `PropertyCardDetails.jsx` — card + modal
- `RatingInput.jsx`, `RatingModal.jsx` — rating form + modal
- `RentalReservationModal.jsx` — booking modal
- `SocialAuthButtons.jsx` — provider buttons
- `ResourceWorkspace.jsx` — dashboard workspace with wizard, table, edit/delete modals
- `EditPropertyForm.jsx` — property edit form
- `ProtectedRoute.jsx` — auth guard
- `index.css`, `HomePage.css` — global + page styles
- `public/assets/media/` — video (19.6 MB), about-mission.png (4.35 MB)
- `src/assets/media/` — property images (1–6 MB each)