import { useAuthStore } from '@/store/authStore';
import { useAccessStore } from '@/access/accessStore';
import { homePathFor } from '@/access/homePath';
import { ROUTES } from '@/routes/routePaths';

/** Where the public site's "Login" / "Go to Dashboard" CTA should point, based on the current session. */
export function useLmsEntry(): { href: string; label: string } {
  const currentUser = useAuthStore((s) => s.currentUser);
  const matrix = useAccessStore((s) => s.matrix);

  if (currentUser) {
    return { href: homePathFor(currentUser.role, matrix), label: 'Go to Dashboard' };
  }
  return { href: ROUTES.login, label: 'LMS Login' };
}
