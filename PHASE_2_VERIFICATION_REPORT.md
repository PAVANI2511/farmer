# Phase 2 Verification Report

**Project:** AI-Powered Multilingual Farmer-to-Consumer Marketplace  
**Scope:** Phase 2 — Authentication & User Management (Full QA Test, Fix & Re-Test)  
**Date:** 2026-12-30  
**Environment:** Windows 11 · Python 3.14.4 · Django 6.1.4 · DRF 3.18.3 · SimpleJWT 5.5.1 · PostgreSQL 17 (`farmer_marketplace_db`) · React 19 + Vite 6.4.6 + Tailwind CSS v4 · Google Chrome (DevTools MCP)  
**Running Servers:** Backend `http://127.0.0.1:8000` (PID `15056`), Frontend `http://localhost:5173` (PID `22720`)  

> **Database & Secret Safety:** No existing real user accounts existed (`0` users/profiles before and after cleanup). Only two temporary fictional QA accounts (`qa.farmer.20261230@example.com`, `qa.consumer.20261230@example.com`) were used for live testing and removed afterward. No passwords, JWT tokens, cookies, or `.env` secrets are included in this report. No Git commits or pushes were made.

---

## A. Test Results Table

### Backend Registration Tests (TC01–TC13)

| ID | Feature Tested | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- |
| TC01 | Register a valid farmer | `201 Created`, `role=FARMER`, access token in JSON, HttpOnly refresh cookie, no password in response | Automated test, live proxy API & live Chrome UI all passed (`HttpOnly=True; SameSite=Lax; Path=/api/auth/`, no `refresh` or `password` in JSON) | **PASS** |
| TC02 | Register a valid consumer | `201 Created`, `role=CONSUMER`, HttpOnly refresh cookie | Automated test, live proxy API & live Chrome UI all passed | **PASS** |
| TC03 | Reject an existing email address | `400 Bad Request` with `email` error | Automated test returned `400` with `email` validation error | **PASS** |
| TC04 | Reject duplicate emails with different capitalization | `400 Bad Request` with `email` error | Automated test (`RAMESH.FARMER@EXAMPLE.COM`) & live Chrome test (`QA.Farmer.20261230@example.com`) both rejected cleanly | **PASS** |
| TC05 | Reject an invalid email address | `400 Bad Request` with `email` error | Automated test rejected `not-an-email`, `missing@`, `@domain.com`; live UI showed `"Enter a valid email address."` | **PASS** |
| TC06 | Reject an invalid Indian mobile number | `400 Bad Request` with `mobile_number` error | Automated test rejected `1234567890`, `98765`, `98765abcde`, `5876543210`, `98765432101`; live UI showed Indian mobile error | **PASS** |
| TC07 | Reject missing required fields | `400 Bad Request` listing missing fields; `0` users created | Automated test rejected empty `{}` and each omitted field; live UI showed accessible inline errors (`role="alert"`) | **PASS** |
| TC08 | Reject mismatched passwords | `400 Bad Request` with `confirm_password` error | Automated test & live Chrome UI both showed mismatch error | **PASS** |
| TC09 | Reject a weak password | `400 Bad Request` with `password` error | Automated test rejected `12345678`, `password`, `short1!` via Django validators | **PASS** |
| TC10 | Reject an invalid role | `400 Bad Request` with `role` error | Automated test rejected `INVALID_ROLE`, `SELLER` with `400` | **PASS** |
| TC11 | Reject attempt to register as administrator | `400 Bad Request`; no staff/superuser created | Automated test rejected `ADMIN`, `STAFF`, `SUPERUSER`, `MODERATOR` (`400`) and ignored `is_staff=True` / `is_superuser=True` | **PASS** |
| TC12 | Confirm passwords are hashed in DB | Password uses Django hash (`pbkdf2_`), never plaintext | Verified in automated test and live PostgreSQL inspection (`hashed=True`, `staff=False`, `super=False`) | **PASS** |
| TC13 | Confirm failed registration creates no partial user record | Atomic rollback leaves `0` users and `0` profiles | Automated test simulated `IntegrityError` on `UserProfile.objects.create` -> `400`, `User.count=0`, `UserProfile.count=0` | **PASS** |

