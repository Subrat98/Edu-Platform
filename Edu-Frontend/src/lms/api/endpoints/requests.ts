import { listAll, request, type Query } from '@/api/client';
import type { BookRequest } from '@/types';

export function listRequests(query?: Query): Promise<BookRequest[]> {
  return listAll<BookRequest>('requests/', query);
}

export function approveRequest(id: string): Promise<BookRequest> {
  return request<BookRequest>(`requests/${id}/approve/`, { method: 'POST' });
}

export function rejectRequest(id: string, reason?: string): Promise<BookRequest> {
  return request<BookRequest>(`requests/${id}/reject/`, { method: 'POST', body: { reason } });
}
