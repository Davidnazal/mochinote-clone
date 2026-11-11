import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Skeleton } from '../ui/Skeleton';
import { Loader2 } from 'lucide-react';

export interface ProtectedRouteProps {
  children: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        className="min-h-[60vh] flex items-center justify-center p-4"
        role="status"
        aria-live="polite"
      >
        <div className="glass-card rounded-2xl p-6 sm:p-8 max-w-sm w-full mx-auto flex flex-col items-center text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
          <div className="space-y-1.5 w-full flex flex-col items-center">
            <h3 className="text-sm font-semibold text-on-surface">Memeriksa sesi...</h3>
            <p className="text-xs text-on-surface-variant">
              Memverifikasi otentikasi akun Anda
            </p>
          </div>
          <div className="w-full space-y-2 pt-2">
            <Skeleton className="h-2.5 w-3/4 mx-auto rounded-full" />
            <Skeleton className="h-2 w-1/2 mx-auto rounded-full" />
          </div>
          <span className="sr-only">Memeriksa sesi pengguna...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}

export default ProtectedRoute;
