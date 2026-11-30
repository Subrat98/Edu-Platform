import { create } from 'zustand';
import { ApiError, type Query } from '@/api/client';
import * as loansApi from '@/api/endpoints/loans';
import * as studentApi from '@/api/endpoints/studentCirculation';
import { useAuthStore } from '@/store/authStore';
import type { Loan } from '@/types';
import { overdueDays, todayISO } from '@/utils/date';

export type IssueResult = { success: true; loan: Loan } | { success: false; error: string };
export type ReturnResult = { success: true; loan: Loan; fineAmount: number } | { success: false; error: string };
export type RenewResult = { success: true; loan: Loan } | { success: false; error: string };
export type UpdateLoanResult = { success: true; loan: Loan } | { success: false; error: string };

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function isStudent(): boolean {
  return useAuthStore.getState().currentUser?.role === 'student';
}

interface LoansState {
  loans: Loan[];
  /** Staff: the full (filterable) loan collection. */
  fetchLoans: (query?: Query) => Promise<void>;
  /** Student: only the signed-in student's own loans. */
  fetchMyLoans: () => Promise<void>;
  /** Fetches a single loan by id and merges it into state — used by
   * LoanDetailsPage so a direct navigation/refresh still resolves even if
   * the full list hasn't been fetched yet in this session. */
  fetchLoanById: (id: string) => Promise<Loan | undefined>;
  issueBook: (memberId: string, accessionNumber: string, copyBarcode?: string) => Promise<IssueResult>;
  returnBook: (loanId: string) => Promise<ReturnResult>;
  /** Works for both staff (any loan) and students (their own loan only —
   * the backend scopes/rejects accordingly). */
  renewLoan: (loanId: string) => Promise<RenewResult>;
  updateLoan: (loanId: string, updates: loansApi.UpdateLoanInput) => Promise<UpdateLoanResult>;
  getActiveByMember: (memberId: string) => Loan[];
  getHistoryByMember: (memberId: string) => Loan[];
  getOverdue: () => Loan[];
  getIssuedToday: () => Loan[];
  getActive: () => Loan[];
  getReturned: () => Loan[];
}

export const useLoansStore = create<LoansState>()((set, get) => ({
  loans: [],

  fetchLoans: async (query) => {
    try {
      set({ loans: await loansApi.listLoans(query) });
    } catch {
      // Keep whatever is already cached on a transient failure.
    }
  },

  fetchMyLoans: async () => {
    try {
      set({ loans: await studentApi.listMyLoans() });
    } catch {
      // Keep whatever is already cached on a transient failure.
    }
  },

  fetchLoanById: async (id) => {
    try {
      const loan = await loansApi.getLoan(id);
      set((s) => ({ loans: s.loans.some((l) => l.id === id) ? s.loans.map((l) => (l.id === id ? loan : l)) : [loan, ...s.loans] }));
      return loan;
    } catch {
      return undefined;
    }
  },

  issueBook: async (memberId, accessionNumber, copyBarcode) => {
    try {
      const loan = await loansApi.issueBook(memberId, accessionNumber, copyBarcode);
      set((s) => ({ loans: [loan, ...s.loans] }));
      return { success: true, loan };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Failed to issue book.') };
    }
  },

  returnBook: async (loanId) => {
    try {
      const { loan, fineAmount } = await loansApi.returnLoan(loanId);
      set((s) => ({ loans: s.loans.map((l) => (l.id === loanId ? loan : l)) }));
      return { success: true, loan, fineAmount };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Failed to return book.') };
    }
  },

  renewLoan: async (loanId) => {
    try {
      const loan = isStudent() ? await studentApi.renewMyLoan(loanId) : await loansApi.renewLoan(loanId);
      set((s) => ({ loans: s.loans.map((l) => (l.id === loanId ? loan : l)) }));
      return { success: true, loan };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Failed to renew loan.') };
    }
  },

  updateLoan: async (loanId, updates) => {
    try {
      const loan = await loansApi.updateLoan(loanId, updates);
      set((s) => ({ loans: s.loans.map((l) => (l.id === loanId ? loan : l)) }));
      return { success: true, loan };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Failed to update loan.') };
    }
  },

  getActiveByMember: (memberId) => get().loans.filter((l) => l.memberId === memberId && l.status === 'Active'),
  getHistoryByMember: (memberId) => get().loans.filter((l) => l.memberId === memberId),
  getOverdue: () => get().loans.filter((l) => l.status === 'Active' && overdueDays(l.dueDate) > 0),
  getIssuedToday: () => get().loans.filter((l) => l.issueDate === todayISO()),
  getActive: () => get().loans.filter((l) => l.status === 'Active'),
  getReturned: () => get().loans.filter((l) => l.status === 'Returned'),
}));
