import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, isSupabaseReady } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-text">
        <div className="aura-card px-6 py-5 text-sm text-muted">
          Verifying AURA.FIT session…
        </div>
      </div>
    );
  }

  // When Supabase is configured, require authentication for protected routes
  if (isSupabaseReady && !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
