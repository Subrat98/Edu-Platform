import { create } from 'zustand';
import { ApiError, type Query } from '@/api/client';
import * as reservationsApi from '@/api/endpoints/reservations';
import * as studentApi from '@/api/endpoints/studentCirculation';
import { useAuthStore } from '@/store/authStore';
import type { Reservation } from '@/types';

function isStudent(): boolean {
  return useAuthStore.getState().currentUser?.role === 'student';
}

type Result = { success: true; reservation: Reservation } | { success: false; error: string };

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

interface ReservationsState {
  reservations: Reservation[];
  /** Staff: the full (filterable) reservation collection. */
  fetchReservations: (query?: Query) => Promise<void>;
  /** Student: only the signed-in student's own reservations. */
  fetchMyReservations: () => Promise<void>;
  /** Always student-initiated in this app today (desk-assisted reservation
   * creation isn't exposed in the staff UI) — hits the student endpoint. */
  reserve: (memberId: string, accessionNumber: string) => Promise<Result>;
  /** Only ever called from the staff Reservations page today. */
  cancel: (id: string) => Promise<Result>;
  hasPendingReservation: (accessionNumber: string) => boolean;
}

export const useReservationsStore = create<ReservationsState>()((set, get) => ({
  reservations: [],

  fetchReservations: async (query) => {
    try {
      set({ reservations: await reservationsApi.listReservations(query) });
    } catch {
      // Keep whatever is already cached on a transient failure.
    }
  },

  fetchMyReservations: async () => {
    try {
      set({ reservations: await studentApi.listMyReservations() });
    } catch {
      // Keep whatever is already cached on a transient failure.
    }
  },

  reserve: async (memberId, accessionNumber) => {
    try {
      const reservation = isStudent()
        ? await studentApi.createMyReservation(accessionNumber)
        : await reservationsApi.createReservation(memberId, accessionNumber);
      set((s) => ({ reservations: [reservation, ...s.reservations] }));
      return { success: true, reservation };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Failed to place reservation.') };
    }
  },

  cancel: async (id) => {
    try {
      const reservation = await reservationsApi.cancelReservation(id);
      set((s) => ({ reservations: s.reservations.map((r) => (r.id === id ? reservation : r)) }));
      return { success: true, reservation };
    } catch (error) {
      return { success: false, error: errorMessage(error, 'Failed to cancel reservation.') };
    }
  },

  hasPendingReservation: (accessionNumber) =>
    get().reservations.some((r) => r.accessionNumber === accessionNumber && r.status === 'Waiting'),
}));
