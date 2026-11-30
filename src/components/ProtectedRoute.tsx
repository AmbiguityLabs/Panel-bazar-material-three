import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { M3CircularProgress } from './M3Progress';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
}

export default function ProtectedRoute({ children, requireAdmin = false }: ProtectedRouteProps) {
  const { user, dbUser, loading, profileLoading } = useAuth();
  const location = useLocation();

  if (loading || (requireAdmin && user && profileLoading)) {
    return (
      <div className="page-wrap" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <M3CircularProgress size={40} showTrack label="Checking session" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (requireAdmin && dbUser?.role !== 'admin') return <Navigate to="/" replace />;

  return <>{children}</>;
}
