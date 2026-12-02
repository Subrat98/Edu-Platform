import { request } from '@/api/client';
import type { User } from '@/types';

export interface LoginResponse {
  access: string;
  user: User;
}

export function login(identifier: string, password: string): Promise<LoginResponse> {
  return request<LoginResponse>('auth/login/', { method: 'POST', body: { identifier, password } });
}

export interface RefreshResponse {
  access: string;
}

export function refresh(): Promise<RefreshResponse> {
  return request<RefreshResponse>('auth/refresh/', { method: 'POST' });
}

export function logout(): Promise<void> {
  return request<void>('auth/logout/', { method: 'POST' });
}

export function me(): Promise<User> {
  return request<User>('auth/me/');
}

export function changePassword(currentPassword: string, newPassword: string): Promise<User> {
  return request<User>('auth/change-password/', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
}

export function updateProfile(partial: Partial<Pick<User, 'name' | 'email' | 'phone' | 'address'>>): Promise<User> {
  return request<User>('auth/me/', {
    method: 'PATCH',
    body: partial,
  });
}

export interface PasswordResetRequestResponse {
  token: string;
  expiresAt: string;
}

export function requestPasswordReset(username: string): Promise<PasswordResetRequestResponse> {
  return request<PasswordResetRequestResponse>('auth/password-reset/request/', {
    method: 'POST',
    body: { username },
  });
}

export function confirmPasswordReset(token: string, newPassword: string): Promise<{ detail: string }> {
  return request<{ detail: string }>('auth/password-reset/confirm/', {
    method: 'POST',
    body: { token, newPassword },
  });
}
