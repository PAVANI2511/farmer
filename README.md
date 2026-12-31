# AI-Powered Multilingual Farmer-to-Consumer Marketplace

A final-year B.Tech full-stack web application designed to connect farmers directly with consumers without intermediaries, progressively enhanced with multilingual AI communication, live video interaction, and fraud-detection capabilities.

> **Current Milestone:** Phase 3 — Farmer & Consumer Profile Management (Verified)

---

## Project Overview

Small and marginal farmers often lose a significant share of their earnings to intermediaries, while consumers face inflated prices and limited transparency about produce origin. This marketplace provides a direct, responsive, role-protected digital platform built with **React**, **Django REST Framework**, and **PostgreSQL 17**, with multilingual preferences prepared for upcoming **Sarvam AI** integration.

---

## Features

### Implemented Features

**Phase 1 — Project Setup**
- Modular project structure (`frontend/`, `backend/`, `ml_models/`, `datasets/`, `tests/`, `documentation/`)
- React 19 + Vite + Tailwind CSS v4 frontend with React Router DOM, Axios, and Lucide React
- Django 6.1 + Django REST Framework backend (`config` project with `core` app)
- Live PostgreSQL 17 health check endpoint (`GET /api/health/`) and diagnostics page (`/system-status`)

**Phase 2 — Authentication & User Management**
- Django `accounts` app extending `auth.User` via `UserProfile` (`OneToOneField`, preserving `AUTH_USER_MODEL`)
- Public registration restricted strictly to `FARMER` and `CONSUMER` roles (admin/staff escalation blocked)
- Atomic registration with validation for full name, case-insensitive unique email, 10-digit Indian mobile number (`^[6-9]\d{9}$`, unique), Django password validators, and password confirmation
- Case-insensitive email + password login using Django's built-in PBKDF2 hashing and `authenticate()`
- Short-lived JWT access tokens (`15 min`) stored **in memory only** on the frontend
- Rotated, blacklisted JWT refresh tokens (`7 days`) stored in **HttpOnly cookies** (`SameSite=Lax`, `Path=/api/auth/`)
- CSRF protection on cookie-authenticated refresh and logout endpoints (`GET /api/auth/csrf/` + `X-CSRFToken`)
- Scoped DRF rate throttling on authentication endpoints
- Axios interceptors with single-flight refresh queuing and stale Bearer header defense
- Role-protected dashboards (`/farmer/dashboard`, `/consumer/dashboard`) backed by server-side RBAC, plus `/unauthorized`

**Phase 3 — Farmer & Consumer Profile Management**
- Separate `FarmerProfile` and `ConsumerProfile` models linked `OneToOne` to `auth.User` (no duplicate user/auth tables)
- **Farmer Profile (`/farmer/profile`):** Personal info, farm info (name, type, size > 0, unit Acres/Hectares, experience >= 0, primary crops, method Organic/Conventional/Mixed, optional description), and farm location (village, mandal/taluk, district, state, 6-digit PIN, country default `India`)
- **Consumer Profile (`/consumer/profile`):** Personal info, delivery address (house number, street/area, optional landmark, village/city, optional mandal/taluk, district, state, 6-digit PIN, country default `India`), and optional preferences (product categories, organic preference)
- **Profile Picture Management:** Upload, preview, replace, and delete with **Pillow** real-image verification (JPG, JPEG, PNG, WebP; max 5 MB), UUID-generated filenames, and automatic old-file cleanup
- **Multilingual Preference:** Stores any of 13 Indian language preferences (`en`, `te`, `hi`, `ta`, `kn`, `ml`, `mr`, `bn`, `gu`, `pa`, `or`, `as`, `ur`; default `en`) prepared for future Sarvam AI translation
- **Dynamic Profile Completion:** Backend-calculated progress bar and missing required field chips on dashboards and profile pages (16 required fields for Farmers, 10 for Consumers; optional fields never block 100%)
- View/Edit modes, unsaved-changes confirmation, synchronous double-submit protection, and `My Profile` navigation