### Login, Logout & Token Tests (TC14–TC26)

| ID | Feature Tested | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- |
| TC14 | Login with valid farmer credentials | `200 OK`, `role=FARMER`, access token + HttpOnly cookie | Automated test, live proxy API & live Chrome UI all passed | **PASS** |
| TC15 | Login with valid consumer credentials | `200 OK`, `role=CONSUMER`, access token + HttpOnly cookie | Automated test passed (`200`, `CONSUMER`) | **PASS** |
| TC16 | Reject incorrect password | `400 Bad Request` | Automated test, live proxy API & live Chrome UI (`"Invalid email or password."`) all passed | **PASS** |
| TC17 | Reject unregistered email | `400 Bad Request` | Automated test returned `400` | **PASS** |
| TC18 | Reject empty login fields | `400 Bad Request` with `email` and `password` errors | Automated test rejected `{}` and `{'email': '', 'password': ''}` with `400` | **PASS** |
| TC19 | Verify access token generation | Valid signed JWT containing `user_id` claim; no password exposed | Verified with `AccessToken(...)` (`str(access['user_id']) == str(user.id)`) | **PASS** |
| TC20 | Verify refresh token handling | Stored in HttpOnly cookie (`SameSite=Lax`, `Path=/api/auth/`), rotated on refresh, old token blacklisted | Automated test & live proxy check verified cookie flags, `rotated=True`, and old token replay returns `401` | **PASS** |
| TC21 | Verify expired access token recovery | Expired Bearer rejected (`401`); refresh succeeds (`200`); new access token succeeds (`200`) | **BUG FOUND & FIXED** (Bug 1 in Section B). After fix, automated test & live proxy refresh with invalid/expired Bearer header returned `200` | **PASS** |
| TC22 | Reject invalid or expired refresh tokens | `401 Unauthorized` for missing, malformed, expired, and wrong-type cookies | Automated test rejected all 4 cases with `401` | **PASS** |
| TC23 | Verify logout | `200 OK`, refresh cookie cleared | Automated test, live proxy API & live Chrome UI all passed | **PASS** |
| TC24 | Verify logged-out session cannot refresh tokens | `401 Unauthorized` on replay | Automated test & live proxy replay returned `401` | **PASS** |
| TC25 | Verify `/api/auth/me/` returns correct authenticated user | `200 OK`, exact fields `{id, full_name, email, mobile_number, role}` | Automated test & live proxy test returned `200` with exact fields and no password/hash | **PASS** |
| TC26 | Reject unauthenticated requests to protected APIs | `401 Unauthorized` | Automated test verified `/api/auth/me/`, `/api/auth/farmer/status/`, `/api/auth/consumer/status/` return `401` | **PASS** |

### Role-Based Access Control & Security Tests

| ID | Feature Tested | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- |
| RBAC-01 | Farmer denied consumer-only API | `403 Forbidden` | Automated test & live proxy call returned `403` | **PASS** |
| RBAC-02 | Consumer denied farmer-only API | `403 Forbidden` | Automated test & live proxy call returned `403` | **PASS** |
| RBAC-03 | Cannot modify role via `/api/auth/me/` | `405 Method Not Allowed` | Automated test verified `PATCH`, `PUT`, `POST` all return `405` | **PASS** |
| RBAC-04 | Cannot read another user via query-param tampering | Returns caller's own profile only | Automated test calling `/api/auth/me/?id=<consumer_id>&user_id=<consumer_id>` returned only caller's Farmer profile | **PASS** |
| SEC-01 | CSRF enforced on cookie-authenticated refresh & logout | `403` without `X-CSRFToken`; `200` with valid token | Automated test (`enforce_csrf_checks=True`) verified both endpoints enforce CSRF | **PASS** |
| SEC-02 | CORS configured for `http://localhost:5173` | Returns `Access-Control-Allow-Origin: http://localhost:5173` and `Credentials: true`; omits disallowed origins | Live direct Django test confirmed both headers; `core` unit test confirmed disallowed origin omitted | **PASS** |
| SEC-03 | Existing Phase 1 health endpoint remains public | `200 OK`, `database: connected` | Automated test, live proxy check & live `/system-status` browser page all green | **PASS** |

