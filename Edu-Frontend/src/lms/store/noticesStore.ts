import { create } from 'zustand';
import { ApiError } from '@/api/client';
import * as noticesApi from '@/api/endpoints/notices';
import type { Notice } from '@/types';
import { todayISO } from '@/utils/date';

type Result = { ok: true; notice: Notice } | { ok: false; error: string };

interface NoticesState {
  notices: Notice[];
  liveNotices: Notice[];
  fetchNotices: () => Promise<void>;
  fetchLiveNotices: () => Promise<void>;
  addNotice: (input: noticesApi.NoticeInput) => Promise<Result>;
  updateNotice: (id: string, patch: Partial<noticesApi.NoticeInput>) => Promise<Result>;
  deleteNotice: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export const useNoticesStore = create<NoticesState>()((set) => ({
  notices: [],
  liveNotices: [],

  fetchNotices: async () => {
    try {
      const notices = await noticesApi.listNotices();
      set({ notices });
    } catch {
      // Keep whatever is already in state on a transient failure.
    }
  },

  fetchLiveNotices: async () => {
    try {
      const liveNotices = await noticesApi.getLiveNotices();
      set({ liveNotices });
    } catch {
      // ignore
    }
  },

  addNotice: async (input) => {
    try {
      const notice = await noticesApi.createNotice(input);
      set((s) => ({ notices: [notice, ...s.notices] }));
      return { ok: true, notice };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to create notice.') };
    }
  },

  updateNotice: async (id, patch) => {
    try {
      const notice = await noticesApi.updateNotice(id, patch);
      set((s) => ({ notices: s.notices.map((n) => (n.id === id ? notice : n)) }));
      return { ok: true, notice };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to update notice.') };
    }
  },

  deleteNotice: async (id) => {
    try {
      await noticesApi.deleteNotice(id);
      set((s) => ({ notices: s.notices.filter((n) => n.id !== id) }));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to delete notice.') };
    }
  },
}));

export function isNoticeExpired(notice: Pick<Notice, 'expiryDate' | 'isDefault'>, today: string = todayISO()): boolean {
  if (notice.isDefault) return false;
  return notice.expiryDate !== undefined && notice.expiryDate < today;
}

export function isNoticeLive(notice: Notice, today: string = todayISO()): boolean {
  return notice.publishDate <= today && !isNoticeExpired(notice, today);
}
