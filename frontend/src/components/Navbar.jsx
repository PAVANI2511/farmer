import { ClipboardList, Handshake, LogOut, Package, ShoppingBag, Sprout, Store, UserCircle2 } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import LanguageSelector from './LanguageSelector';
import NotificationBell from './NotificationBell';
import {
  getDashboardPathForRole,
  getProfilePathForRole,
} from '../utils/constants';

export default function Navbar() {
  const { user, isAuthenticated, loading, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const profilePath = getProfilePathForRole(user?.role);
  const isProductsActive = location.pathname.startsWith('/farmer/products');
  const isMarketplaceActive = location.pathname.startsWith('/consumer/marketplace');
  const isFarmerNegActive = location.pathname.startsWith('/farmer/negotiations');
  const isConsumerNegActive = location.pathname.startsWith('/consumer/negotiations');
  const isFarmerOrdActive = location.pathname.startsWith('/farmer/orders');
  const isConsumerOrdActive = location.pathname.startsWith('/consumer/orders');
  const isProfileActive = location.pathname === profilePath;

  const navBtnClass = (active) =>
    active
      ? 'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-farm-700 bg-farm-700 px-2 py-1.5 text-xs font-semibold text-white shadow-sm transition sm:px-3 sm:py-2 sm:text-sm'
      : 'btn-secondary whitespace-nowrap px-2 py-1.5 text-xs sm:px-3 sm:py-2 sm:text-sm';

  return (
    <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-6 sm:py-3.5">
        <Link
          to={isAuthenticated ? getDashboardPathForRole(user?.role) : '/'}
          className="flex min-w-0 items-center gap-2 text-farm-900 transition hover:opacity-90 sm:gap-2.5"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-farm-700 text-white shadow-sm sm:h-9 sm:w-9">
            <Sprout className="h-4.5 w-4.5 sm:h-5 sm:w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-bold tracking-tight sm:text-base">
              {t('brand.title')}
            </p>
            <p className="hidden text-xs text-stone-500 sm:block">
              {t('brand.tagline')}
            </p>
          </div>
        </Link>

        <nav className="flex shrink-0 items-center gap-1 sm:gap-2" aria-label="Main navigation">
          <Link
            to="/system-status"
            className="hidden whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-100 hover:text-farm-800 xl:inline-flex"
          >
            {t('nav.systemStatus')}
          </Link>

          <LanguageSelector />

          {loading ? null : isAuthenticated ? (
            <>
              {user?.role === 'FARMER' && (
                <>
                  <Link
                    to="/farmer/products"
                    aria-label={t('nav.products')}
                    aria-current={isProductsActive ? 'page' : undefined}
                    className={navBtnClass(isProductsActive)}
                  >
                    <Package className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden md:inline">{t('nav.products')}</span>
                  </Link>
                  <Link
                    to="/farmer/negotiations"
                    aria-label={t('nav.negotiations')}
                    aria-current={isFarmerNegActive ? 'page' : undefined}
                    className={navBtnClass(isFarmerNegActive)}
                  >
                    <Handshake className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden lg:inline">{t('nav.negotiations')}</span>
                  </Link>
                  <Link
                    to="/farmer/orders"
                    aria-label={t('nav.orders')}
                    aria-current={isFarmerOrdActive ? 'page' : undefined}
                    className={navBtnClass(isFarmerOrdActive)}
                  >
                    <ClipboardList className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden lg:inline">{t('nav.orders')}</span>
                  </Link>
                </>
              )}
              {user?.role === 'CONSUMER' && (
                <>
                  <Link
                    to="/consumer/marketplace"
                    aria-label={t('nav.marketplace')}
                    aria-current={isMarketplaceActive ? 'page' : undefined}
                    className={navBtnClass(isMarketplaceActive)}
                  >
                    <Store className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden md:inline">{t('nav.marketplace')}</span>
                  </Link>
                  <Link
                    to="/consumer/negotiations"
                    aria-label={t('nav.myNegotiations')}
                    aria-current={isConsumerNegActive ? 'page' : undefined}
                    className={navBtnClass(isConsumerNegActive)}
                  >
                    <Handshake className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden lg:inline">{t('nav.negotiations')}</span>
                  </Link>
                  <Link
                    to="/consumer/orders"
                    aria-label={t('nav.myOrders')}
                    aria-current={isConsumerOrdActive ? 'page' : undefined}
                    className={navBtnClass(isConsumerOrdActive)}
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden lg:inline">{t('nav.myOrders')}</span>
                  </Link>
                </>
              )}
              <NotificationBell />
              <Link
                to={profilePath}
                aria-label={t('nav.myProfile')}
                aria-current={isProfileActive ? 'page' : undefined}
                className={navBtnClass(isProfileActive)}
              >
                {user?.profile_photo_url ? (
                  <img
                    src={user.profile_photo_url}
                    alt=""
                    className="h-4 w-4 rounded-full object-cover"
                  />
                ) : (
                  <UserCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="hidden xl:inline">{t('nav.myProfile')}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                aria-label={t('nav.logout')}
                className="btn-secondary whitespace-nowrap px-2 py-1.5 text-xs sm:px-3 sm:py-2 sm:text-sm"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden xl:inline">{t('nav.logout')}</span>
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="btn-secondary whitespace-nowrap px-2.5 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm"
              >
                {t('nav.login')}
              </Link>
              <Link
                to="/register"
                className="btn-primary whitespace-nowrap px-2.5 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm"
              >
                {t('nav.register')}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
