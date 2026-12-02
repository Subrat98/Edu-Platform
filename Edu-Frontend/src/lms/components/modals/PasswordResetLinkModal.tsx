import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Eye, EyeOff, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { ApiError, setAccessToken } from '@/api/client';
import * as authApi from '@/api/endpoints/auth';
import { useAuthStore } from '@/store/authStore';
import { Check,X } from 'lucide-react';
import { cn } from '@/utils/cn';

interface PasswordResetLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultUsername?: string;
}

/**
 * Self-service "I know my old password but want to change it" flow,
 * reachable from the login page without being signed in. Verifies identity
 * by performing a real login with the supplied old password (reusing the
 * already-authenticated login endpoint rather than inventing a new
 * unauthenticated verification endpoint), then calls change-password with
 * that momentary token — swapped back to whatever session (if any) was
 * already active immediately afterward, so this never disturbs another
 * signed-in user's session on a shared machine.
 */
export function PasswordResetLinkModal({ isOpen, onClose, defaultUsername = '' }: PasswordResetLinkModalProps) {
  const [username, setUsername] = useState(defaultUsername);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setUsername(defaultUsername);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowOld(false);
      setShowNew(false);
      setShowConfirm(false);
      setError(null);
      setIsSubmitting(false);
      setSucceeded(false);
    }
  }, [isOpen, defaultUsername]);

  // Real-time letter-by-letter verification calculation
  const hasConfirm = confirmPassword.length > 0;
  const hasNew = newPassword.length > 0;

  let isMismatch = !hasNew && hasConfirm;
  if (hasConfirm && hasNew) {
    if (confirmPassword.length > newPassword.length) {
      isMismatch = true;
    } else {
      for (let i = 0; i < confirmPassword.length; i++) {
        if (confirmPassword[i] !== newPassword[i]) {
          isMismatch = true;
          break;
        }
      }
    }
  }

  function handleClose() {
    setError(null);
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanUsername = username.trim();
    if (!cleanUsername) return setError('Please enter your username or student roll number.');
    if (!oldPassword) return setError('Please enter your current password.');
    if (newPassword.length < 6) return setError('New password must be at least 6 characters.');
    if (newPassword === oldPassword) return setError('New password must be different from the old password.');
    if (newPassword !== confirmPassword) return setError('Passwords do not match.');

    setIsSubmitting(true);
    const existingToken = useAuthStore.getState().accessToken;
    try {
      const { access } = await authApi.login(cleanUsername, oldPassword);
      setAccessToken(access);
      await authApi.changePassword(oldPassword, newPassword);
      setSucceeded(true);
      toast.success('Password changed successfully. Sign in with your new password.');
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not change the password. Please try again.';
      setError(message);
    } finally {
      setAccessToken(existingToken);
      setIsSubmitting(false);
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Forgot / Reset Account Password">
      {succeeded ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-accent-200 bg-accent-50/60 p-4">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-600 text-white">
              <CheckCircle2 className="size-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-accent-950">Password Updated</p>
              <p className="mt-0.5 text-xs text-accent-800">You can now sign in using your new password.</p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button onClick={handleClose}>Close</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <p className="text-xs text-secondary-600 leading-relaxed">
            Enter your username (or student roll number) and your current password, then choose a new password.
          </p>

          {error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-danger-200 bg-danger-50 p-3 text-xs text-danger-700">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger-500" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="reset-username" className="mb-1 block text-xs font-semibold text-secondary-700">
              Username / Student Roll Number *
            </label>
            <input
              id="reset-username"
              type="text"
              autoFocus
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setError(null);
              }}
              placeholder="e.g. librarian, admin, staff, or 2026001"
              className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>

          <div>
            <label htmlFor="reset-old-password" className="mb-1 block text-xs font-semibold text-secondary-700">
              Current Password *
            </label>
            <div className="relative">
              <input
                id="reset-old-password"
                type={showOld ? 'text' : 'password'}
                value={oldPassword}
                onChange={(e) => {
                  setOldPassword(e.target.value);
                  setError(null);
                }}
                className="w-full rounded-lg border border-secondary-200 px-3 py-2 pr-10 text-sm font-mono focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
              <button
                type="button"
                onClick={() => setShowOld((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-secondary-400 hover:text-secondary-600"
                aria-label={showOld ? 'Hide password' : 'Show password'}
              >
                {showOld ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="reset-new-password" className="mb-1 block text-xs font-semibold text-secondary-700">
              New Password *
            </label>
            <div className="relative">
              <input
                id="reset-new-password"
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg border border-secondary-200 px-3 py-2 pr-10 text-sm font-mono focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-secondary-400 hover:text-secondary-600"
                aria-label={showNew ? 'Hide password' : 'Show password'}
              >
                {showNew ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          <div>
  <label htmlFor="reset-confirm-password" className="mb-1 block text-xs font-semibold text-secondary-700">
    Confirm New Password *
  </label>
  <div className="relative">
    <input
      id="reset-confirm-password"
      type={showConfirm ? 'text' : 'password'}
      value={confirmPassword}
      onChange={(e) => {
        setConfirmPassword(e.target.value);
        setError(null);
      }}
      placeholder="Re-enter new password"
      aria-invalid={hasConfirm && isMismatch}
      className={cn(
        'w-full rounded-lg border px-3 py-2 pr-16 text-sm font-mono transition-colors focus:outline-none focus:ring-2',
        !hasConfirm && 'border-secondary-200 focus:border-primary-400 focus:ring-primary-100',
        hasConfirm && isMismatch && 'border-rose-400 focus:border-rose-500 focus:ring-rose-100',
        hasConfirm && !isMismatch && 'border-emerald-500 focus:border-emerald-500 focus:ring-emerald-100',
      )}
    />

    {hasConfirm && (
      <span className="absolute right-9 top-1/2 -translate-y-1/2" role="img"
        aria-label={isMismatch ? 'Passwords do not match' : 'Passwords match'}>
        {isMismatch ? (
          <X className="size-4 text-rose-500" />
        ) : (
          <Check className="size-4 text-emerald-600" />
        )}
      </span>
    )}

    <button
      type="button"
      onClick={() => setShowConfirm((v) => !v)}
      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-secondary-400 hover:text-secondary-600"
      aria-label={showConfirm ? 'Hide password' : 'Show password'}
    >
      {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  </div>

  {hasConfirm && isMismatch && (
    <p className="mt-1.5 text-xs font-semibold text-rose-600">Passwords don't match.</p>
  )}
</div>

          <div className="flex justify-end gap-2 border-t border-secondary-100 pt-4">
            <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={isSubmitting}
              disabled={isSubmitting || (hasConfirm && (isMismatch || confirmPassword !== newPassword))}
              className="gap-2"
            >
              <KeyRound className="size-4" />
              Change Password
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
