# Complete End-to-End UI QA Report (Phases 1, 2 & 3)

**Project:** AI-Powered Multilingual Farmer-to-Consumer Marketplace  
**Scope:** Live manual-style Google Chrome QA across Phases 1, 2, and 3  
**Date:** 2026-12-31  
**Application URLs:** Frontend `http://localhost:5173` · Backend `http://127.0.0.1:8000` · Database PostgreSQL 17 (`farmer_marketplace_db`)  
**Browser Tooling:** Live Google Chrome via `chrome_devtools` MCP  

> **Safety & Confidentiality:** Only temporary fictional accounts (`uiqa.farmer@example.com`, `uiqa.consumer@example.com`) were used and deleted afterward (`0` users/profiles remaining). No passwords, JWT tokens, cookie values, or `.env` secrets are included in this report. No Git commits or GitHub pushes were made. Phase 4 was not started.

---

## 1. Clear Separation: Live Browser UI vs Automated / API Testing

| Testing Layer | Scope | Result |
| --- | --- | --- |
| **Live Google Chrome UI Testing** | All routes, buttons, links, forms, dropdowns (all 13 languages verified), role toggles, validation, cancel dialogs, double-submit network check, Back/Forward, hard-refresh persistence, RBAC redirects, desktop (`1280x800`), tablet (`768x1024`), mobile (`390x844`), console & network audit | **PASS** *(except native file-picker photo upload — see `BLOCKED` below)* |
| **Live Browser Photo Upload (`upload_file`)** | Clicking `Upload Photo` -> OS file selection -> Save Photo -> Replace -> Delete in Chrome UI | **BLOCKED / NOT TESTED** *(MCP workspace-root restriction rejects paths containing non-ASCII `ドキュメント`; upload control & hint text were visually inspected)* |
| **PostgreSQL Persistence Check (Post-UI)** | Verified exact saved rows in `farmer_marketplace_db` after live UI edits (`pbkdf2_` hashes, `kn`/`Kannada`, `mr`/`Marathi`, farm/delivery fields, optional blanks, `100%` completion) | **PASS** |
| **Automated Backend Tests (`manage.py test -v 2`)** | 38 unit/integration tests across Phase 1 `core`, Phase 2 `accounts.tests`, Phase 3 `accounts.test_profiles` (including Pillow PNG/JPEG/WebP upload, replace, delete, corrupted/oversized rejection, RBAC, CSRF, JWT rotation) | **PASS (`38/38` in `45.008s`)** |
| **Frontend Production Build (`npm run build`)** | Vite production bundle after QA fix | **PASS (`5.75s`)** |

---

## 2. Pages & Functions Tested (Live Google Chrome UI)

### A. Phase 1 — Public Landing & System Status

| Page / Function | Expected Result | Actual Result | Method | Status |
| --- | --- | --- | --- | --- |
| `/` Landing Page (`1280x800`) | Header, logo link, nav (`System Status`, `Log In`, `Register`), hero, 3 feature cards, diagnostics link, footer | Rendered cleanly with zero overflow or errors | Live Chrome | **PASS** |
| `/system-status` Health Diagnostics | Frontend `Active`, Backend API `Connected`, Database `Connected` (all green) | All 3 cards green; `"All systems operational"`; `"Farmer Marketplace API is running"` | Live Chrome | **PASS** |
| `Re-check Status` button | Refreshes health status and updates timestamp | Timestamp updated cleanly from `9:54:38 AM` to `9:54:46 AM`; all green | Live Chrome | **PASS** |
| Unknown route `/this-page-does-not-exist` | Redirects to `/` | Redirected cleanly to `http://localhost:5173/` | Live Chrome | **PASS** |

### B. Phase 2 — Route Guards, Login & Registration UI

