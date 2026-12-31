# Remember Me & Forgot Password QA Report

**Project:** AI-Powered Multilingual Farmer-to-Consumer Marketplace  
**Scope:** Login **Remember Me** + **Forgot Password / Reset Password** (+ Microsoft Edge duplicate password-toggle CSS fix)  
**Date:** 2026-12-31  
**Environment:** Windows 11 · React 19 + Vite 6.4.6 + Tailwind CSS v4 · Django 6.1.4 + DRF 3.18.3 + SimpleJWT 5.5.1 · PostgreSQL 17 (`farmer_marketplace_db`) · Live Google Chrome (`chrome_devtools` MCP)  

> **Safety & Confidentiality:** Only temporary fictional accounts (`pwqa.farmer@example.com`, `pwqa.consumer@example.com`) were used and deleted afterward. Pre-existing user accounts (`2` users, `1` farmer profile, `1` consumer profile) were left completely untouched. No passwords, JWT tokens, cookie values, reset token strings, or `.env` secrets are included in this report. No Git commits or GitHub pushes were made. Phase 4 has not been started.

---

## 1. Implementation Summary

### Remember Me
- Added an accessible **Remember me** checkbox below the password field in [LoginForm.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/components/LoginForm.jsx).
- Encodes the `remember_me` boolean inside the **signed SimpleJWT refresh token claim** (`_issue_refresh_token` in [views.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/accounts/views.py)), so refresh-token rotation preserves the user's persistence setting without client-side tampering.
- Cookie behavior ([cookies.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/accounts/cookies.py)):
  - **Checked (`remember_me=True`):** Persistent `HttpOnly`, `SameSite=Lax`, `Path=/api/auth/` cookie with `Max-Age = JWT_REMEMBER_ME_DAYS * 86400` (default `30` days / `2592000s`, configurable via `backend/.env`).
  - **Unchecked (`remember_me=False`):** Browser-session `HttpOnly` cookie (`max_age=None`) that clears when the browser closes.
- **No passwords or refresh tokens** are ever stored in `localStorage`, `sessionStorage`, or JS-readable cookies.
- **Logout** blacklists the refresh token (remembered or session-only) and deletes the `refresh_token` cookie cleanly.

### Forgot Password & Reset Password
- Added a **Forgot Password?** link beside the **Remember me** checkbox on `/login`.
- New dedicated pages:
  - [ForgotPasswordPage.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/pages/ForgotPasswordPage.jsx) (`/forgot-password`)
  - [ResetPasswordPage.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/pages/ResetPasswordPage.jsx) (`/reset-password`)
- New backend endpoints (all public with `authentication_classes = []`, scoped throttling, and zero password/token logging):
  - `POST /api/auth/password-reset/request/` — Validates email, always returns the exact same generic confirmation message (anti-enumeration), generates a cryptographically signed single-use expiring token (`default_token_generator`, default `PASSWORD_RESET_TIMEOUT=3600s`), and sends email via Django 6.1 `MAILERS` (`console.EmailBackend` in local dev; SMTP configurable strictly via env vars).
  - `GET /api/auth/password-reset/validate/?uid=...&token=...` — Pre-validates link before displaying the form.
  - `POST /api/auth/password-reset/confirm/` — Validates token, applies Django password validators + confirmation check, updates password inside `transaction.atomic()`, **blacklists ALL existing SimpleJWT refresh tokens** for that user, and clears any active refresh cookie.
- **Django 6.1 Compatibility Fix Discovered & Fixed:** Django 6.1 raises `ImproperlyConfigured` if legacy top-level `EMAIL_*` settings are defined alongside `MAILERS`. Migrated console/SMTP configuration cleanly into `MAILERS['default']` in [settings.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/config/settings.py).
- **Duplicate Password Toggle Fix:** Added `input::-ms-reveal, input::-ms-clear { display: none; }` in [index.css](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/index.css) so Microsoft Edge's native reveal icon no longer appears beside our custom toggle.

---

## 2. Test Results Matrix

### Automated Backend Tests (`manage.py test -v 2` — Isolated PostgreSQL Test DB)

