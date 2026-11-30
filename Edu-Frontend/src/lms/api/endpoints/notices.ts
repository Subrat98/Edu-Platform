import { listAll, request } from '@/api/client';
import type { Notice } from '@/types';

export function listNotices(): Promise<Notice[]> {
  return listAll<Notice>('notices/');
}

export function getLiveNotices(): Promise<Notice[]> {
  return request<Notice[]>('notices/live/');
}

export function getNotice(id: string): Promise<Notice> {
  return request<Notice>(`notices/${id}/`);
}

export type NoticeInput = Omit<Notice, 'id' | 'createdBy'>;

export function createNotice(input: NoticeInput): Promise<Notice> {
  return request<Notice>('notices/', { method: 'POST', body: input });
}

export function updateNotice(id: string, input: Partial<NoticeInput>): Promise<Notice> {
  return request<Notice>(`notices/${id}/`, { method: 'PATCH', body: input });
}

export function deleteNotice(id: string): Promise<void> {
  return request<void>(`notices/${id}/`, { method: 'DELETE' });
}