| Page / Function | Expected Result | Actual Result | Method | Status |
| --- | --- | --- | --- | --- |
| Unauthenticated `/farmer/dashboard` | Redirects to `/login` | Redirected to `/login` | Live Chrome | **PASS** |
| Unauthenticated `/farmer/profile` | Redirects to `/login` | Redirected to `/login` | Live Chrome | **PASS** |
| Unauthenticated `/consumer/dashboard` | Redirects to `/login` | Redirected to `/login` | Live Chrome | **PASS** |
| Unauthenticated `/consumer/profile` | Redirects to `/login` | Redirected to `/login` | Live Chrome | **PASS** |
| `/login` navigation links (`Create an account`, `System Status`) | Navigate cleanly and return | All links worked (`/register`, `/system-status`, `/login`) | Live Chrome | **PASS** |
| `/login` empty submit | Inline errors on email & password | `"Email address is required."` & `"Password is required."` (`aria-invalid="true"`) | Live Chrome | **PASS** |
| `/login` invalid email (`not-an-email`) | Inline email error | `"Enter a valid email address."` | Live Chrome | **PASS** |
| `/login` wrong password / unregistered email | Generic error banner (`400`) | `"Invalid email or password."` | Live Chrome | **PASS** |
| `/login` password Show/Hide toggle | Reveals and masks password | Toggled `"Show password"` / `"Hide password"` (`pressed`) | Live Chrome | **PASS** |
| `/register` `Log in` link & return | Navigate cleanly | Worked cleanly | Live Chrome | **PASS** |
| `/register` Farmer / Consumer role cards | Toggle `aria-pressed` cleanly | Both role cards toggled cleanly | Live Chrome | **PASS** |
| `/register` empty submit | Inline errors on all 5 fields | All 5 inline errors displayed | Live Chrome | **PASS** |
| `/register` invalid email, mobile (`1234567890`), short password (`abc`), mismatch (`xyz`) | Inline validation errors | All 4 inline validation messages displayed accurately | Live Chrome | **PASS** |
| `/register` password similarity validator (backend) | Reject password too similar to last name | Returned `400`: `"The password is too similar to the last name."` | Live Chrome | **PASS** |
| `/register` duplicate email (`UIQA.FARMER@example.com`) | Case-insensitive duplicate rejected (`400`) | Banner + field error: `"An account with this email address already exists."` | Live Chrome | **PASS** |
| `/register` password Show/Hide toggles (both inputs) | Independent reveal/mask | Verified independently on both fields | Live Chrome | **PASS** |
| Farmer registration + double-submit guard | Single `POST /api/auth/register/` `[201]`, inputs disabled while submitting | Verified **exactly 1** `POST` `[201]`, button changed to `"Creating account..."`, redirected to `/farmer/dashboard` | Live Chrome | **PASS** |
| Mixed-case Farmer re-login (`UIQA.Farmer@Example.COM`) | Wrong password rejected; valid password redirects to `/farmer/dashboard` | Wrong password showed error; valid login redirected cleanly with `100%` data persisted | Live Chrome | **PASS** |
| Logout & Browser Back button protection | Redirects to `/login`; Back does NOT restore protected dashboard | Logout -> `/login`; Back showed logged-out `/unauthorized` (never restored dashboard); `/farmer/dashboard` redirected to `/login` | Live Chrome | **PASS** |

### C. Phase 3 — Farmer & Consumer Dashboards, Profiles, Languages & RBAC

