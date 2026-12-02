import { listAll, request } from '@/api/client';
import type { Role, User, UserStatus } from '@/types';

export interface CreateUserInput {
  username: string;
  password: string;
  name: string;
  role: Role;
  email?: string;
  phone?: string;
  status?: UserStatus;
}

export interface UpdateUserInput {
  name?: string;
  role?: Role;
  email?: string;
  phone?: string;
  status?: UserStatus;
}

export function listUsers(): Promise<User[]> {
  return listAll<User>('users/');
}

export function createUser(input: CreateUserInput): Promise<User> {
  return request<User>('users/', { method: 'POST', body: input });
}

export function updateUser(id: string, input: UpdateUserInput): Promise<User> {
  return request<User>(`users/${id}/`, { method: 'PATCH', body: input });
}

export function deleteUser(id: string): Promise<void> {
  return request<void>(`users/${id}/`, { method: 'DELETE' });
}

export function toggleUserStatus(id: string): Promise<User> {
  return request<User>(`users/${id}/toggle-status/`, { method: 'POST' });
}

export interface ResetPasswordResponse {
  user: User;
  temporaryPassword: string;
}

export function resetUserPassword(id: string, newPassword?: string): Promise<ResetPasswordResponse> {
  return request<ResetPasswordResponse>(`users/${id}/reset-password/`, {
    method: 'POST',
    body: newPassword ? { newPassword } : {},
  });
}
