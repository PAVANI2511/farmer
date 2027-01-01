import { Leaf, ShieldCheck, Sprout, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import LanguageSelector from '../components/LanguageSelector';
import { useLanguage } from '../context/LanguageContext';

export default function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}) {
  const { t } = useLanguage();
  return (
    <div className="grid min-h-screen grid-cols-1 bg-cream-50 lg:grid-cols-12">
      {/* Left Decorative Agricultural Panel */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-farm-950 via-farm-900 to-farm-700 p-10 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between xl:p-12">
        {/* Decorative layered SVG farm landscape (no external image URL dependency) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 600 400"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-72 w-full opacity-35"
        >
          <circle cx="485" cy="95" r="56" fill="#fef08a" opacity="0.32" />
          <path
            d="M0 245 Q150 185 300 230 T600 205 L600 400 L0 400 Z"
            fill="#15803d"
          />
          <path
            d="M0 285 Q180 235 340 278 T600 250 L600 400 L0 400 Z"
            fill="#166534"
          />
          <path
            d="M0 325 Q140 295 310 330 T600 305 L600 400 L0 400 Z"
            fill="#052e16"
          />
        </svg>

        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-3 text-white">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
              <Sprout className="h-6 w-6 text-farm-200" aria-hidden="true" />
            </span>
            <div className="leading-tight">
              <p className="text-base font-bold tracking-tight">
                {t('brand.title')}
              </p>
              <p className="text-xs text-farm-200">
                {t('brand.tagline')}
              </p>
            </div>
          </Link>

          <div className="mt-14 max-w-md">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-farm-100 ring-1 ring-white/20">
              <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
              {t('auth.asideBadge')}
            </p>
            <h2 className="mt-5 text-3xl font-bold leading-tight tracking-tight xl:text-4xl">
              {t('auth.asideTitle')}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-farm-100/90">
              {t('auth.asideDesc')}
            </p>
          </div>
        </div>

        <ul className="relative z-10 space-y-3 text-sm text-farm-50">
          <li className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
              <ShieldCheck className="h-4 w-4 text-farm-200" aria-hidden="true" />
            </span>
            <span>{t('auth.asideBullet1')}</span>
          </li>
          <li className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
              <Users className="h-4 w-4 text-farm-200" aria-hidden="true" />
            </span>
            <span>{t('auth.asideBullet2')}</span>
          </li>
        </ul>
      </aside>

      {/* Right Authentication Form Panel */}
      <main className="flex flex-col justify-between px-4 py-8 sm:px-8 lg:col-span-7 lg:px-14 lg:py-10">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-farm-900 lg:invisible"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-farm-700 text-white shadow-sm">
              <Sprout className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-sm font-bold tracking-tight">
              {t('brand.title')}
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <LanguageSelector variant="compact" />
            <Link
              to="/system-status"
              className="hidden text-xs font-medium text-stone-500 transition hover:text-farm-700 sm:inline"
            >
              {t('nav.systemStatus')}
            </Link>
          </div>
        </div>

        <div className="mx-auto my-8 w-full max-w-md">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-2 text-sm leading-relaxed text-stone-600">
                {subtitle}
              </p>
            )}
          </div>

          <div className="surface-card border-stone-200/90 p-6 shadow-md shadow-stone-200/50 sm:p-8">
            {children}
          </div>

          {footer && <div className="mt-6 text-center text-sm text-stone-600">{footer}</div>}
        </div>

        <p className="text-center text-xs text-stone-400">
          {t('brand.fullTitle')}
        </p>
      </main>
    </div>
  );
}
