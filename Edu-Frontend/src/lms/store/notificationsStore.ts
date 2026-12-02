import { create } from 'zustand';
import * as notificationsApi from '@/api/endpoints/notifications';
import type { ApiNotification } from '@/api/endpoints/notifications';

interface NotificationsState {
  notifications: ApiNotification[];
  unreadCount: number;
  fetchNotifications: () => Promise<void>;
  fetchUnreadCount: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
}

export const useNotificationsStore = create<NotificationsState>()((set, get) => ({
  notifications: [],
  unreadCount: 0,

  fetchNotifications: async () => {
    try {
      const notifications = await notificationsApi.listNotifications();
      set({ notifications });
    } catch {
      // Keep whatever is already in state on a transient failure.
    }
  },

  fetchUnreadCount: async () => {
    try {
      const unreadCount = await notificationsApi.getUnreadCount();
      set({ unreadCount });
    } catch {
      // ignore
    }
  },

  markRead: async (id) => {
    const notification = get().notifications.find((n) => n.id === id);
    if (!notification || notification.isRead) return;
    try {
      await notificationsApi.markRead(id);
      set((s) => ({
        notifications: s.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
        unreadCount: Math.max(0, s.unreadCount - 1),
      }));
    } catch {
      // ignore
    }
  },

  markAllRead: async () => {
    try {
      await notificationsApi.markAllRead();
      set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, isRead: true })), unreadCount: 0 }));
    } catch {
      // ignore
    }
  },
}));