### Live Google Chrome Browser QA Tests (11 / 11 Flows)

| Step | Feature Tested | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- |
| UI-01 | Landing (`/`) & `/system-status` | Hero, Login/Register CTAs render; `/system-status` shows all 3 green cards | Clean load on both pages; Frontend `Active`, Backend API `Connected`, Database `Connected` | **PASS** |
| UI-02 | Unauthenticated route guards | `/farmer/dashboard` & `/consumer/dashboard` redirect to `/login` | Both redirected cleanly to `/login` | **PASS** |
| UI-03 | `/register` validation, toggle & Farmer signup | Role cards, inline errors, password toggle work; redirects to `/farmer/dashboard` | All verified; redirected to `/farmer/dashboard`, displayed `QA Farmer`, `Role: Farmer`, `"Backend FARMER role permission verified."` | **PASS** |
| UI-04 | Hard refresh session persistence | Reload keeps Farmer logged in | Hard reload (`ignoreCache: true`) stayed on `/farmer/dashboard` with zero console errors | **PASS** |
| UI-05 | Cross-role guard (Farmer -> `/consumer/dashboard`) | Redirects to `/unauthorized` | Redirected to `/unauthorized` (`"Access Denied"`, link back to `/farmer/dashboard`) | **PASS** |
| UI-06 | Logout & Browser Back button | Redirects to `/login`; Back does not restore dashboard | Logout called `POST /api/auth/logout/` (`200`) -> `/login`; Back showed logged-out `/unauthorized` (never restored dashboard); revisiting `/farmer/dashboard` redirected to `/login` | **PASS** |
| UI-07 | Duplicate email & wrong-password login | Clean error alerts; login password toggle works | Case-insensitive duplicate email error shown on `/register`; `"Invalid email or password."` and toggle verified on `/login` | **PASS** |
| UI-08 | Consumer registration, RBAC & Logout | Redirects to `/consumer/dashboard`; `/farmer/dashboard` -> `/unauthorized` | Displayed `QA Consumer`, `Role: Consumer`, `"Backend CONSUMER role permission verified."`; Farmer route -> `/unauthorized`; Logout -> `/login` | **PASS** |
| UI-09 | Farmer login & Logout | Redirects to `/farmer/dashboard`, then Logout -> `/login` | Verified (`POST /api/auth/login/` `200`, `GET /api/auth/farmer/status/` `200`, Logout `200`) | **PASS** |
| UI-10 | Responsive layout (`1280x800` & `390x844`) | Zero overflow, clipping, or awkward wrapping | Desktop and mobile layouts clean on `/`, `/system-status`, `/login`, `/register`, dashboards, and `/unauthorized` | **PASS** |
| UI-11 | Console & network audit | No uncaught errors, no `favicon.ico` 404, no refresh loops | `favicon.ico` 404 resolved; zero uncaught JS exceptions or React warnings; only expected single `401` refresh probe when logged out | **PASS** |

---

## B. Bugs Discovered and Fixed

### Bug 1 (Critical / Backend+Frontend): Expired Access Token Blocked Refresh Recovery
- **Issue:** When `TC21` sent an expired `Authorization: Bearer <token>` header to `POST /api/auth/token/refresh/`, Django returned `401` instead of rotating from the valid HttpOnly refresh cookie.
- **Root Cause:** DRF runs `DEFAULT_AUTHENTICATION_CLASSES` (`JWTAuthentication`) before `permission_classes = [AllowAny]`, and Axios attached the stale Bearer token to `/api/auth/token/refresh/`.
- **Fix:** Set `authentication_classes = []` on `csrf_token_view`, `RegisterView`, `LoginView`, `TokenRefreshCookieView`, `LogoutView`, and `health_check`; added `SKIP_AUTH_HEADER_PATHS` in `frontend/src/services/api.js`.
- **Re-Test:** Passed in both automated `TC21` and live proxy probe (`200 OK`, `rotated=True`).

