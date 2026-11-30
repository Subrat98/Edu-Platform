import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAccessStore } from '@/access/accessStore';
import { homePathFor } from '@/access/homePath';
import type { Role } from '@/types';
import { useAuthStore } from '@/store/authStore';
import { ROUTES } from './routePaths';

interface RequireAuthProps {
  /** Roles allowed into this area (the area-level split between staff and students). */
  roles: Role[];
  children: ReactNode;
}

export function RequireAuth({ roles, children }: RequireAuthProps) {
  const status = useAuthStore((s) => s.status);
  const currentUser = useAuthStore((s) => s.currentUser);
  const matrix = useAccessStore((s) => s.matrix);
  const location = useLocation();
  const isRoleRestricted = status === 'authenticated' && !!currentUser && !roles.includes(currentUser.role);

  useEffect(() => {
    if (isRoleRestricted) toast.error('Access restricted for your role.');
  }, [isRoleRestricted]);

  // 'idle'/'checking': a silent session check (refresh-cookie -> /auth/me/)
  // is still in flight — render nothing yet rather than redirecting, so a
  // page reload doesn't bounce an already-logged-in user to /login.
  if (status === 'idle' || status === 'checking') {
    return null;
  }

  if (status === 'unauthenticated' || !currentUser) {
    return <Navigate to={ROUTES.login} replace state={{ from: location }} />;
  }

  if (isRoleRestricted) {
    return <Navigate to={homePathFor(currentUser.role, matrix)} replace />;
  }

  return <>{children}</>;
}
