import {
  AlertCircle,
  Database,
  Globe,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import StatusCard from '../components/StatusCard';
import { useHealthCheck } from '../hooks/useHealthCheck';
import { DISPLAY_API_BASE_URL, APP_INFO, STATUS } from '../utils/constants';

export default function HomePage() {
  const {
    backendStatus,
    databaseStatus,
    message,
    error,
    statusCode,
    lastChecked,
    loading,
    refresh,
  } = useHealthCheck();

  const allConnected =
    backendStatus === STATUS.CONNECTED && databaseStatus === STATUS.CONNECTED;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Hero Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-farm-900 via-farm-800 to-farm-700 p-6 text-white shadow-lg sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-farm-50 backdrop-blur-sm">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Setup Verification Dashboard
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-4xl">
          {APP_INFO.title}
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-farm-100 sm:text-base">
          {APP_INFO.tagline} This Phase 1 screen verifies connectivity across
          the React frontend, Django REST API, and PostgreSQL database.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-farm-900 shadow-sm transition hover:bg-farm-50 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-farm-800 disabled:cursor-not-allowed disabled:opacity-70"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {loading ? 'Checking Connections...' : 'Re-check Status'}
          </button>

          {lastChecked && (
            <span className="text-xs text-farm-100/90">
              Last checked: {lastChecked.toLocaleTimeString()}
            </span>
          )}
        </div>
      </section>

      {/* Connection Status Grid */}
      <section className="mt-8" aria-label="System connection status">
        <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">
              Service Health Overview
            </h2>
            <p className="text-sm text-stone-500">
              Real-time status checks performed via Axios against{' '}
              <code className="rounded bg-stone-200/70 px-1.5 py-0.5 font-mono text-xs text-stone-800">
                {DISPLAY_API_BASE_URL}/api/health/
              </code>
            </p>
          </div>

          <span
            className={
              loading
                ? 'badge-warning'
                : allConnected
                ? 'badge-success'
                : 'badge-error'
            }
          >
            {loading
              ? 'Verifying stack...'
              : allConnected
              ? 'All systems operational'
              : 'Attention required'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatusCard
            title="Frontend"
            subtitle="React + Vite + Tailwind CSS"
            status={STATUS.CONNECTED}
            statusLabel="Active"
            icon={Globe}
            description="The React client is running, styled with Tailwind CSS, and ready to communicate with the API server."
          />

          <StatusCard
            title="Backend API"
            subtitle="Django + REST Framework"
            status={backendStatus}
            icon={Server}
            description={
              backendStatus === STATUS.CONNECTED
                ? `Connected to Django API${
                    statusCode ? ` (HTTP ${statusCode})` : ''
                  }. CORS headers are accepted.`
                : backendStatus === STATUS.CHECKING
                ? 'Sending health request to the Django server...'
                : 'Unable to reach the Django API. Make sure the backend server is running.'
            }
          />

          <StatusCard
            title="Database"
            subtitle="PostgreSQL"
            status={databaseStatus}
            icon={Database}
            description={
              databaseStatus === STATUS.CONNECTED
                ? 'Live PostgreSQL connection verified via the Django backend health endpoint.'
                : databaseStatus === STATUS.CHECKING
                ? 'Waiting for backend database verification...'
                : 'Database connection is not active. Verify PostgreSQL service and backend .env credentials.'
            }
          />
        </div>
      </section>

      {/* Live API Response / Error Details */}
      <section className="surface-card mt-6 p-5 sm:p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
          Health Endpoint Diagnostics
        </h3>

        <p className="mt-2 text-sm text-stone-800">{message}</p>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-medium">Connection issue detected</p>
              <p className="mt-0.5 text-red-700">{error}</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
