import { listAll, request } from '@/api/client';

export interface ApiNotification {
  id: string;
  type: string;
  message: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  relatedObjectId?: string | null;
}

export function listNotifications(): Promise<ApiNotification[]> {
  return listAll<ApiNotification>('notifications/');
}

export function getUnreadCount(): Promise<number> {
  return request<{ count: number }>('notifications/unread-count/').then((r) => r.count);
}

export function markRead(id: string): Promise<ApiNotification> {
  return request<ApiNotification>(`notifications/${id}/mark-read/`, { method: 'POST' });
}

export function markAllRead(): Promise<number> {
  return request<{ updated: number }>('notifications/mark-all-read/', { method: 'POST' }).then((r) => r.updated);
}