| Page / Function | Expected Result | Actual Result | Method | Status |
| --- | --- | --- | --- | --- |
| Farmer Dashboard initial state | `UI QA Farmer`, `Role: Farmer`, `English`, RBAC verified, `31%` (5/16), chips, buttons, `My Profile` nav | All elements displayed accurately | Live Chrome | **PASS** |
| `Complete Profile` -> `/farmer/profile?edit=true` | Opens Edit Mode | Opened directly in Edit Mode | Live Chrome | **PASS** |
| Farmer Profile invalid inputs (`farm_size=0/-2`, `exp=-1`, `pin=123`, blanks) | Inline errors + dirty warning | All 14 inline errors + banner + `"You have unsaved changes."` displayed | Live Chrome | **PASS** |
| Farmer Profile `Cancel` + unsaved changes dialog | Prompts confirmation; discards changes | Native confirm dialog accepted; reverted to View Mode at `31%` | Live Chrome | **PASS** |
| Farmer **Preferred language** dropdown (all 13 options) | Contains all 13 Indian languages | Verified all 13: `English`, `Telugu`, `Hindi`, `Tamil`, `Kannada`, `Malayalam`, `Marathi`, `Bengali`, `Gujarati`, `Punjabi`, `Odia`, `Assamese`, `Urdu` | Live Chrome | **PASS** |
| Farmer complete save (`Telugu`, farm info, location) | Success banner, `100%` completion | Saved cleanly; `"Farmer profile saved successfully."`, `100%` | Live Chrome | **PASS** |
| Farmer language switching (`Telugu` -> `Hindi` -> `Kannada`) | Saves & updates View Mode each time | Verified `Hindi`, then `Kannada` persisted | Live Chrome | **PASS** |
| Farmer hard refresh (`/farmer/profile`) | Persists all saved data, `Kannada`, `100%` | Persisted cleanly | Live Chrome | **PASS** |
| Farmer Back / Forward (`/farmer/dashboard` <-> `/farmer/profile`) | Smooth navigation (and no `0%` flash after fix!) | **Fixed & re-tested:** skeleton renders during fetch, zero `0%` flash | Live Chrome | **PASS** |
| Farmer RBAC (`/consumer/dashboard`, `/consumer/profile`) | Redirect to `/unauthorized` | Both redirected cleanly to `/unauthorized` | Live Chrome | **PASS** |
| Consumer registration & initial dashboard | `40%` (4/10) with missing chips | Showed `40%`, chips, `Complete Profile`, `View Profile`, `Edit Profile` | Live Chrome | **PASS** |
| Consumer **Preferred language** dropdown (all 13 options) | Contains all 13 Indian languages | All 13 options confirmed | Live Chrome | **PASS** |
| Consumer invalid PIN (`42`) inline error | Inline PIN validation error | `"PIN code must contain exactly 6 digits."` | Live Chrome | **PASS** |
| Consumer complete save (optional `Landmark` & `Mandal` blank, `Tamil`, 3 categories, Organic ON) | Hits `100%` completion | `"Consumer profile saved successfully."`, `100%`, `Tamil`, 3 categories, Organic ON | Live Chrome | **PASS** |
| Consumer edit (`Marathi`, remove `Grains & Cereals`) + hard refresh | Updates & persists | Hard refresh preserved `Marathi`, 2 categories, Organic ON, `100%` | Live Chrome | **PASS** |
| Consumer Dashboard summary deduplication | `"Hyderabad, Telangana"`, `Marathi`, `Categories: 2 selected`, `Organic preference: Yes`, `100%` | All rendered accurately | Live Chrome | **PASS** |
| Consumer RBAC (`/farmer/dashboard`, `/farmer/profile`) | Redirect to `/unauthorized` | Both redirected cleanly to `/unauthorized` | Live Chrome | **PASS** |
| Authenticated unknown route (`/nonexistent-consumer-page`) | Redirects via `/` to `/consumer/dashboard` | Redirected cleanly to `/consumer/dashboard` | Live Chrome | **PASS** |
| Profile photo **UI file upload / replace / delete** | Select PNG via Chrome picker -> Save -> Replace -> Remove | Upload control & hint text inspected, **but `upload_file` MCP call blocked** by workspace-root path restriction on `ドキュメント`. API/Pillow tests pass separately (38/38 suite & prior live Vite proxy test). | Live Chrome | **BLOCKED** |

### D. Responsive Layout Audit

