import { listAll, request, type Query } from '@/api/client';
import type { Reservation } from '@/types';

export function listReservations(query?: Query): Promise<Reservation[]> {
  return listAll<Reservation>('reservations/', query);
}

export function createReservation(memberId: string, accessionNumber: string): Promise<Reservation> {
  return request<Reservation>('reservations/', { method: 'POST', body: { memberId, accessionNumber } });
}

export function cancelReservation(id: string): Promise<Reservation> {
  return request<Reservation>(`reservations/${id}/cancel/`, { method: 'POST' });
}
