import { useEffect, useState } from 'react';
import {
  ClipboardList,
  Globe2,
  LogOut,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Tractor,
  UserCircle2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import ProfileCompletionCard from '../components/ProfileCompletionCard';
import { useAuth } from '../context/AuthContext';
import { verifyFarmerAccess } from '../services/authService';
import { fetchFarmerProductSummary } from '../services/productService';
import { fetchFarmerProfile } from '../services/profileService';

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'F';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function FarmerDashboardPage() {
  const { user, logout, updateUserSummary } = useAuth();
  const navigate = useNavigate();
  const [accessStatus, setAccessStatus] = useState('verifying');
  const [profileData, setProfileData] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [productStats, setProductStats] = useState(null);

  useEffect(() => {
    let active = true;
    verifyFarmerAccess()
      .then(() => {
        if (active) setAccessStatus('verified');
      })
      .catch(() => {
        if (active) setAccessStatus('error');
      });

    fetchFarmerProfile()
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

    fetchFarmerProductSummary()
      .then((data) => {
        if (active) setProductStats(data.stats);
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
  const farm = profileData?.farmer_profile;
  const completion = profileData?.completion;
  const isComplete = Boolean(completion?.is_complete);
  const locationParts = [];
  for (const part of [farm?.village, farm?.district, farm?.state]) {
    if (part && !locationParts.some((p) => p.toLowerCase() === part.toLowerCase())) {
      locationParts.push(part);
    }
  }
  const locationText = locationParts.join(', ');

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <section className="rounded-3xl bg-gradient-to-br from-farm-900 via-farm-800 to-farm-700 p-6 text-white shadow-lg sm:p-9">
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
                <Tractor className="h-3.5 w-3.5" aria-hidden="true" />
                Role: Farmer
              </span>
              <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                Welcome, {displayUser?.full_name}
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
            Logout
          </button>
        </div>

        <div className="mt-5 flex items-center gap-2 text-xs text-farm-100">
          <ShieldCheck className="h-4 w-4 text-farm-200" aria-hidden="true" />
          <span>
            {accessStatus === 'verified'
              ? 'Backend FARMER role permission verified.'
              : accessStatus === 'error'
              ? 'Could not confirm backend role status.'
              : 'Verifying backend FARMER permissions...'}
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
                    <Link to="/farmer/profile?edit=true" className="btn-primary px-3.5 py-2 text-xs sm:text-sm">
                      Complete Profile
                    </Link>
                  )}
                  <Link to="/farmer/profile" className="btn-secondary px-3.5 py-2 text-xs sm:text-sm">
                    View Profile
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
                Farm Summary
              </h2>
              <Link
                to="/farmer/profile?edit=true"
                className="inline-flex items-center gap-1 text-xs font-semibold text-farm-700 hover:text-farm-800 hover:underline"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit Profile
              </Link>
            </div>

            {profileLoading ? (
              <div className="mt-3 animate-pulse space-y-2.5">
                <div className="h-4 w-44 rounded bg-stone-200" />
                <div className="h-4 w-32 rounded bg-stone-100" />
                <div className="h-4 w-52 rounded bg-stone-100" />
              </div>
            ) : (
              <div className="mt-3 space-y-2 text-sm text-stone-700">
                <p>
                  <span className="font-medium text-stone-500">Farm:</span>{' '}
                  {farm?.farm_name || 'Not added yet'}
                </p>
                <p>
                  <span className="font-medium text-stone-500">Method:</span>{' '}
                  {farm?.farming_method_label || 'Not selected'}
                </p>
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                  <span>{locationText || 'Location not added yet'}</span>
                </p>
              </div>
            )}
          </div>
        </article>
      </section>

      <section className="mt-8" aria-label="Farmer workspace modules">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">
              Marketplace Modules
            </h2>
            <p className="text-sm text-stone-500">
              Manage your active listings and prepare for upcoming order tools.
            </p>
          </div>
          <span className="badge-success">Phase 4 Active</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Active Phase 4 Product Listings Card */}
          <article className="surface-card flex flex-col justify-between border-farm-200 p-5">
            <div>
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-farm-100 text-farm-700">
                  <Package className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="badge-success">Active</span>
              </div>
              <h3 className="mt-4 text-base font-semibold text-stone-900">
                Product Listings
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                Add fresh crops, manage pricing, update stock quantities, and
                activate or deactivate your listings.
              </p>

              {productStats && (
                <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold text-stone-700">
                  <span className="rounded-lg bg-stone-100 px-2.5 py-1">
                    Total: {productStats.total_products}
                  </span>
                  <span className="rounded-lg bg-farm-50 px-2.5 py-1 text-farm-800">
                    Active: {productStats.active_products}
                  </span>
                  {productStats.out_of_stock_products > 0 && (
                    <span className="rounded-lg bg-red-50 px-2.5 py-1 text-red-700">
                      Out of stock: {productStats.out_of_stock_products}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/farmer/products" className="btn-secondary px-3.5 py-2 text-xs sm:text-sm">
                Manage Products
              </Link>
              <Link to="/farmer/products/new" className="btn-primary px-3.5 py-2 text-xs sm:text-sm">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Product
              </Link>
            </div>
          </article>

          {/* Planned Orders Module */}
          <article className="surface-card flex flex-col justify-between border-dashed border-stone-300 bg-white/90 p-5">
            <div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100 text-stone-600">
                <ClipboardList className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-stone-900">
                Orders Management
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                Track incoming consumer orders, fulfillment progress, and payouts.
              </p>
            </div>
            <p className="mt-4 text-xs font-medium text-stone-500">
              Planned for upcoming phase
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
