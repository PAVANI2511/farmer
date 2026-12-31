import { Link, Navigate, useNavigate } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import RegistrationForm from '../components/RegistrationForm';
import { useAuth } from '../context/AuthContext';
import { getDashboardPathForRole } from '../utils/constants';

export default function RegisterPage() {
  const { user, isAuthenticated, loading, register } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return <LoadingSpinner fullScreen label="Preparing registration..." />;
  }

  if (isAuthenticated) {
    return <Navigate to={getDashboardPathForRole(user?.role)} replace />;
  }

  const handleRegister = async (payload) => {
    const createdUser = await register(payload);
    navigate(getDashboardPathForRole(createdUser.role), { replace: true });
  };

  return (
    <AuthLayout
      title="Create an account"
      subtitle="Join the direct agricultural marketplace as a Farmer or Consumer."
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-farm-700 transition hover:text-farm-800 hover:underline"
          >
            Log in
          </Link>
        </>
      }
    >
      <RegistrationForm onSubmit={handleRegister} />
    </AuthLayout>
  );
}
