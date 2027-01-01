import { ArrowRight, Leaf, ShieldCheck, ShoppingBasket, Tractor } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { getDashboardPathForRole } from '../utils/constants';

export default function LandingPage() {
  const { user, isAuthenticated, loading } = useAuth();
  const { t } = useLanguage();

  if (loading) {
    return <LoadingSpinner fullScreen label={t('common.loading')} />;
  }

  if (isAuthenticated) {
    return <Navigate to={getDashboardPathForRole(user?.role)} replace />;
  }

  return (
    <div className="bg-cream-50">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-farm-950 via-farm-800 to-farm-700 p-7 text-white shadow-xl sm:p-12">
          <svg
            aria-hidden="true"
            viewBox="0 0 800 220"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-40 w-full opacity-25"
          >
            <path d="M0 130 Q200 60 400 115 T800 85 L800 220 L0 220 Z" fill="#4ade80" />
            <path d="M0 165 Q240 110 480 155 T800 135 L800 220 L0 220 Z" fill="#052e16" />
          </svg>

          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-farm-50 backdrop-blur-sm">
              <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
              {t('brand.phaseBadge')}
            </span>

            <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-5xl">
              {t('brand.fullTitle')}
            </h1>

            <p className="mt-4 text-sm leading-relaxed text-farm-100 sm:text-base">
              {t('landing.heroSubtitle')}
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-farm-900 shadow-sm transition hover:bg-farm-50"
              >
                {t('landing.ctaRegister')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                {t('landing.ctaLogin')}
              </Link>
            </div>
          </div>
        </section>

        <section className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          <article className="surface-card border-farm-100 p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-farm-100 text-farm-700">
              <Tractor className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-stone-900">
              {t('landing.farmerTitle')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              {t('landing.farmerDesc')}
            </p>
          </article>

          <article className="surface-card border-farm-100 p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-earth-100 text-earth-800">
              <ShoppingBasket className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-stone-900">
              {t('landing.consumerTitle')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              {t('landing.consumerDesc')}
            </p>
          </article>

          <article className="surface-card border-farm-100 p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-farm-100 text-farm-700">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-stone-900">
              {t('landing.secureTitle')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              {t('landing.secureDesc')}
            </p>
          </article>
        </section>

        <div className="mt-8 text-center">
          <Link
            to="/system-status"
            className="text-xs font-medium text-stone-500 underline underline-offset-4 transition hover:text-farm-700"
          >
            {t('landing.diagnosticsLink')}
          </Link>
        </div>
      </div>
    </div>
  );
}
