import { create } from 'zustand';
import { ApiError, type Query } from '@/api/client';
import * as finesApi from '@/api/endpoints/fines';
import * as studentApi from '@/api/endpoints/studentCirculation';
import type { Fine } from '@/types';

type Result = { ok: true; fine: Fine } | { ok: false; error: string };

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

interface FinesState {
  fines: Fine[];
  unpaidTotal: number;
  accruingTotal: number;
  grandTotal: number;
  fetchFines: (query?: Query) => Promise<void>;
  fetchMyFines: () => Promise<void>;
  /** Fetches a single fine by id and merges it into state — used by
   * FineDetailsPage so a direct navigation/refresh still resolves even if
   * the full list hasn't been fetched yet in this session. */
  fetchFineById: (id: string) => Promise<Fine | undefined>;
  collectPayment: (fineId: string) => Promise<Result>;
  waiveFine: (fineId: string, reason: string) => Promise<Result>;
  totalsByStatus: () => { pending: number; collected: number; waived: number };
  getByMember: (memberId: string) => Fine[];
}

export const useFinesStore = create<FinesState>()((set, get) => ({
  fines: [],
  unpaidTotal: 0,
  accruingTotal: 0,
  grandTotal: 0,

  fetchFines: async (query) => {
    try {
      set({ fines: await finesApi.listFines(query) });
    } catch {
      // Keep whatever is already cached on a transient failure.
    }
  },

  fetchMyFines: async () => {
    try {
      const summary = await studentApi.getMyFinesSummary();
      set({
        fines: summary.lines,
        unpaidTotal: summary.unpaidTotal,
        accruingTotal: summary.accruingTotal,
        grandTotal: summary.grandTotal,
      });
    } catch {
      // Keep whatever is already cached on a transient failure.
    }
  },

  fetchFineById: async (id) => {
    try {
      const fine = await finesApi.getFine(id);
      set((s) => ({ fines: s.fines.some((f) => f.id === id) ? s.fines.map((f) => (f.id === id ? fine : f)) : [fine, ...s.fines] }));
      return fine;
    } catch {
      return undefined;
    }
  },

  collectPayment: async (fineId) => {
    try {
      const fine = await finesApi.collectFine(fineId);
      set((s) => ({ fines: s.fines.map((f) => (f.id === fineId ? fine : f)) }));
      return { ok: true, fine };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to record payment.') };
    }
  },

  waiveFine: async (fineId, reason) => {
    try {
      const fine = await finesApi.waiveFine(fineId, reason);
      set((s) => ({ fines: s.fines.map((f) => (f.id === fineId ? fine : f)) }));
      return { ok: true, fine };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to waive fine.') };
    }
  },

  totalsByStatus: () => {
    const fines = get().fines;
    return {
      pending: fines
        .filter((f) => f.status === 'Pending' || f.status === 'accruing' || f.status === 'Accruing' || f.isAccruing)
        .reduce((sum, f) => sum + Number(f.amount), 0),
      collected: fines.filter((f) => f.status === 'Collected').reduce((sum, f) => sum + Number(f.amount), 0),
      waived: fines.filter((f) => f.status === 'Waived').reduce((sum, f) => sum + Number(f.amount), 0),
    };
  },

  getByMember: (memberId) => get().fines.filter((f) => f.memberId === memberId),
}));
