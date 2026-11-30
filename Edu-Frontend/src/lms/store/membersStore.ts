import { create } from 'zustand';
import { ApiError } from '@/api/client';
import * as membersApi from '@/api/endpoints/members';
import * as studentApi from '@/api/endpoints/studentCirculation';
import type { Member } from '@/types';

type CreateResult =
  | { ok: true; member: Member; temporaryPassword?: string }
  | { ok: false; error: string };
type Result = { ok: true; member: Member } | { ok: false; error: string };

interface MembersState {
  members: Member[];
  fetchMembers: () => Promise<void>;
  /** Student-only: fetches just the signed-in student's own Member record
   * and upserts it into the same `members` array, so useCurrentMember()'s
   * getByMemberId() lookup works without needing the staff-only full list. */
  fetchMyProfile: () => Promise<void>;
  createMember: (input: membersApi.CreateMemberInput) => Promise<CreateResult>;
  updateMember: (id: string, updates: Partial<membersApi.CreateMemberInput>) => Promise<Result>;
  deleteMember: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  overrideBlock: (id: string, reason: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  clearBlockOverride: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  getByMemberId: (memberId: string) => Member | undefined;
  getById: (id: string) => Member | undefined;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export const useMembersStore = create<MembersState>()((set, get) => ({
  members: [],

  fetchMembers: async () => {
    try {
      const members = await membersApi.listMembers();
      set({ members });
    } catch {
      // Keep whatever is already in state on a transient failure.
    }
  },

  fetchMyProfile: async () => {
    try {
      const member = await studentApi.getMyProfile();
      set((s) => ({ members: [member, ...s.members.filter((m) => m.id !== member.id)] }));
    } catch {
      // Keep whatever is already in state on a transient failure.
    }
  },

  createMember: async (input) => {
    try {
      const { temporaryPassword, ...member } = await membersApi.createMember(input);
      set((s) => ({ members: [member, ...s.members] }));
      return { ok: true, member, temporaryPassword };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to add member.') };
    }
  },

  updateMember: async (id, updates) => {
    try {
      const member = await membersApi.updateMember(id, updates);
      set((s) => ({ members: s.members.map((m) => (m.id === id ? member : m)) }));
      return { ok: true, member };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to update member.') };
    }
  },

  deleteMember: async (id) => {
    try {
      await membersApi.deleteMember(id);
      set((s) => ({ members: s.members.filter((m) => m.id !== id) }));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to delete member.') };
    }
  },

  overrideBlock: async (id, reason) => {
    try {
      await membersApi.overrideBlock(id, reason);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to apply block override.') };
    }
  },

  clearBlockOverride: async (id) => {
    try {
      await membersApi.clearBlockOverride(id);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to clear block override.') };
    }
  },

  getByMemberId: (memberId) => get().members.find((m) => m.memberId === memberId),
  getById: (id) => get().members.find((m) => m.id === id),
}));
