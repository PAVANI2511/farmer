import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import RoleProtectedRoute from './components/RoleProtectedRoute';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import FarmerDashboardPage from './pages/FarmerDashboardPage';
import FarmerProfilePage from './pages/FarmerProfilePage';
import ConsumerDashboardPage from './pages/ConsumerDashboardPage';
import ConsumerProfilePage from './pages/ConsumerProfilePage';
import UnauthorizedPage from './pages/UnauthorizedPage';
import HomePage from './pages/HomePage';
import { ROLES } from './utils/constants';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Full-screen authentication views */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Standard layout views */}
        <Route element={<MainLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/system-status" element={<HomePage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* Farmer-protected routes */}
          <Route element={<RoleProtectedRoute allowedRoles={[ROLES.FARMER]} />}>
            <Route path="/farmer/dashboard" element={<FarmerDashboardPage />} />
            <Route path="/farmer/profile" element={<FarmerProfilePage />} />
          </Route>

          {/* Consumer-protected routes */}
          <Route element={<RoleProtectedRoute allowedRoles={[ROLES.CONSUMER]} />}>
            <Route
              path="/consumer/dashboard"
              element={<ConsumerDashboardPage />}
            />
            <Route path="/consumer/profile" element={<ConsumerProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
