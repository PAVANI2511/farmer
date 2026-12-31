# Forgot Password End-to-End QA & Security Verification Report

**Project:** AI-Powered Multilingual Farmer-to-Consumer Marketplace  
**Scope:** End-to-end Functional, Security, UI, Backend, Frontend & Mailjet Email Delivery Verification (Link-Based Password Reset)  
**Date:** 2026-12-31  
**Stack:** React 19 + Vite + Tailwind CSS v4 · Django 6.1.4 + DRF + SimpleJWT · PostgreSQL 17 · Mailjet SMTP (`in-v3.mailjet.com:587`)  

> **Confidentiality & Safety:** No API keys, secret keys, passwords, JWTs, cookie values, or reset tokens are included in this report. Only two temporary fictional QA accounts (`fpqa.farmer@example.com`, `fpqa.consumer@example.com`) were used and deleted afterward (`2` pre-existing accounts left untouched). No Git commits or GitHub pushes were made. Phase 4 has not been started. Existing link-based password reset and Mailjet SMTP integration were kept intact (not replaced with OTP).

---

## 1. Test Results Summary Matrix

### Functional Tests (Live Google Chrome — Farmer & Consumer)

| Test Case | Expected Result | Actual Result | Status |
| --- | --- | --- | --- |
| Forgot Password navigation (`/login` -> `/forgot-password`) | Navigates cleanly to `/forgot-password` | Navigated cleanly | **PASS** |
| Empty & invalid email validation | Inline errors on empty and `bad-email` | `"Email address is required."` and `"Enter a valid email address."` | **PASS** |
| Back to Login navigation (form state) | Navigates back to `/login` | Navigated cleanly | **PASS** |
| Unregistered email generic confirmation | Same generic response; no account enumeration | `"Check your email"` / `"If an account exists with that email address, we have sent a password reset link."` | **PASS** |
| Duplicate link fix on confirmation view | Single login action only (no duplicate footer link) | Only `"Return to Log In"` rendered; no footer `"Back to Log In"` and no misleading `"console"` text | **PASS** |
| Farmer reset link loading & form UI | Spinner then New/Confirm password inputs with single eye toggle each | Caught `"Verifying reset link..."` spinner; both fields showed single eye toggle | **PASS** |
| Farmer password visibility toggles | Show/Hide toggles both inputs cleanly | Both toggled between `"Show password"` / `"Hide password"` (`pressed`) | **PASS** |
| Farmer empty / weak (`1234`) / mismatch validation | Inline errors for all 3 | All 3 inline alerts displayed accurately | **PASS** |
| Farmer successful password reset | `200 OK`, redirect to `/login` with green success banner | `"Password reset successfully. Please log in with your new password."` | **PASS** |
| Farmer old password rejected & new password accepted | Old fails (`400`); new logs in to `/farmer/dashboard` -> Logout | Verified end-to-end | **PASS** |
| Farmer reused reset link rejected | Re-opening consumed link shows `"Reset link unavailable"` (`400`) | Verified single-use enforcement | **PASS** |
| Consumer successful password reset | `200 OK`, redirect to `/login` with green success banner | Verified end-to-end | **PASS** |
| Consumer old password rejected & new password accepted | Old fails (`400`); new logs in to `/consumer/dashboard` -> Logout | Verified end-to-end | **PASS** |
| Consumer reused reset link rejected | Re-opening consumed link shows `"Reset link unavailable"` (`400`) | Verified single-use enforcement | **PASS** |
| Actual registered-email inbox click in Gmail | Open Mailjet email inside Gmail inbox and click link | Live Mailjet SMTP submission verified (`MAILJET_SEND_COUNT: 1` to configured sender mailbox); **manual Gmail inbox arrival/click check not automated** (no Gmail access) | **NOT TESTED** *(manual inbox check)* |

### Security Tests

