import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, BookCheck, BookMarked, Gift, LogOut, Megaphone, Menu, PackageCheck, Search, User as UserIcon, Wallet, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useCan } from '@/access/useCan';
import { useNotificationsStore } from '@/store/notificationsStore';
import type { ApiNotification } from '@/api/endpoints/notifications';
import type { ActivityItem } from '@/utils/activity';
import { formatDate, formatDateTime } from '@/utils/date';
import { Avatar } from '@/components/common/Avatar';
import { useClickOutside } from '@/hooks/useClickOutside';
import { ROUTES } from '@/routes/routePaths';
import { cn } from '@/utils/cn';
import { NoticeDetailsModal } from '@/components/notices/NoticeDetailsModal';
import * as noticesApi from '@/api/endpoints/notices';
import { useNoticesStore } from '@/store/noticesStore';
import type { Notice } from '@/types';

interface NavbarProps {
  title: string;
  onMenuClick: () => void;
  searchRoute?: string;
  searchPlaceholder?: string;
  activities: ActivityItem[];
  alertCount?: number;
}

const NOTIFICATION_ICON: Record<string, LucideIcon> = {
  LOAN_DUE_SOON: AlertTriangle,
  LOAN_OVERDUE: AlertTriangle,
  RESERVATION_READY: PackageCheck,
  REQUEST_APPROVED: BookCheck,
  REQUEST_REJECTED: XCircle,
  FINE_CREATED: Wallet,
  MEMBER_BLOCKED: XCircle,
  NOTICE_PUBLISHED: Megaphone,
  LOAN_ISSUED: Gift,
  LOAN_RETURNED: BookCheck,
};