| Viewport | Pages Verified | Result | Status |
| --- | --- | --- | --- |
| **Desktop (`1280x800`)** | `/`, `/system-status`, `/login`, `/register`, `/farmer/dashboard`, `/farmer/profile`, `/unauthorized`, `/consumer/dashboard`, `/consumer/profile` | Clean alignment, zero overflow/clipping | **PASS** |
| **Tablet (`768x1024`)** | `/`, `/login`, `/register`, `/consumer/dashboard`, `/consumer/profile` (view & edit) | Clean responsive grid, zero overflow/clipping | **PASS** |
| **Mobile (`390x844`)** | `/`, `/login`, `/register`, `/consumer/dashboard`, `/consumer/profile` (view & edit) | Single-row navbar, `button "Logout"` accessible name verified, clean stacking, zero horizontal overflow | **PASS** |

---

## 3. Bugs Discovered, Fixed & Re-Tested

### Bug Found: Transient `"Profile Completion: 0%"` Flash on Dashboard Load
- **Severity:** Minor (UX polish)
- **Observed:** When navigating back/forward or returning to `/farmer/dashboard` or `/consumer/dashboard`, the dashboard briefly rendered `"Profile Completion: 0%"`, `"Completed 0 of 0 required details."`, and `"Not added yet"` while profile data was still loading (`steps/265/media_0.png`).
- **Root Cause:** Dashboards rendered `ProfileCompletionCard` and summary rows immediately before `fetchFarmerProfile()` / `fetchConsumerProfile()` resolved.
- **Fix:** Added `profileLoading` state and neutral `animate-pulse` skeleton placeholders (`role="status"`, `aria-label="Loading profile completion"`) in:
  - [FarmerDashboardPage.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/pages/FarmerDashboardPage.jsx)
  - [ConsumerDashboardPage.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/pages/ConsumerDashboardPage.jsx)
- **Re-Test:** Verified live in Chrome on `/farmer/dashboard` (initial login + Back/Forward navigation: shimmer skeleton rendered with **zero `"0%"` flash**, then settled to `100%` / `Kannada` / `Green Orchards Farm`) and `npm run build` passed (`5.75s`).

*(No critical, high, or functional bugs were found across Phases 1, 2, or 3.)*

---

## 4. Console & Network Audit

- **Unexpected console errors / JS runtime exceptions / React warnings:** **0**
- **Expected logged-out probe:** `POST /api/auth/token/refresh/ [401]` on unauthenticated page loads (single check, no retry loop).
- **Intentional negative-test `400` responses:** Wrong password, unregistered email, duplicate email, password similarity rejection.
- **Informational dev note:** React 19 `StrictMode` triggers double `GET` calls in Vite dev mode (e.g., `farmer/status/`, `profile/farmer/`, all HTTP `200`). Does not affect production builds or registration (`POST /api/auth/register/` fired exactly once).

---

## 5. PostgreSQL Persistence Verification & Cleanup

Verified directly against `farmer_marketplace_db` (PostgreSQL 17) after live Chrome operations:
- **Farmer (`uiqa.farmer@example.com`):** `FARMER`, `kn` (`Kannada`), `hashed=True` (`pbkdf2_`), `Green Orchards Farm`, `6.50 ACRES`, `15` yrs, `MIXED`, `Bhongir`, `Bhongir`, `Yadadri`, `Telangana`, `508116`, `India`, backend completion = `100%`.
- **Consumer (`uiqa.consumer@example.com`):** `CONSUMER`, `mr` (`Marathi`), `hashed=True` (`pbkdf2_`), `Villa 14, Palm Grove`, `Banjara Hills Road 12`, `landmark=''`, `Hyderabad`, `mandal_taluk=''`, `Hyderabad`, `Telangana`, `500034`, `India`, `['VEGETABLES', 'HONEY']`, `organic_preference=True`, backend completion = `100%`.
- **Cleanup Executed:** Deleted both temporary QA accounts (`REMAINING: 0 0 0 0` across `auth_user`, `accounts_userprofile`, `accounts_farmerprofile`, `accounts_consumerprofile`).

---