| Security Check | Expected Result | Actual Result | Status |
| --- | --- | --- | --- |
| Reset tokens securely generated | Signed `default_token_generator` + base64 UID | Verified in code & tests | **PASS** |
| Reset links expire after **30 minutes** | `PASSWORD_RESET_TIMEOUT == 1800`; 29 min valid, 31 min rejected | **BUG FIXED** (was `3600s`/60 min). Automated time-travel test verified 29 min `200` and 31 min `400`, email says `"valid for 30 minutes"` | **PASS** |
| Used reset link cannot be reused | Token bound to password hash; rejected immediately after reset | Verified in live Chrome (Farmer & Consumer) + automated tests | **PASS** |
| Modified / invalid tokens rejected | `uid=bad&token=bad` -> `400` `"Reset link unavailable"` | Verified in live Chrome + automated tests | **PASS** |
| Cross-account reset blocked | Farmer token paired with Consumer UID rejected (`400`) | Verified in live Chrome + automated test (`Consumer` password unchanged) | **PASS** |
| Anti-enumeration generic responses | Identical message for registered & unregistered emails | Verified in live Chrome + automated test (`0` emails sent for unregistered) | **PASS** |
| Rate limiting on reset requests | `429 Too Many Requests` after threshold (`5/min`) | Verified by `test_password_reset_request_rate_limited` | **PASS** |
| Password hashing | Django PBKDF2 hashing | Verified (`pbkdf2_...`) | **PASS** |
| Existing JWT sessions invalidated after reset | All `OutstandingToken`s blacklisted on confirm | Verified by automated tests (Farmer & Consumer remembered sessions return `401` on refresh) | **PASS** |
| Stateless access token limitation noted | Access token stays valid up to `15 min` until expiry | Documented honestly in Section 5 | **PASS (with limitation noted)** |
| Mailjet credentials never in frontend, logs, or Git | Zero leaks in `frontend/src/**` and tracked Git history | `git grep` exit `1` (0 matches); `Select-String` on `frontend/src/**` 0 matches | **PASS** |
| `backend/.env` and `frontend/.env` gitignored | Ignored by Git | Confirmed via `git check-ignore` | **PASS** |
| Reset URLs use trusted configured `FRONTEND_URL` | Never derived from untrusted `Host` header | Verified in code & `test_cross_account_token_and_host_header_spoofing_blocked` | **PASS** |

### UI & Responsive Tests (Live Google Chrome)

| Check | Viewports | Result | Status |
| --- | --- | --- | --- |
| `/forgot-password` form & confirmation | Desktop `1280x800`, Tablet `768x1024`, Mobile `390x844` | Clean card, single CTA, zero overflow | **PASS** |
| `/reset-password` form & error cards | Desktop `1280x800`, Tablet `768x1024`, Mobile `390x844` | Single eye icon per input, clean spacing, zero overflow | **PASS** |
| `/login` green reset success banner | Desktop `1280x800` | Crisp green banner (`role="status"`) | **PASS** |
| Loading states (`Verifying reset link...`) | Desktop | Clean spinner before form mounts | **PASS** |
| Console & network audit | All flows | Zero uncaught JS/React errors, zero 5xx, zero unexpected 4xx | **PASS** |

---

## 2. Bugs Discovered and Fixed

1. **Password Reset Timeout Was 60 Minutes Instead of 30 Minutes (Medium / Security Config):**
   - **Found:** `PASSWORD_RESET_TIMEOUT` defaulted to `'3600'` seconds (60 minutes) in `backend/config/settings.py` and `backend/.env.example`.
   - **Fix:** Updated default to `'1800'` seconds (30 minutes) in [settings.py](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/config/settings.py) and [backend/.env.example](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/backend/.env.example), restarted live Django server (`TIMEOUT_SECONDS: 1800`), and added `test_reset_link_expires_at_30_minutes_without_waiting`.
   - **Re-Test:** Passed (`29 min` -> `200`, `31 min` -> `400`, email body reads `"valid for 30 minutes"`).
