import { LogOut, Sprout, UserCircle2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  APP_INFO,
  getDashboardPathForRole,
  getProfilePathForRole,
} from '../utils/constants';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const profilePath = getProfilePathForRole(user?.role);

  return (
    <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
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

        <nav className="flex shrink-0 items-center gap-2 sm:gap-3" aria-label="Main navigation">
          <Link
            to="/system-status"
            className="hidden whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-100 hover:text-farm-800 sm:inline-flex"
          >
            System Status
          </Link>

          {isAuthenticated ? (
            <>
              <Link
                to={profilePath}
                className="btn-secondary whitespace-nowrap px-2.5 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm"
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
                <span>My Profile</span>
              </Link>
              <span className="badge-success hidden whitespace-nowrap md:inline-flex">
                {user?.role === 'FARMER' ? 'Farmer' : 'Consumer'}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Logout"
                className="btn-secondary whitespace-nowrap px-2.5 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm"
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
