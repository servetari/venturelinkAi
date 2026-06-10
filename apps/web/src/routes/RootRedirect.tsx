import { Navigate } from 'react-router-dom';
import { useAuthStore, getRoleHome } from '@/store/auth';

/**
 * Kullanıcı login'liyse rolüne göre yönlendir, değilse /login'e gönder.
 */
export default function RootRedirect() {
  const { user, isHydrated } = useAuthStore();
  if (!isHydrated) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getRoleHome(user.role)} replace />;
}