2. **Duplicate Login Link & Stale Console Note on `/forgot-password` Confirmation (Low / UX):**
   - **Found:** Confirmation card rendered both `"Return to Log In"` (primary button) and `"Back to Log In"` (footer link), plus hardcoded text mentioning Django backend console.
   - **Fix:** Hid footer link when `confirmation` is set and updated helper text in [ForgotPasswordPage.jsx](file:///c:/Users/USER/OneDrive/ドキュメント/farmer/Farmer-Marketplace/frontend/src/pages/ForgotPasswordPage.jsx).
   - **Re-Test:** Verified live in Chrome — only `"Return to Log In"` appears, no console text remains.

---

## 3. Backend & Frontend Test Results

| Command | Result |
| --- | --- |
| `manage.py check` | **PASS** — `0 issues (0 silenced)` |
| `manage.py makemigrations --check --dry-run` | **PASS** — `No changes detected` |
| `manage.py migrate --check` | **PASS** — Exit `0` |
| `manage.py test -v 2` (complete regression suite) | **PASS** — **`47/47`** (`49.940s`: 9 Remember Me/Reset + 14 Profile + 21 Auth + 3 Core Health) |
| `npm run build` | **PASS** — `25.89s` (`dist/assets/index-CGVGpbxZ.js`) |

---

## 4. Real Mailjet Email Delivery Confirmation

- **SMTP Server Submission (Live):** Executed `django.core.mail.send_mail(..., fail_silently=False)` against live `in-v3.mailjet.com:587` (TLS) using the configured Mailjet sender (`farmai8016@gmail.com`). Result: **`MAILJET_SEND_COUNT: 1`** (accepted cleanly by Mailjet SMTP with zero errors, no real reset token included).
- **Gmail Inbox Arrival (Manual Step):** Because this environment has no access to Gmail, **visual inbox arrival and clicking the emailed link** are explicitly marked **`NOT TESTED`**. Please check `farmai8016@gmail.com` (Inbox / Spam) for `"Farmer Marketplace QA — Mailjet Delivery Verification"`, and optionally run one live `/forgot-password` test with your registered account email.

---

## 5. Remaining Security Risks & Notes

1. **Rotate Shared Mailjet Credentials:** Because the Mailjet API Key and Secret Key were previously pasted in chat, regenerate them in your Mailjet dashboard and update only your local gitignored `backend/.env`.
2. **Stateless Access Token Window (`15 min`):** After password reset, all refresh tokens are blacklisted immediately (cannot refresh), while any already-issued access token remains valid until its `15 min` expiry.
3. **Minor Accessibility Hint:** Chrome logs a verbose hint on `/reset-password` suggesting an optional hidden username field for password managers (non-blocking).
4. **Cleanup Confirmed:** Both temporary fictional QA accounts (`fpqa.farmer@example.com`, `fpqa.consumer@example.com`) were deleted; `2` pre-existing accounts remain untouched.

---

## 6. Screenshot Evidence

Saved under `C:\Users\USER\.gemini\antigravity\brain\7756d706-ddb0-41f6-931e-3b18d0e4bb0a\.system_generated\steps\`:
- `/forgot-password` confirmation: Desktop `steps\58\media_0.png`, Tablet `steps\65\media_0.png`, Mobile `steps\90\media_0.png`
- `/forgot-password` form: Mobile `steps\73\media_0.png`
- `/reset-password` form: Desktop `steps\122\media_0.png`, Tablet `steps\133\media_0.png`, Mobile `steps\138\media_0.png`
- `/login` green reset success banner: Desktop `steps\177\media_0.png`

---

## 7. Final Readiness Status

**FORGOT PASSWORD VERIFIED & READY** *(pending your 1-time visual check of the Mailjet email arriving in `farmai8016@gmail.com`, and recommended rotation of the chat-shared Mailjet keys before production).*
