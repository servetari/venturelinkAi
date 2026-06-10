import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore, getRoleHome } from '@/store/auth';
import type { Role } from '@/types/api';
import type { ReactNode } from 'react';

interface Props {
  allow: Role | Role[];
  children: ReactNode;
}

export function ProtectedRoute({ allow, children }: Props) {
  const { user, accessToken, isHydrated } = useAuthStore();
  const location = useLocation();

  if (!isHydrated) {
    // Persist hydration tamamlanmadıysa boş — flicker önler
    return null;
  }
  if (!accessToken || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  const allowed = Array.isArray(allow) ? allow : [allow];
  if (!allowed.includes(user.role)) {
    return <Navigate to={getRoleHome(user.role)} replace />;
  }
  return <>{children}</>;
}
