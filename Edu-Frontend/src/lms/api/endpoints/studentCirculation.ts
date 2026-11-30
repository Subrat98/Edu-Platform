import { listAll, request } from '@/api/client';
import type { BookRequest, Fine, Loan, Member, Reservation } from '@/types';

/** The authenticated student's own Member record — there is no self-service
 * equivalent of GET /api/members/ (that list is module-gated to staff). */
export function getMyProfile(): Promise<Member> {
  return request<Member>('student/profile/');
}

export function listMyLoans(): Promise<Loan[]> {
  return listAll<Loan>('student/loans/');
}

export function renewMyLoan(loanId: string): Promise<Loan> {
  return request<Loan>(`student/loans/${loanId}/renew/`, { method: 'POST' });
}

export interface StudentFinesResponse {
  unpaidTotal: number;
  accruingTotal: number;
  grandTotal: number;
  lines: Fine[];
  results?: Fine[];
  count?: number;
}

export async function getMyFinesSummary(): Promise<StudentFinesResponse> {
  const res = await request<StudentFinesResponse>('student/fines/');
  const rawLines = res.lines ?? res.results ?? [];
  const lines: Fine[] = rawLines.map((line) => ({
    ...line,
    amount: Number(line.amount),
  }));
  return {
    unpaidTotal: Number(res.unpaidTotal ?? 0),
    accruingTotal: Number(res.accruingTotal ?? 0),
    grandTotal: Number(res.grandTotal ?? 0),
    lines,
  };
}

export async function listMyFines(): Promise<Fine[]> {
  const summary = await getMyFinesSummary();
  return summary.lines;
}

export function listMyReservations(): Promise<Reservation[]> {
  return listAll<Reservation>('student/reservations/');
}

export function createMyReservation(accessionNumber: string): Promise<Reservation> {
  return request<Reservation>('student/reservations/', { method: 'POST', body: { accessionNumber } });
}

export function cancelMyReservation(id: string): Promise<Reservation> {
  return request<Reservation>(`student/reservations/${id}/cancel/`, { method: 'POST' });
}

export function listMyRequests(): Promise<BookRequest[]> {
  return listAll<BookRequest>('student/requests/');
}

export function createMyRequest(accessionNumber: string): Promise<BookRequest> {
  return request<BookRequest>('student/requests/', { method: 'POST', body: { accessionNumber } });
}

export function cancelMyRequest(id: string): Promise<BookRequest> {
  return request<BookRequest>(`student/requests/${id}/cancel/`, { method: 'POST' });
}