### Bug 2 (P0 / Critical / Live Chrome Catch): React 19 `StrictMode` Auth Hydration Freeze
- **Issue:** Live Chrome testing discovered that `/`, `/login`, `/register`, and both dashboards stayed permanently stuck on their loading spinners after `POST /api/auth/token/refresh/` returned `401`.
- **Root Cause:** In `AuthContext.jsx`, `useEffect` set `initializedRef.current = true` with a local `let isMounted = true`. React 19 `StrictMode` immediately ran cleanup (`isMounted = false`) and remounted—hitting `if (initializedRef.current) return;`. When the first `hydrateAuth()` finished, its `finally` block saw `isMounted === false` and **never called `setLoading(false)`**.
- **Fix:** Replaced local `isMounted` with `isMountedRef` + `hydrateDoneRef` so the single fetch executes once without duplicate refresh token rotation and always clears `loading` on the active mount.
- **Re-Test:** All 11 live Chrome flows passed immediately after the fix.

### Bug 3 (Medium / UX): Expired Session Notice Styling
- **Issue:** `LoginForm.jsx` rendered `initialNotice` with green success styling (`bg-farm-50`, `CheckCircle2`) even though it communicates an expired session.
- **Fix:** Changed to amber warning styling (`bg-amber-50`, `border-amber-200`, `text-amber-900`, `AlertCircle`, `role="alert"`).

### Bug 4 (Medium / Concurrency): Async-Only Double-Submit Guard
- **Issue:** `LoginForm` and `RegistrationForm` relied solely on asynchronous React state (`submitting`), allowing rapid same-tick double-clicks.
- **Fix:** Added synchronous `useRef(false)` (`submittingRef`) guards in both forms.

### Bug 5 (Low / Validation & UI Polish)
- **Mobile regex:** Changed `INDIAN_MOBILE_REGEX.match()` to `.fullmatch()` in `serializers.py`.
- **Favicon 404:** Added inline green Sprout SVG favicon in `frontend/index.html` (eliminating the `/favicon.ico` `404` console error).
- **Mobile navbar & footer:** Added `whitespace-nowrap`/`shrink-0` in `Navbar.jsx` and updated `Footer.jsx` text from Phase 1 console copy to `"Direct Agricultural Marketplace · Final-Year B.Tech Project"`.
- **Test assertion:** Updated `test_farmer_registration_success` to compare `str(access['user_id']) == str(user.id)` for SimpleJWT `5.5.1`.

---

## C. Files Created or Modified

**Created:**
- [PHASE_2_VERIFICATION_REPORT.md](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/PHASE_2_VERIFICATION_REPORT.md)

**Modified:**
- [views.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/accounts/views.py)
- [serializers.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/accounts/serializers.py)
- [tests.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/accounts/tests.py)
- [core/views.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/core/views.py)
- [api.js](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/services/api.js)
- [AuthContext.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/context/AuthContext.jsx)
- [LoginForm.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/components/LoginForm.jsx)
- [RegistrationForm.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/components/RegistrationForm.jsx)
- [Navbar.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/components/Navbar.jsx)
- [Footer.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/components/Footer.jsx)
- [index.html](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/index.html)

---

## D. Backend Automated Test Results

| Command | Result |
| --- | --- |
| `manage.py check` | **PASS** — `System check identified no issues (0 silenced).` |
| `manage.py makemigrations --check --dry-run` | **PASS** — `No changes detected` |
| `manage.py migrate --check` | **PASS** — Exit code `0` |
| `manage.py test -v 2` | **PASS** — `Ran 24 tests in 16.886s — OK` (isolated `test_farmer_marketplace_db`) |

---

