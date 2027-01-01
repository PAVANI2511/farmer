import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ClipboardList,
  Globe2,
  Handshake,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  ShoppingBasket,
  Store,
  UserCircle2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import ProfileCompletionCard from '../components/ProfileCompletionCard';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { verifyConsumerAccess } from '../services/authService';
import { fetchMarketplaceProducts } from '../services/marketplaceService';
import { fetchConsumerProfile } from '../services/profileService';

const PLACEHOLDER_MODULES = [];

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'C';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ConsumerDashboardPage() {
  const { user, logout, updateUserSummary } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [accessStatus, setAccessStatus] = useState('verifying');
  const [profileData, setProfileData] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [marketCount, setMarketCount] = useState(null);

  useEffect(() => {
    let active = true;
    verifyConsumerAccess()
      .then(() => {
        if (active) setAccessStatus('verified');
      })
      .catch(() => {
        if (active) setAccessStatus('error');
      });

    fetchConsumerProfile()
      .then((data) => {
        if (!active) return;
        setProfileData(data);
        updateUserSummary(data.user);
      })
      .catch(() => {
        // Non-blocking on dashboard
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    fetchMarketplaceProducts({ page: 1, page_size: 1 })
      .then((data) => {
        if (active) setMarketCount(data?.count ?? 0);
      })
      .catch(() => {
        // Non-blocking on dashboard
      });

    return () => {
      active = false;
    };
  }, [updateUserSummary]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const displayUser = profileData?.user || user;
  const consumer = profileData?.consumer_profile;
  const completion = profileData?.completion;
  const isComplete = Boolean(completion?.is_complete);
  const addressParts = [];
  for (const part of [consumer?.village_city, consumer?.district, consumer?.state]) {
    if (part && !addressParts.some((p) => p.toLowerCase() === part.toLowerCase())) {
      addressParts.push(part);
    }
  }
  const addressText = addressParts.join(', ');

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <section className="rounded-3xl bg-gradient-to-br from-earth-800 via-farm-900 to-farm-700 p-6 text-white shadow-lg sm:p-9">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div className="flex items-start gap-4">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-white/30 bg-white/15">
              {displayUser?.profile_photo_url ? (
                <img
                  src={displayUser.profile_photo_url}
                  alt={displayUser.full_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xl font-bold text-white">
                  {getInitials(displayUser?.full_name)}
                </div>
              )}
            </div>

            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-farm-50">
                <ShoppingBasket className="h-3.5 w-3.5" aria-hidden="true" />
                {t('dash.roleConsumer')}
              </span>
              <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                {t('dash.welcome', { name: displayUser?.full_name || '' })}
              </h1>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-farm-100/95">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  {displayUser?.email}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  +91 {displayUser?.mobile_number}
                </span>
                {displayUser?.preferred_language_label && (
                  <span className="inline-flex items-center gap-1.5">
                    <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {displayUser.preferred_language_label}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-farm-900 shadow-sm transition hover:bg-farm-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {t('nav.logout')}
          </button>
        </div>

        <div className="mt-5 flex items-center gap-2 text-xs text-farm-100">
          <ShieldCheck className="h-4 w-4 text-farm-200" aria-hidden="true" />
          <span>
            {accessStatus === 'verified'
              ? t('dash.consumerVerified')
              : accessStatus === 'error'
              ? t('dash.roleError')
              : t('dash.verifyingRole')}
          </span>
        </div>
      </section>

      {/* Profile Summary & Completion */}
      <section className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {profileLoading ? (
            <div
              role="status"
              aria-label="Loading profile completion"
              className="surface-card animate-pulse p-5"
            >
              <div className="h-5 w-48 rounded bg-stone-200" />
              <div className="mt-2 h-3.5 w-72 max-w-full rounded bg-stone-100" />
              <div className="mt-4 h-2.5 w-full rounded-full bg-stone-200" />
            </div>
          ) : (
            <ProfileCompletionCard
              completion={completion}
              compact
              action={
                <div className="flex flex-wrap gap-2">
                  {!isComplete && (
                    <Link
                      to="/consumer/profile?edit=true"
                      className="btn-primary px-3.5 py-2 text-xs sm:text-sm"
                    >
                      {t('dash.completeProfile')}
                    </Link>
                  )}
                  <Link
                    to="/consumer/profile"
                    className="btn-secondary px-3.5 py-2 text-xs sm:text-sm"
                  >
                    {t('dash.viewProfile')}
                  </Link>
                </div>
              }
            />
          )}
        </div>

        <article className="surface-card flex flex-col justify-between p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900 sm:text-base">
                <UserCircle2 className="h-4.5 w-4.5 text-farm-700" aria-hidden="true" />
                {t('dash.deliverySummary')}
              </h2>
              <Link
                to="/consumer/profile?edit=true"
                className="inline-flex items-center gap-1 text-xs font-semibold text-farm-700 hover:text-farm-800 hover:underline"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                {t('dash.editProfile')}
              </Link>
            </div>

            {profileLoading ? (
              <div className="mt-3 animate-pulse space-y-2.5">
                <div className="h-4 w-44 rounded bg-stone-200" />
                <div className="h-4 w-32 rounded bg-stone-100" />
                <div className="h-4 w-40 rounded bg-stone-100" />
              </div>
            ) : (
              <div className="mt-3 space-y-2 text-sm text-stone-700">
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                  <span>{addressText || 'Delivery address not added yet'}</span>
                </p>
                <p>
                  <span className="font-medium text-stone-500">Organic preference:</span>{' '}
                  {consumer?.organic_preference ? 'Yes' : 'Open to all'}
                </p>
                <p>
                  <span className="font-medium text-stone-500">Categories:</span>{' '}
                  {consumer?.preferred_categories?.length
                    ? `${consumer.preferred_categories.length} selected`
                    : 'None selected'}
                </p>
              </div>
            )}
          </div>
        </article>
      </section>

      <section className="mt-8" aria-label="Consumer marketplace and upcoming modules">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">
              Marketplace &amp; Modules
            </h2>
            <p className="text-sm text-stone-500">
              Browse live farm produce, negotiate prices, and track your orders.
            </p>
          </div>
          <span className="badge-success">Live</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <article className="surface-card flex flex-col justify-between border-farm-200 bg-white p-5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-farm-100 text-farm-700">
                  <Store className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="badge-success">
                  {marketCount === null
                    ? 'Loading...'
                    : `${marketCount} ${marketCount === 1 ? 'Product' : 'Products'} Available`}
                </span>
              </div>
              <h3 className="mt-4 text-base font-semibold text-stone-900">
                {t('nav.marketplace')}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                Browse seasonal vegetables, fruits, grains, spices, and organic
                produce directly from verified farmers.
              </p>
            </div>
            <div className="mt-5">
              <Link to="/consumer/marketplace" className="btn-primary">
                {t('dash.browseMarketplace')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </article>

          <article className="surface-card flex flex-col justify-between border-farm-200 bg-white p-5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-farm-100 text-farm-700">
                  <Handshake className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="badge-success">Live</span>
              </div>
              <h3 className="mt-4 text-base font-semibold text-stone-900">
                {t('nav.myNegotiations')}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                Submit price offers, review farmer counteroffers, and track agreed deals.
              </p>
            </div>
            <div className="mt-5">
              <Link to="/consumer/negotiations" className="btn-secondary">
                {t('dash.viewNegotiations')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </article>

          <article className="surface-card flex flex-col justify-between border-farm-200 bg-white p-5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-farm-100 text-farm-700">
                  <ClipboardList className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="badge-success">Live</span>
              </div>
              <h3 className="mt-4 text-base font-semibold text-stone-900">
                {t('nav.myOrders')}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                Track active purchases, delivery progress, confirmations, and past order history.
              </p>
            </div>
            <div className="mt-5">
              <Link to="/consumer/orders" className="btn-primary">
                {t('dash.viewOrders')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </article>

          {PLACEHOLDER_MODULES.map(({ title, description, phase, Icon }) => (
            <article
              key={title}
              className="surface-card flex flex-col justify-between border-dashed border-stone-300 bg-white/90 p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-earth-100 text-earth-800">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="badge-neutral">Planned</span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-stone-900">
                  {title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                  {description}
                </p>
              </div>
              <p className="mt-4 text-xs font-medium text-stone-500">{phase}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
