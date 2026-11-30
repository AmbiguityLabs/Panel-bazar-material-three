import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './context/ThemeContext';
import { LangProvider } from './context/LangContext';

import LumenShell from './components/LumenShell';
import Navbar from './components/Navbar';
import BottomNav from './components/BottomNav';
import ProtectedRoute from './components/ProtectedRoute';

import Home from './pages/Home';
import ProductDetail from './pages/ProductDetail';
import AddFund from './pages/AddFund';
import FundHistory from './pages/FundHistory';
import TopupSuccess from './pages/TopupSuccess';
import Orders from './pages/Orders';
import MyKeys from './pages/MyKeys';
import Account from './pages/Account';
import Bundles from './pages/Bundles';
import StockRequest from './pages/StockRequest';
import Login from './pages/Login';
import Register from './pages/Register';
import ResetPassword from './pages/ResetPassword';
import AuthCallback from './pages/AuthCallback';
import AdminDashboard from './pages/AdminDashboard';

function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isPasswordRecovery } = useAuth();
  const isAdmin = location.pathname.startsWith('/admin');

  useEffect(() => {
    if (isPasswordRecovery && location.pathname !== '/reset-password') {
      navigate('/reset-password', { replace: true });
    }
  }, [isPasswordRecovery, location.pathname, navigate]);

  return (
    <LumenShell>
      {!isAdmin && <Navbar />}
      <Routes>
        <Route path="/"              element={<Home />} />
        <Route path="/login"         element={<Login />} />
        <Route path="/register"      element={<Register />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/topup/:id"     element={<ProductDetail />} />
        <Route path="/bundles"       element={<Bundles />} />
        <Route path="/add-fund"      element={<ProtectedRoute><AddFund /></ProtectedRoute>} />
        <Route path="/transactions"  element={<ProtectedRoute><FundHistory /></ProtectedRoute>} />
        <Route path="/topup-success" element={<ProtectedRoute><TopupSuccess /></ProtectedRoute>} />
        <Route path="/orders"        element={<ProtectedRoute><Orders /></ProtectedRoute>} />
        <Route path="/codes"         element={<ProtectedRoute><MyKeys /></ProtectedRoute>} />
        <Route path="/account"       element={<ProtectedRoute><Account /></ProtectedRoute>} />
        <Route path="/stock-request" element={<ProtectedRoute><StockRequest /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute requireAdmin><AdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/catalog" element={<ProtectedRoute requireAdmin><AdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/catalog/category/:categoryId" element={<ProtectedRoute requireAdmin><AdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/catalog/product/:productId" element={<ProtectedRoute requireAdmin><AdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/:tab" element={<ProtectedRoute requireAdmin><AdminDashboard /></ProtectedRoute>} />
        <Route path="*"             element={<Navigate to="/" replace />} />
      </Routes>
      {!isAdmin && <BottomNav />}
    </LumenShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <LangProvider>
            <BrowserRouter>
              <AppShell />
            </BrowserRouter>
          </LangProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
