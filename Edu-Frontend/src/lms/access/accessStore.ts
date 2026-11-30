import { create } from 'zustand';
import { ApiError } from '@/api/client';
import { changePassword as changePasswordApi } from '@/api/endpoints/auth';
import { getPermissionMatrix, putPermissionMatrix, type PermissionMatrixEntryDto } from '@/api/endpoints/permissionMatrix';
import * as usersApi from '@/api/endpoints/users';
import { buildDefaultMatrix, type Action, type Module, type PermissionMatrix } from './permissions';
import type { User, Role, UserStatus, Member } from '@/types';
import { generateId } from '@/utils/id';
import { nowISO } from '@/utils/date';

function buildMatrixFromEntries(entries: PermissionMatrixEntryDto[]): PermissionMatrix {
  const matrix = {} as PermissionMatrix;
  for (const { role, module, action } of entries) {
    matrix[role] ??= {};
    const moduleActions = (matrix[role][module] ??= []);
    if (!moduleActions.includes(action)) moduleActions.push(action);
  }
  return matrix;
}

function buildEntriesFromMatrix(matrix: PermissionMatrix): PermissionMatrixEntryDto[] {
  const entries: PermissionMatrixEntryDto[] = [];
  for (const [role, moduleActions] of Object.entries(matrix) as [Role, Partial<Record<Module, Action[]>>][]) {
    if (!moduleActions) continue;
    for (const [module, actions] of Object.entries(moduleActions) as [Module, Action[]][]) {
      if (!actions) continue;
      for (const action of actions) {
        entries.push({ role, module, action });
      }
    }
  }
  return entries;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export type Result = { ok: true } | { ok: false; error: string };
export type AddUserResult = { ok: true; user: User } | { ok: false; error: string };
export type ResetPasswordResult = { ok: true; temporaryPassword: string } | { ok: false; error: string };

export interface AddUserInput {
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

interface AccessState {
  users: User[];
  matrix: PermissionMatrix;
  /** Fetches the live, admin-editable matrix from the backend. Called by
   * authStore right after login/session-check resolves. Falls back to
   * leaving the current (initially hardcoded) matrix in place on failure,
   * rather than wiping access entirely. */
  fetchMatrix: () => Promise<void>;
  saveMatrix: (matrix: PermissionMatrix) => Promise<Result>;
  resetMatrix: () => Promise<Result>;
  fetchUsers: () => Promise<void>;
  /** Signed-in users change their own password from the profile page. */
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<Result>;
  addUser: (input: AddUserInput) => Promise<AddUserResult>;
  updateUser: (id: string, updates: UpdateUserInput) => Promise<Result>;
  deleteUser: (id: string) => Promise<Result>;
  toggleUserStatus: (id: string) => Promise<Result>;
  resetUserPassword: (id: string, newPassword: string) => Promise<ResetPasswordResult>;
  /**
   * @deprecated Temporary — kept only so src/pages/members/MembersPage.tsx
   * and src/components/modals/MemberBulkImportModal.tsx keep compiling until
   * Phase 3 converts membersStore to the real backend, which auto-provisions
   * a student login server-side on member creation and makes this redundant.
   * Operates on the local `users` snapshot only (student accounts are
   * excluded from GET /api/users/), so it is not authoritative.
   */
  ensureStudentUserForMember: (member: Member) => User;
}

export const useAccessStore = create<AccessState>()((set, get) => ({
  users: [],
  matrix: buildDefaultMatrix(),

  fetchMatrix: async () => {
    try {
      const entries = await getPermissionMatrix();
      set({ matrix: buildMatrixFromEntries(entries) });
    } catch {
      // Keep whatever matrix is already in state (hardcoded default on
      // first load, or the last successfully fetched one) rather than
      // locking the user out of every page on a transient network error.
    }
  },

  saveMatrix: async (newMatrix: PermissionMatrix) => {
    try {
      const entries = buildEntriesFromMatrix(newMatrix);
      const updatedEntries = await putPermissionMatrix(entries);
      set({ matrix: buildMatrixFromEntries(updatedEntries) });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to save permissions.') };
    }
  },

  resetMatrix: async () => {
    const defaultMatrix = buildDefaultMatrix();
    return get().saveMatrix(defaultMatrix);
  },

  fetchUsers: async () => {
    try {
      const users = await usersApi.listUsers();
      set({ users });
    } catch {
      // Keep whatever is already in state on a transient failure.
    }
  },

  changeOwnPassword: async (currentPassword, newPassword) => {
    try {
      await changePasswordApi(currentPassword, newPassword);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to change password.') };
    }
  },

  addUser: async (input) => {
    try {
      const user = await usersApi.createUser(input);
      set((s) => ({ users: [user, ...s.users] }));
      return { ok: true, user };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to create user.') };
    }
  },

  updateUser: async (id, updates) => {
    try {
      const user = await usersApi.updateUser(id, updates);
      set((s) => ({ users: s.users.map((u) => (u.id === id ? user : u)) }));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to update user.') };
    }
  },

  deleteUser: async (id) => {
    try {
      await usersApi.deleteUser(id);
      set((s) => ({ users: s.users.filter((u) => u.id !== id) }));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to delete user.') };
    }
  },

  toggleUserStatus: async (id) => {
    try {
      const user = await usersApi.toggleUserStatus(id);
      set((s) => ({ users: s.users.map((u) => (u.id === id ? user : u)) }));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to update account status.') };
    }
  },

  resetUserPassword: async (id, newPassword) => {
    try {
      const { user, temporaryPassword } = await usersApi.resetUserPassword(id, newPassword);
      set((s) => ({ users: s.users.map((u) => (u.id === id ? user : u)) }));
      return { ok: true, temporaryPassword };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to reset password.') };
    }
  },

  ensureStudentUserForMember: (member) => {
    const existing = get().users.find(
      (u) =>
        u.username.toLowerCase() === member.rollNumber.toLowerCase() ||
        (u.memberId && u.memberId.toLowerCase() === member.memberId.toLowerCase()),
    );
    if (existing) return existing;

    const newStudentUser: User = {
      id: generateId('user_student'),
      username: member.rollNumber,
      name: member.name,
      role: 'student',
      status: member.status === 'Suspended' ? 'suspended' : 'active',
      email: member.email,
      phone: member.phone,
      memberId: member.memberId,
      createdAt: nowISO(),
      mustChangePassword: true,
    };

    set((s) => ({ users: [newStudentUser, ...s.users] }));
    return newStudentUser;
  },
}));
