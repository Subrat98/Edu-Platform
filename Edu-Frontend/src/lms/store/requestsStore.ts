import { create } from 'zustand';
import { ApiError, type Query } from '@/api/client';
import * as requestsApi from '@/api/endpoints/requests';
import * as studentApi from '@/api/endpoints/studentCirculation';
import { useLoansStore } from '@/store/loansStore';
import { useSettingsStore } from '@/store/settingsStore';
import type { BookRequest } from '@/types';

type RequestResult = { success: true; request: BookRequest } | { success: false; error: string };

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

interface RequestsState {
  requests: BookRequest[];
  /** Staff: the full (filterable) request collection — review queue. */
  fetchRequests: (query?: Query) => Promise<void>;
  /** Student: only the signed-in student's own requests. */
  fetchMyRequests: () => Promise<void>;
  /** Always student-initiated — hits the student endpoint. */
  request: (memberId: string, accessionNumber: string) => Promise<RequestResult>;
  /** Only ever called from the student "My Requests" page today. */
  cancel: (id: string) => Promise<RequestResult>;
  /** Only ever called from the staff Requests review page. */
  approve: (id: string) => Promise<RequestResult>;
  reject: (id: string, reason?: string) => Promise<RequestResult>;
  hasOpenRequest: (memberId: string, accessionNumber: string) => boolean;
  countPending: () => number;
  /** Reads the (separately fetched) loansStore + settingsStore — the caller
   * is responsible for having loaded the relevant loans first. */
  isAtLoanLimit: (memberId: string) => boolean;
}

export const useRequestsStore = create<RequestsState>()((set, get) => ({
  requests: [],

  fetchRequests: async (query) => {
    try {
      set({ requests: await requestsApi.listRequests(query) });
    } catch {
      // Keep whatever is already cached on a transient failure.
    }
  },

  fetchMyRequests: async () => {
    try {
      set({ requests: await studentApi.listMyRequests() });
    } catch {
      // Keep whatever is already cached on a transient failure.
    }
  },

  request: async (_memberId, accessionNumber) => {
    try {
      const request = await studentApi.createMyRequest(accessionNumber);
      set((s) => ({ requests: [request, ...s.requests] }));
      return { success: true, request };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Failed to submit request.') };
    }
  },

  cancel: async (id) => {
    try {
      const request = await studentApi.cancelMyRequest(id);
      set((s) => ({ requests: s.requests.map((r) => (r.id === id ? request : r)) }));
      return { success: true, request };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Failed to cancel request.') };
    }
  },

  approve: async (id) => {
    try {
      const request = await requestsApi.approveRequest(id);
      set((s) => ({ requests: s.requests.map((r) => (r.id === id ? request : r)) }));
      return { success: true, request };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Failed to approve request.') };
    }
  },

  reject: async (id, reason) => {
    try {
      const request = await requestsApi.rejectRequest(id, reason);
      set((s) => ({ requests: s.requests.map((r) => (r.id === id ? request : r)) }));
      return { success: true, request };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Failed to reject request.') };
    }
  },

  hasOpenRequest: (memberId, accessionNumber) =>
    get().requests.some(
      (r) => r.memberId === memberId && r.accessionNumber === accessionNumber && (r.status === 'Pending' || r.status === 'Approved'),
    ),

  isAtLoanLimit: (memberId) => {
    const activeLoans = useLoansStore.getState().getActiveByMember(memberId);
    return activeLoans.length >= useSettingsStore.getState().settings.maxConcurrentLoans;
  },

  countPending: () => get().requests.filter((r) => r.status === 'Pending').length,
}));