## E. Frontend Build & Live Browser Test Results

| Check | Result | Details |
| --- | --- | --- |
| `npm run build` | **PASS** | `dist/index.html` (`0.91 kB`), `dist/assets/index-Cjc3Kkfc.css` (`38.44 kB`), `dist/assets/index-DmSJ0Ulk.js` (`387.00 kB`) built in `25.77s` |
| Live Vite `/` HTML serving | **PASS** | `200 OK`, `<div id="root">` present |
| Live Google Chrome QA (11 flows) | **PASS (11/11)** | Desktop (`1280x800`) and mobile (`390x844`) verified end-to-end |
| Lint / frontend unit test scripts | **N/A** | Not configured in `frontend/package.json` |

---

## F. PostgreSQL & Live API Verification Results

- **Database Engine Confirmed:** `django.db.backends.postgresql`, database `farmer_marketplace_db` (not SQLite).
- **Live Proxy Health Check:** `GET http://localhost:5173/api/health/` -> `200 OK`, `database: connected`.
- **Live Direct CORS Check:** `GET http://127.0.0.1:8000/api/health/` (`Origin: http://localhost:5173`) -> `200 OK`, `Access-Control-Allow-Origin: http://localhost:5173`, `Access-Control-Allow-Credentials: true`.
- **Live Cookie, Refresh, RBAC & Cleanup:** Verified `refresh_token` cookie flags (`HttpOnly=True`, `SameSite=Lax`, `Path=/api/auth/`), rotation under stale Bearer header (`200`, `rotated=True`), replay rejection (`401`), PBKDF2 password hashing in PostgreSQL, and cleaned up both temporary QA accounts (`0` users / `0` profiles remaining).

---

## G. Security Issues or Limitations

1. **Access Token Validity Window After Logout:** Because SimpleJWT access tokens are stateless, after logout the **refresh token is blacklisted immediately**, while an already-issued **access token remains valid for up to 15 minutes** until expiry (kept in memory only, never `localStorage`).
2. **Expected Initial `401` Console Log When Logged Out:** On unauthenticated fresh loads, `AuthContext` probes `POST /api/auth/token/refresh/` once to check for an existing HttpOnly refresh session, logging one expected `401` (no retry loops).
3. **Production HTTPS Flags:** Keep `JWT_COOKIE_SECURE=True`, `CSRF_COOKIE_SECURE=True`, `SESSION_COOKIE_SECURE=True`, and `SECURE_SSL_REDIRECT=True` in production HTTPS deployments.
4. **Minor Dev Observation:** Under React `StrictMode` in development, `GET /api/auth/farmer/status/` fires twice on mount (harmless, both `200`; does not happen in production builds).

---

## H. Manual Testing Still Required

All 11 core live browser flows are now **VERIFIED**. Optional spot-checks you may perform if desired:
1. Disable/stop PostgreSQL briefly or check `/system-status` to confirm graceful DB disconnected card (already covered by mocked unit tests & Phase 1 live test).
2. Rapidly double-click **Create Account** / **Log In** in DevTools Network tab to visually confirm the synchronous `useRef` guard sends only one POST request.
3. Review the Chrome session recording if needed.

---

## I. Exact Commands to Start the Application

**Terminal 1 — Django Backend:**
```powershell
cd "c:\Users\USER\OneDrive\ドキュメント\farmer\Farmer-Marketplace\backend"
.\venv\Scripts\Activate.ps1
python manage.py runserver
```

**Terminal 2 — React Frontend:**
```powershell
cd "c:\Users\USER\OneDrive\ドキュメント\farmer\Farmer-Marketplace\frontend"
npm run dev
```

*(Both servers are already running on ports `8000` and `5173`.)*

---

## J. Final Verdict

**PHASE 2 VERIFIED** *(All backend checks, TC01–TC26, RBAC/security tests, live Vite-proxy API flows, PostgreSQL 17 checks, frontend production build, and all **11/11 live Google Chrome UI flows** passed after fixing the bugs documented in Section B.)*
