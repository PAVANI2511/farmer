import { LogOut, Package, Sprout, Store, UserCircle2 } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  APP_INFO,
  getDashboardPathForRole,
  getProfilePathForRole,
} from '../utils/constants';

export default function Navbar() {
  const { user, isAuthenticated, loading, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const profilePath = getProfilePathForRole(user?.role);
  const isProductsActive = location.pathname.startsWith('/farmer/products');
  const isMarketplaceActive = location.pathname.startsWith('/consumer/marketplace');
  const isProfileActive = location.pathname === profilePath;

  const navBtnClass = (active) =>
    active
      ? 'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-farm-700 bg-farm-700 px-2 py-1.5 text-xs font-semibold text-white shadow-sm transition sm:px-3.5 sm:py-2 sm:text-sm'
      : 'btn-secondary whitespace-nowrap px-2 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm';

  return (
    <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-6 sm:py-3.5">
        <Link
          to={isAuthenticated ? getDashboardPathForRole(user?.role) : '/'}
          className="flex min-w-0 items-center gap-2.5 text-farm-900 transition hover:opacity-90"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-farm-700 text-white shadow-sm">
            <Sprout className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-bold tracking-tight sm:text-base">
              {APP_INFO.shortTitle}
            </p>
            <p className="hidden text-xs text-stone-500 sm:block">
              Direct Farm-to-Consumer Platform
            </p>
          </div>
        </Link>

        <nav className="flex shrink-0 items-center gap-1 sm:gap-2.5" aria-label="Main navigation">
          <Link
            to="/system-status"
            className="hidden whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-100 hover:text-farm-800 lg:inline-flex"
          >
            System Status
          </Link>

          {loading ? null : isAuthenticated ? (
            <>
              {user?.role === 'FARMER' && (
                <Link
                  to="/farmer/products"
                  aria-label="Products"
                  aria-current={isProductsActive ? 'page' : undefined}
                  className={navBtnClass(isProductsActive)}
                >
                  <Package className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Products</span>
                </Link>
              )}
              {user?.role === 'CONSUMER' && (
                <Link
                  to="/consumer/marketplace"
                  aria-label="Marketplace"
                  aria-current={isMarketplaceActive ? 'page' : undefined}
                  className={navBtnClass(isMarketplaceActive)}
                >
                  <Store className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Marketplace</span>
                </Link>
              )}
              <Link
                to={profilePath}
                aria-label="My Profile"
                aria-current={isProfileActive ? 'page' : undefined}
                className={navBtnClass(isProfileActive)}
              >
                {user?.profile_photo_url ? (
                  <img
                    src={user.profile_photo_url}
                    alt=""
                    className="h-4.5 w-4.5 rounded-full object-cover"
                  />
                ) : (
                  <UserCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">My Profile</span>
              </Link>
              <span className="badge-success hidden whitespace-nowrap lg:inline-flex">
                {user?.role === 'FARMER' ? 'Farmer' : 'Consumer'}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Logout"
                className="btn-secondary whitespace-nowrap px-2 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="btn-secondary whitespace-nowrap px-3 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm"
              >
                Log In
              </Link>
              <Link
                to="/register"
                className="btn-primary whitespace-nowrap px-3 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm"
              >
                Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