### Planned Features (Future Phases — Not Yet Implemented)
- Agricultural product listings, search, and filtering
- Orders management and checkout
- Online payments
- Price negotiation
- Sarvam AI language translation (only language preferences are stored currently)
- Indian-language speech recognition (STT) and text-to-speech (TTS)
- WebRTC video calling with live translated subtitles
- AI/ML-based fraudulent profile detection
- Admin dashboard

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, Vite 6, JavaScript, Tailwind CSS v4 (`@tailwindcss/vite`), React Router DOM, Axios, Lucide React |
| Backend | Python 3.14, Django 6.1, Django REST Framework, `djangorestframework-simplejwt`, `django-cors-headers`, `python-dotenv`, `psycopg[binary]`, `Pillow` |
| Database | PostgreSQL 17 (`farmer_marketplace_db`) |
| Environment | Windows 11, PowerShell, Git |

---

## Project Folder Structure

```text
Farmer-Marketplace/
├── frontend/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/      # Navbar, Footer, StatusCard, FormInput, FormSelect,
│   │   │                    # FormTextarea, PasswordInput, LoginForm, RegistrationForm,
│   │   │                    # LoadingSpinner, ProfileCompletionCard, ProfilePhotoUploader,
│   │   │                    # ProtectedRoute, RoleProtectedRoute
│   │   ├── context/         # AuthContext (in-memory access token + user state)
│   │   ├── hooks/           # useHealthCheck
│   │   ├── layouts/         # MainLayout, AuthLayout
│   │   ├── pages/           # LandingPage, LoginPage, RegisterPage,
│   │   │                    # FarmerDashboardPage, FarmerProfilePage,
│   │   │                    # ConsumerDashboardPage, ConsumerProfilePage,
│   │   │                    # UnauthorizedPage, HomePage (/system-status)
│   │   ├── services/        # api.js, authService.js, profileService.js, healthService.js
│   │   ├── utils/           # constants.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js       # Same-origin /api and /media proxies for local dev
├── backend/
│   ├── config/              # settings.py, urls.py, wsgi.py, asgi.py
│   ├── core/                # /api/health/ & tests
│   ├── accounts/            # UserProfile, FarmerProfile, ConsumerProfile,
│   │                        # JWT auth APIs, profile APIs, validators, storage,
│   │                        # completion logic & comprehensive tests
│   ├── .env.example
│   ├── manage.py
│   └── requirements.txt
├── ml_models/
├── datasets/
├── tests/
├── documentation/
├── .gitignore
├── PHASE_2_VERIFICATION_REPORT.md
├── PHASE_3_VERIFICATION_REPORT.md
└── README.md
```

---

## Prerequisites

- **Python** 3.11+ (verified with 3.14.4)
- **Node.js** 18+ LTS & npm
- **PostgreSQL** 15+ (verified with PostgreSQL 17)
- **Git**

---

## Installation Instructions

### 1. Clone the Repository
```powershell
git clone https://github.com/PAVANI2511/farmer.git
cd farmer
```

### 2. Backend Setup (PowerShell)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Generate a strong Django secret key and set it in `backend/.env`:
```powershell
python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
```

Create the PostgreSQL database `farmer_marketplace_db` (via pgAdmin 4 or `psql`), configure `DB_PASSWORD` in `backend/.env`, and run migrations:
```powershell
python manage.py migrate
```

### 3. Frontend Setup (PowerShell)
```powershell
cd ..\frontend
npm install
Copy-Item .env.example .env
```

---

## Environment Variable Setup

### Backend (`backend/.env.example`)
Replace placeholders in your local `backend/.env` (never commit `.env`):

