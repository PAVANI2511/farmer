import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import RoleProtectedRoute from './components/RoleProtectedRoute';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import FarmerDashboardPage from './pages/FarmerDashboardPage';
import FarmerProfilePage from './pages/FarmerProfilePage';
import FarmerProductsDashboardPage from './pages/FarmerProductsDashboardPage';
import FarmerMyProductsPage from './pages/FarmerMyProductsPage';
import FarmerAddProductPage from './pages/FarmerAddProductPage';
import FarmerEditProductPage from './pages/FarmerEditProductPage';
import FarmerProductDetailsPage from './pages/FarmerProductDetailsPage';
import FarmerNegotiationsPage from './pages/FarmerNegotiationsPage';
import FarmerOrdersPage from './pages/FarmerOrdersPage';
import ConsumerDashboardPage from './pages/ConsumerDashboardPage';
import ConsumerMarketplacePage from './pages/ConsumerMarketplacePage';
import ConsumerProductDetailsPage from './pages/ConsumerProductDetailsPage';
import ConsumerNegotiationsPage from './pages/ConsumerNegotiationsPage';
import ConsumerOrdersPage from './pages/ConsumerOrdersPage';
import ConsumerProfilePage from './pages/ConsumerProfilePage';
import NegotiationDetailPage from './pages/NegotiationDetailPage';
import OrderDetailPage from './pages/OrderDetailPage';
import OrderConfirmationPage from './pages/OrderConfirmationPage';
import UnauthorizedPage from './pages/UnauthorizedPage';
import HomePage from './pages/HomePage';
import { ROLES } from './utils/constants';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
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
            <Route path="/farmer/products" element={<FarmerProductsDashboardPage />} />
            <Route path="/farmer/products/list" element={<FarmerMyProductsPage />} />
            <Route path="/farmer/products/new" element={<FarmerAddProductPage />} />
            <Route path="/farmer/products/:id" element={<FarmerProductDetailsPage />} />
            <Route path="/farmer/products/:id/edit" element={<FarmerEditProductPage />} />
            <Route path="/farmer/negotiations" element={<FarmerNegotiationsPage />} />
            <Route path="/farmer/negotiations/:id" element={<NegotiationDetailPage />} />
            <Route path="/farmer/orders" element={<FarmerOrdersPage />} />
            <Route path="/farmer/orders/:id" element={<OrderDetailPage />} />
            <Route path="/farmer/orders/:id/confirmation" element={<OrderConfirmationPage />} />
          </Route>

          {/* Consumer-protected routes */}
          <Route element={<RoleProtectedRoute allowedRoles={[ROLES.CONSUMER]} />}>
            <Route
              path="/consumer/dashboard"
              element={<ConsumerDashboardPage />}
            />
            <Route
              path="/consumer/marketplace"
              element={<ConsumerMarketplacePage />}
            />
            <Route
              path="/consumer/marketplace/:id"
              element={<ConsumerProductDetailsPage />}
            />
            <Route
              path="/consumer/negotiations"
              element={<ConsumerNegotiationsPage />}
            />
            <Route
              path="/consumer/negotiations/:id"
              element={<NegotiationDetailPage />}
            />
            <Route path="/consumer/orders" element={<ConsumerOrdersPage />} />
            <Route path="/consumer/orders/:id" element={<OrderDetailPage />} />
            <Route path="/consumer/orders/:id/confirmation" element={<OrderConfirmationPage />} />
            <Route path="/consumer/profile" element={<ConsumerProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