| Check / Test | Expected | Actual Result | Status |
| --- | --- | --- | --- |
| `manage.py check` | 0 issues | `System check identified no issues (0 silenced).` | **PASS** |
| `manage.py makemigrations --check --dry-run` | No pending migrations | `No changes detected` (zero new DB migrations needed) | **PASS** |
| `manage.py migrate --check` | All applied | Exit code `0` | **PASS** |
| `test_remember_me_checked_sets_persistent_cookie_and_preserves_on_rotation` | Persistent `max-age`, preserved on rotation, invalidated on logout | Passed (`2592000s`, `HttpOnly`, `SameSite=Lax`, replay `401`) | **PASS** |
| `test_remember_me_unchecked_uses_session_cookie` | No `max-age` (session cookie), preserved on rotation | Passed (`max-age == ''`) | **PASS** |
| `test_password_reset_request_anti_enumeration_and_invalid_email` | 1 email for registered, identical message & 0 emails for unregistered, `400` for invalid | Passed | **PASS** |
| `test_password_reset_full_flow_invalidates_sessions_and_blocks_reuse` | Weak/mismatch `400` without consuming link; success invalidates prior refresh sessions, rejects old password, accepts new, blocks link reuse | Passed | **PASS** |
| `test_expired_and_invalid_reset_links_rejected` | Expired (`PASSWORD_RESET_TIMEOUT=-1`) & malformed `uid`/`token` return `400` | Passed | **PASS** |
| `test_password_reset_request_rate_limited` | Returns `429 Too Many Requests` after threshold | Passed | **PASS** |
| Phase 1, 2 & 3 regression tests (`core`, `accounts.tests`, `accounts.test_profiles`) | All 38 existing tests still pass | **`44/44` total tests PASS (`88.310s`)** | **PASS** |
| Frontend production build (`npm run build`) | Bundle succeeds | **PASS (`6.08s`, `dist/assets/index-Czk1pl2v.js`)** | **PASS** |

### Live API Smoke Checks (Through Vite Proxy `http://localhost:5173/api/...`)

| Test | Actual Result | Status |
| --- | --- | --- |
| Remember Me `true` `Set-Cookie` header | `200`, `max-age=2592000`, `HttpOnly=True`, `SameSite=Lax` | **PASS** |
| Remember Me `false` `Set-Cookie` header | `200`, no `max-age` (session cookie), `HttpOnly=True` | **PASS** |
| Logout on remembered & session logins | `200` on both | **PASS** |
| Console email delivery (`MAILERS` `console.EmailBackend`) | Reset email printed cleanly to Django backend console log with single-use 60-minute URL | **PASS** |

### Live Google Chrome UI Testing

| # | Flow | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- |
| 1 | Login UI (`/login`) — Desktop, Tablet, Mobile | **Remember me**, **Forgot Password?**, single eye toggle, green theme | Verified across `1280x800`, `768x1024`, `390x844`; single toggle works cleanly | **PASS** |
| 2 | Remember Me checked (Farmer) | Login -> `/farmer/dashboard`, survives hard refresh, Logout clears session | Verified (`csrf`, `token/refresh`, `farmer/status`, `profile/farmer` `200`; post-logout `/farmer/dashboard` -> `/login`) | **PASS** |
| 3 | Remember Me unchecked (Consumer regression) | Login -> `/consumer/dashboard`, survives hard refresh while open, Logout -> `/login` | Verified cleanly | **PASS** |
| 4 | `/forgot-password` validation & anti-enumeration | Empty & invalid email errors; identical generic message for unregistered & registered emails | All verified (`role="alert"`, identical `"Check your email"` card) | **PASS** |
| 5 | Invalid reset link (`/reset-password?uid=bad&token=bad`) | Error card + `Request New Reset Link` button | Displayed `"Reset link unavailable"` & working button | **PASS** |
| 6 | Pre-issued link invalidated after login | Django `default_token_generator` rejects link after `last_login` changes | Returned `400` (`"Reset link unavailable"`) — confirmed real Django security behavior | **PASS** |
| 7 | Fresh valid reset link (`/reset-password`) | Show/Hide toggles, weak (`1234`) & mismatch errors, valid reset -> green banner on `/login` | Verified all checks; redirected to `/login` with green `"Password reset successfully. Please log in with your new password."` banner | **PASS** |
| 8 | Old password rejected & new password accepted | Old fails (`400`); new logs in to `/farmer/dashboard` -> Logout | Verified cleanly | **PASS** |
| 9 | Reused reset link rejected | Re-opening consumed link shows `"Reset link unavailable"` (`400`) | Verified single-use enforcement | **PASS** |
| 10 | True OS browser restart persistence | Close & reopen Chrome with Remember Me checked vs unchecked | **NOT TESTED** in MCP (closing Chrome terminates the connected MCP session; persistent `Max-Age=2592000` vs session cookie flags verified via API) | **NOT TESTED** |
| 11 | Console & network audit | Zero unexpected JS errors / 5xx | Zero unexpected errors or 5xx responses | **PASS** |