## 6. Screenshot & Recording Evidence

Browser screenshots saved under `C:\Users\USER\.gemini\antigravity\brain\ec2935a2-af8e-468d-9d44-8b8ddce70ca2\.system_generated\steps\`:
- Desktop `/`: `steps\23\media_0.png`
- Desktop `/system-status`: `steps\37\media_0.png`
- Desktop `/login` error banner: `steps\105\media_0.png`
- Desktop `/register` validation errors: `steps\138\media_0.png`
- Desktop Farmer Dashboard (initial `31%`): `steps\154\media_0.png`
- Desktop Farmer Profile (`100%`, `Telugu`): `steps\195\media_0.png`
- Desktop `/unauthorized`: `steps\233\media_0.png`
- Desktop Farmer Dashboard (`0%` flash before fix): `steps\265\media_0.png`
- Desktop Farmer Dashboard (loaded `100%`, `Kannada`): `steps\269\media_0.png`
- Desktop Farmer Dashboard (skeleton fix verified): `steps\442\media_0.png`
- Desktop Consumer Profile (`100%`, `Tamil`): `steps\314\media_0.png`
- Desktop Consumer Dashboard (`100%`, `Marathi`): `steps\333\media_0.png`
- Tablet (`768x1024`) `/`, `/register`, `/consumer/dashboard`, `/consumer/profile` view & edit: `steps\414\media_0.png`, `steps\395\media_0.png`, `steps\346\media_0.png`, `steps\351\media_0.png`, `steps\355\media_0.png`
- Mobile (`390x844`) `/`, `/register`, `/consumer/dashboard`, `/consumer/profile` view & edit: `steps\385\media_0.png`, `steps\382\media_0.png`, `steps\372\media_0.png`, `steps\364\media_0.png`, `steps\369\media_0.png`
- Session recording: `C:\Users\USER\.gemini\antigravity\brain\ec2935a2-af8e-468d-9d44-8b8ddce70ca2\recording.mp4`

*(Note: `steps\377\media_0.png` and `steps\392\media_0.png` show Chrome browser autofill on `/login` — keep those local/private and do not publish them.)*

---

## 7. Remaining Manual Verification

1. **Native Browser Photo File Picker (`Upload Photo` -> `Save Photo` -> `Change Photo` -> `Remove`):** Because `chrome_devtools` MCP blocks `upload_file` on paths inside the non-ASCII workspace directory (`ドキュメント`), please manually pick a real JPG/PNG/WebP image on `/farmer/profile` or `/consumer/profile` in Chrome once to confirm the browser file-selection dialog UX. *(Backend validation, UUID storage, replacement cleanup, deletion, and `/media/` proxy serving are already verified via automated tests and prior live HTTP smoke tests.)*
2. **All 13 Language Persistence Checks in UI:** All 13 options were verified in both dropdowns, and `English` -> `Telugu` -> `Hindi` -> `Kannada` (Farmer) and `English` -> `Tamil` -> `Marathi` (Consumer) were exercised in live Chrome; all 13 codes were verified via automated backend test `test_all_supported_languages_saved_and_invalid_rejected`.

---

## 8. Final Readiness Verdict for Phase 4

**READY FOR PHASE 4 (PENDING 1 QUICK MANUAL PHOTO FILE-PICKER SPOT-CHECK)**

- Phases 1, 2, and 3 are functionally verified across live Chrome (desktop, tablet, mobile), PostgreSQL 17 persistence, `38/38` automated Django tests, and Vite production build (`npm run build`), with the transient dashboard `0%` flash bug fixed and re-tested.
- No commits or GitHub pushes were made for the new skeleton fix or this report (`FarmerDashboardPage.jsx`, `ConsumerDashboardPage.jsx`, `COMPLETE_UI_QA_REPORT.md` remain local for your review).
- Dev servers remain running at `http://localhost:5173` and `http://127.0.0.1:8000` so you can spot-check the browser photo picker immediately if desired.
