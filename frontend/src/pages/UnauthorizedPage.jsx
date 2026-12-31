import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getDashboardPathForRole } from '../utils/constants';

export default function UnauthorizedPage() {
  const { user, isAuthenticated } = useAuth();
  const returnPath = isAuthenticated ? getDashboardPathForRole(user?.role) : '/login';

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center px-4 py-12">
      <div className="surface-card w-full p-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </span>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-stone-900">
          Access Denied
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          You don&apos;t have permission to view this page. Role-specific
          dashboards are restricted to authorized accounts only.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to={returnPath} className="btn-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {isAuthenticated ? 'Return to My Dashboard' : 'Go to Login'}
          </Link>
          <Link to="/" className="btn-secondary">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