---

## 3. Screenshots & Evidence

Saved under `C:\Users\USER\.gemini\antigravity\brain\145a2993-d98c-4e54-a686-13dddab0d91c\.system_generated\steps\`:
- `/login` — Desktop (`1280x800`): `steps\29\media_0.png`
- `/login` — Tablet (`768x1024`): `steps\36\media_0.png`
- `/login` — Mobile (`390x844`): `steps\54\media_0.png`
- `/forgot-password` Form — Desktop (`1280x800`): `steps\111\media_0.png`
- `/forgot-password` Form — Mobile (`390x844`): `steps\124\media_0.png`
- `/forgot-password` Confirmation — Desktop (`1280x800`): `steps\183\media_0.png`
- `/forgot-password` Confirmation — Mobile (`390x844`): `steps\133\media_0.png`
- Invalid `/reset-password` — Desktop (`1280x800`): `steps\165\media_0.png`
- Valid `/reset-password` Form — Desktop (`1280x800`): `steps\219\media_0.png`
- Valid `/reset-password` Form — Mobile (`390x844`): `steps\234\media_0.png`
- `/login` Green Reset Success Banner (`1280x800`): `steps\251\media_0.png` *(note: contains Chrome autofill mask — keep local/private)*
- Reused `/reset-password` Rejected — Desktop (`1280x800`): `steps\273\media_0.png`
- Session recording: `C:\Users\USER\.gemini\antigravity\brain\145a2993-d98c-4e54-a686-13dddab0d91c\recording.mp4`

---

## 4. Files Created or Modified

**Created:**
- [ForgotPasswordPage.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/pages/ForgotPasswordPage.jsx)
- [ResetPasswordPage.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/pages/ResetPasswordPage.jsx)
- [test_password_reset.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/accounts/test_password_reset.py)
- [LOGIN_PASSWORD_RESET_QA_REPORT.md](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/LOGIN_PASSWORD_RESET_QA_REPORT.md)

**Modified:**
- [settings.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/config/settings.py)
- [cookies.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/accounts/cookies.py)
- [serializers.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/accounts/serializers.py)
- [views.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/accounts/views.py)
- [urls.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/accounts/urls.py)
- [backend/.env.example](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/.env.example)
- [api.js](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/services/api.js)
- [authService.js](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/services/authService.js)
- [LoginForm.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/components/LoginForm.jsx)
- [LoginPage.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/pages/LoginPage.jsx)
- [App.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/App.jsx)
- [index.css](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/index.css)

---

## 5. Remaining Limitations & Optional Manual Checks

1. **OS Browser Restart Persistence (`NOT TESTED` in MCP):** To spot-check manually, log in with **Remember me** checked, fully close Chrome, reopen `http://localhost:5173/farmer/dashboard` (stays signed in); then repeat unchecked (redirects to `/login`).
2. **Real SMTP Email Delivery:** Local development uses Django's `console.EmailBackend` (zero hardcoded credentials). For production, set `EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend` and the `EMAIL_HOST*` env vars in `backend/.env`.
3. **Minor Non-Blocking UI Note:** `/forgot-password` confirmation state displays both `"Return to Log In"` (primary button) and `"Back to Log In"` (footer link).
4. **Reset Token Invalidation on Login:** Logging in invalidates previously emailed reset links because Django's `default_token_generator` binds to `last_login` (standard security behavior).
5. **Cleanup Confirmed:** Both temporary fictional QA accounts (`pwqa.farmer@example.com`, `pwqa.consumer@example.com`) were deleted; pre-existing user accounts (`2` users / `2` profiles / `1` farmer / `1` consumer) remain untouched in `farmer_marketplace_db`.