```env
DJANGO_SECRET_KEY=replace-with-a-strong-random-secret-key
DEBUG=True
ALLOWED_HOSTS=127.0.0.1,localhost

DB_NAME=farmer_marketplace_db
DB_USER=postgres
DB_PASSWORD=replace-with-your-postgres-password
DB_HOST=localhost
DB_PORT=5432

CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
CSRF_TRUSTED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

JWT_ACCESS_TOKEN_MINUTES=15
JWT_REFRESH_TOKEN_DAYS=7
JWT_COOKIE_NAME=refresh_token
JWT_COOKIE_SECURE=False
JWT_COOKIE_SAMESITE=Lax
CSRF_COOKIE_SECURE=False
CSRF_COOKIE_SAMESITE=Lax
SESSION_COOKIE_SECURE=False
SECURE_SSL_REDIRECT=False

THROTTLE_AUTH_LOGIN=10/min
THROTTLE_AUTH_REGISTER=5/min
THROTTLE_AUTH_REFRESH=30/min
THROTTLE_AUTH_LOGOUT=20/min
```

### Frontend (`frontend/.env.example`)
```env
# Leave empty during local development to use the same-origin Vite /api and /media proxies
VITE_API_BASE_URL=
```

> **Local Dev Tip:** Leaving `VITE_API_BASE_URL` empty routes `/api` and `/media` through Vite's proxy (`frontend/vite.config.js` -> `http://127.0.0.1:8000`) so HttpOnly `SameSite=Lax` refresh cookies, CSRF cookies, and uploaded profile pictures remain same-origin on `http://localhost:5173`. In production, serve over HTTPS with all `*_SECURE=True` flags and `SECURE_SSL_REDIRECT=True`.

---

## How to Run the Application

Open **two PowerShell terminals**:

**Terminal 1 — Django Backend (`http://127.0.0.1:8000`):**
```powershell
cd backend
.\venv\Scripts\Activate.ps1
python manage.py runserver
```

**Terminal 2 — React Frontend (`http://localhost:5173`):**
```powershell
cd frontend
npm run dev
```

### Key Frontend Routes
| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Landing page (redirects if signed in) |
| `/login` | Public | Login page |
| `/register` | Public | Registration page (Farmer / Consumer) |
| `/farmer/dashboard` | `FARMER` | Farmer dashboard & profile completion |
| `/farmer/profile` | `FARMER` | Farmer profile view/edit & photo upload |
| `/consumer/dashboard` | `CONSUMER` | Consumer dashboard & profile completion |
| `/consumer/profile` | `CONSUMER` | Consumer profile view/edit & photo upload |
| `/unauthorized` | Public | Role mismatch access denied page |
| `/system-status` | Public | Live stack health diagnostics |

---

## API Endpoints

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health/` | Public | Live PostgreSQL health check |
| `GET` | `/api/auth/csrf/` | Public | Issues CSRF cookie and returns token |
| `POST` | `/api/auth/register/` | Public (throttled) | Registers `FARMER` or `CONSUMER` |
| `POST` | `/api/auth/login/` | Public (throttled) | Email + password login |
| `POST` | `/api/auth/token/refresh/` | Cookie + CSRF | Rotates refresh token & issues new access token |
| `POST` | `/api/auth/logout/` | Cookie + CSRF | Blacklists refresh token & clears cookie |
| `GET` | `/api/auth/me/` | `Bearer` | Returns authenticated user summary |
| `GET/PATCH` | `/api/profile/` | `Bearer` | Shared personal profile |
| `POST/DELETE` | `/api/profile/photo/` | `Bearer` | Upload/replace or delete profile photo |
| `GET` | `/api/profile/completion/` | `Bearer` | Dynamic backend completion percentage |
| `GET/PATCH` | `/api/profile/farmer/` | `Bearer` (`FARMER`) | Farmer personal, farm, and location data |
| `GET/PATCH` | `/api/profile/consumer/` | `Bearer` (`CONSUMER`) | Consumer personal, address, and preference data |

---

## Testing & Verification

```powershell
# Backend checks & automated tests (38 tests across core, auth, and profiles)
cd backend
.\venv\Scripts\python.exe manage.py check
.\venv\Scripts\python.exe manage.py test -v 2

# Frontend production build
cd ..\frontend
npm run build
```

See [PHASE_2_VERIFICATION_REPORT.md](PHASE_2_VERIFICATION_REPORT.md) and [PHASE_3_VERIFICATION_REPORT.md](PHASE_3_VERIFICATION_REPORT.md) for full verification results.
