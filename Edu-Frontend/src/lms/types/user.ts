import type { Role } from '@/access/permissions';

export type { Role };
export type UserStatus = 'active' | 'suspended';

export interface User {
  id: string;
  username: string;
  name: string;
  role: Role;
  status: UserStatus;
  email?: string;
  phone?: string;
  address?: string;
  avatarUrl?: string;
  /** Links a student User to their Member record. */
  memberId?: string;
  createdAt: string;
  lastLoginAt?: string;
  /** Set when an admin-generated or auto-provisioned password must be
   * changed before the account can be used normally. */
  mustChangePassword: boolean;
}