export function Navbar({ title, onMenuClick, searchRoute, searchPlaceholder = 'Search books, members...', activities, alertCount }: NavbarProps) {
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.currentUser);
  const logout = useAuthStore((s) => s.logout);
  const can = useCan();
  // Library search and activity feed are only for students and staff who may view the catalogue.
  const canSeeLibrary = currentUser?.role === 'student' || can('books', 'view');

  const notifications = useNotificationsStore((s) => s.notifications);
  const unreadCount = useNotificationsStore((s) => s.unreadCount);
  const fetchNotifications = useNotificationsStore((s) => s.fetchNotifications);
  const fetchUnreadCount = useNotificationsStore((s) => s.fetchUnreadCount);
  const markRead = useNotificationsStore((s) => s.markRead);
  const markAllRead = useNotificationsStore((s) => s.markAllRead);

  const location = useLocation();

  useEffect(() => {
    void fetchNotifications();
    void fetchUnreadCount();
    const interval = setInterval(() => {
      void fetchNotifications();
      void fetchUnreadCount();
    }, 15000);
    return () => clearInterval(interval);
  }, [location.pathname, fetchNotifications, fetchUnreadCount]);

  const effectiveAlertCount = alertCount ?? unreadCount;

  const [selectedNotice, setSelectedNotice] = useState<Notice | null>(null);
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);

  async function handleNotificationClick(n: ApiNotification) {
    if (!n.isRead) void markRead(n.id);
    setNotifOpen(false);

    if (n.type === 'NOTICE_PUBLISHED') {
      let notice: Notice | undefined;
      const { notices, liveNotices } = useNoticesStore.getState();
      if (n.relatedObjectId) {
        notice =
          notices.find((item) => item.id === n.relatedObjectId) ??
          liveNotices.find((item) => item.id === n.relatedObjectId);
        if (!notice) {
          try {
            notice = await noticesApi.getNotice(n.relatedObjectId);
          } catch {
            // fallback
          }
        }
      }
      if (notice) {
        setSelectedNotice(notice);
        setNoticeModalOpen(true);
      } else {
        navigate(currentUser?.role === 'student' ? ROUTES.studentNotices : ROUTES.notices);
      }
      return;
    }

    if (n.type === 'LOAN_ISSUED' || n.type === 'LOAN_DUE_SOON' || n.type === 'LOAN_OVERDUE' || n.type === 'LOAN_RETURNED') {
      const targetUrl =
        currentUser?.role === 'student'
          ? `${ROUTES.studentMyBooks}?highlight=${n.relatedObjectId ?? ''}`
          : `${ROUTES.myBooks}?highlight=${n.relatedObjectId ?? ''}`;
      navigate(targetUrl);
      return;
    }

    if (n.type === 'REQUEST_APPROVED' || n.type === 'REQUEST_REJECTED') {
      navigate(
        currentUser?.role === 'student'
          ? `${ROUTES.studentRequests}?highlight=${n.relatedObjectId ?? ''}`
          : `${ROUTES.requests}?highlight=${n.relatedObjectId ?? ''}`,
      );
      return;
    }

    if (n.type === 'RESERVATION_READY') {
      navigate(currentUser?.role === 'student' ? ROUTES.studentDashboard : ROUTES.reservations);
      return;
    }

    if (n.type === 'FINE_CREATED') {
      navigate(currentUser?.role === 'student' ? ROUTES.studentFines : ROUTES.fines);
      return;
    }

    if (n.type === 'MEMBER_BLOCKED') {
      navigate(currentUser?.role === 'student' ? ROUTES.studentProfile : ROUTES.members);
      return;
    }
  }

  const [searchValue, setSearchValue] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useClickOutside(notifRef, () => setNotifOpen(false), notifOpen);
  useClickOutside(profileRef, () => setProfileOpen(false), profileOpen);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!searchRoute || !searchValue.trim()) return;
    navigate(`${searchRoute}?q=${encodeURIComponent(searchValue.trim())}`);
  }

  function handleLogout() {
    logout();
    navigate(ROUTES.login);
  }

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 flex-none items-center gap-3 border-b border-secondary-100 bg-white px-4 sm:px-6">
      <button
        onClick={onMenuClick}
        className="rounded-lg p-2 text-secondary-500 hover:bg-secondary-100 lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="size-5" />
      </button>

      <p className="hidden truncate text-base font-semibold text-ink sm:block">{title}</p>

      {searchRoute && canSeeLibrary && (
        <form onSubmit={handleSearchSubmit} className="ml-2 hidden flex-1 max-w-md md:block">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-500" />
            <input
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full rounded-lg border border-secondary-200 bg-secondary-50 py-2 pl-9 pr-3 text-sm focus:border-primary-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>
        </form>
      )}

      <div className="ml-auto flex items-center gap-1.5">
        {canSeeLibrary && (
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setNotifOpen((v) => !v)}
              className="relative rounded-lg p-2 text-secondary-500 hover:bg-secondary-100"
              aria-label={effectiveAlertCount > 0 ? `Notifications (${effectiveAlertCount} alerts)` : 'Notifications'}
            >
              <Bell className="size-5" />
              {effectiveAlertCount > 0 && (
                <span
                  aria-label={`${effectiveAlertCount} unread alerts`}
                  className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-500 px-1 text-[10px] font-bold text-white shadow-xs ring-2 ring-white"
                >
                  {effectiveAlertCount > 99 ? '99+' : effectiveAlertCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 z-40 mt-2 w-80 rounded-xl border border-secondary-100 bg-white shadow-lg">
                <div className="flex items-center justify-between border-b border-secondary-100 bg-secondary-50/60 px-4 py-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-secondary-600">
                    Notifications{unreadCount > 0 ? ` (${unreadCount})` : ''}
                  </p>
                  {unreadCount > 0 && (
                    <button
                      onClick={() => void markAllRead()}
                      className="text-[11px] font-medium text-primary-600 hover:text-primary-700 hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-secondary-500">No notifications</p>
                  ) : (
                    notifications.slice(0, 10).map((n) => {
                      const Icon = NOTIFICATION_ICON[n.type] ?? Bell;
                      return (
                        <button
                          key={n.id}
                          onClick={() => handleNotificationClick(n)}
                          className={cn(
                            'flex w-full items-start justify-between gap-3 border-b border-secondary-50 px-4 py-3 text-left last:border-0 hover:bg-secondary-50/60',
                            !n.isRead && 'bg-primary-50/40',
                          )}
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <Icon className={cn('mt-0.5 size-4 flex-none', n.isRead ? 'text-secondary-400' : 'text-primary-600')} />
                            <div className="min-w-0 flex-1">
                              <p className={cn('text-sm', n.isRead ? 'text-secondary-600' : 'font-medium text-ink')}>{n.message}</p>
                              <p className="text-xs text-secondary-500">{formatDateTime(n.createdAt)}</p>
                            </div>
                          </div>
                          {!n.isRead && (
                            <span
                              className="ml-2 mt-1.5 size-2 flex-none rounded-full bg-danger-500 ring-2 ring-danger-100"
                              title="Unread"
                              aria-label="Unread notification"
                            />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="border-b border-t border-secondary-100 px-4 py-2.5">
                  <p className="text-xs font-semibold text-secondary-700">Recent Activity</p>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {activities.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-secondary-500">No recent activity</p>
                  ) : (
                    activities.map((activity) => (
                      <div key={activity.id} className="flex gap-3 border-b border-secondary-50 px-4 py-3 last:border-0">
                        <activity.icon className="mt-0.5 size-4 flex-none text-accent-500" />
                        <div className="min-w-0">
                          <p className="truncate text-sm text-secondary-700">{activity.message}</p>
                          <p className="text-xs text-secondary-500">{formatDate(activity.date)}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setProfileOpen((v) => !v)}
            aria-label={`Account menu for ${currentUser?.name ?? 'user'}`}
            aria-expanded={profileOpen}
            className={cn(
              'flex items-center gap-2 rounded-lg p-1.5 hover:bg-secondary-100',
              profileOpen && 'bg-secondary-100',
            )}
          >
            <Avatar name={currentUser?.name ?? 'User'} size="sm" />
            <span className="hidden text-sm font-medium text-ink sm:block">{currentUser?.name}</span>
          </button>
          {profileOpen && (
            <div className="absolute right-0 z-40 mt-2 w-52 rounded-xl border border-secondary-100 bg-white py-1 shadow-lg">
              <div className="border-b border-secondary-100 px-3 py-2">
                <p className="truncate text-sm font-medium text-ink">{currentUser?.name}</p>
                <p className="truncate text-xs capitalize text-secondary-500">{currentUser?.role}</p>
              </div>
              <button
                onClick={() => {
                  setProfileOpen(false);
                  navigate(currentUser?.role === 'student' ? ROUTES.studentProfile : ROUTES.profile);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-secondary-600 hover:bg-secondary-50"
              >
                <UserIcon className="size-4" /> Profile
              </button>
              <button
                onClick={() => {
                  setProfileOpen(false);
                  navigate(currentUser?.role === 'student' ? ROUTES.studentMyBooks : ROUTES.myBooks);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-secondary-600 hover:bg-secondary-50"
              >
                <BookMarked className="size-4" /> My Borrowed Books
              </button>
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-danger-600 hover:bg-danger-50"
              >
                <LogOut className="size-4" /> Logout
              </button>
            </div>
          )}
        </div>
      </div>
      <NoticeDetailsModal
        notice={selectedNotice}
        isOpen={noticeModalOpen}
        onClose={() => setNoticeModalOpen(false)}
      />
    </header>
  );
}
