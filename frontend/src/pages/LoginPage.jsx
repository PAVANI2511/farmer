import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import LoginForm from '../components/LoginForm';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { getDashboardPathForRole } from '../utils/constants';

export default function LoginPage() {
  const { user, isAuthenticated, loading, login, sessionMessage } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner fullScreen label="Checking session..." />;
  }

  if (isAuthenticated) {
    return <Navigate to={getDashboardPathForRole(user?.role)} replace />;
  }

  const resetSuccess = location.state?.resetSuccess;
  const notice = resetSuccess || sessionMessage;
  const noticeTone = resetSuccess ? 'success' : 'warning';

  const handleLogin = async (credentials) => {
    const authenticatedUser = await login(credentials);
    const defaultPath = getDashboardPathForRole(authenticatedUser.role);
    const requestedPath = location.state?.from?.pathname;

    // Only honor previous route if it matches the authenticated user's role namespace
    const isAllowedRedirect =
      requestedPath &&
      requestedPath.startsWith(
        authenticatedUser.role === 'FARMER' ? '/farmer/' : '/consumer/'
      );

    navigate(isAllowedRedirect ? requestedPath : defaultPath, { replace: true });
  };

  return (
    <AuthLayout
      title={t('auth.loginTitle')}
      subtitle={t('auth.loginSubtitle')}
      footer={
        <>
          {t('auth.noAccount')}{' '}
          <Link
            to="/register"
            className="font-semibold text-farm-700 transition hover:text-farm-800 hover:underline"
          >
            {t('auth.createAccountLink')}
          </Link>
        </>
      }
    >
      <LoginForm
        onSubmit={handleLogin}
        initialNotice={notice}
        initialNoticeTone={noticeTone}
      />
    </AuthLayout>
  );
}
