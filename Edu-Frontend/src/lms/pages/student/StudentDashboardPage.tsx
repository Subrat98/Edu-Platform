import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookMarked, Clock3, Megaphone, Wallet } from 'lucide-react';
import { StatCard } from '@/components/common/StatCard';
import { Badge } from '@/components/common/Badge';
import { EmptyState } from '@/components/common/EmptyState';
import { StudentDashboardBanner } from '@/components/dashboard/StudentDashboardBanner';
import { NoticeDetailsModal } from '@/components/notices/NoticeDetailsModal';
import { useCurrentMember } from '@/hooks/useCurrentMember';
import { useLoansStore } from '@/store/loansStore';
import { useFinesStore } from '@/store/finesStore';
import { useReservationsStore } from '@/store/reservationsStore';
import { useRequestsStore } from '@/store/requestsStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useNoticesStore } from '@/store/noticesStore';
import type { Notice } from '@/types';
import { formatCurrency } from '@/utils/currency';
import { formatDate, overdueDays, daysUntil } from '@/utils/date';
import { ROUTES } from '@/routes/routePaths';

export function StudentDashboardPage() {
  const navigate = useNavigate();
  const member = useCurrentMember();
  const loans = useLoansStore((s) => s.loans);
  const fines = useFinesStore((s) => s.fines);
  const reservations = useReservationsStore((s) => s.reservations);
  const requests = useRequestsStore((s) => s.requests);
  const fetchMyRequests = useRequestsStore((s) => s.fetchMyRequests);
  const liveNotices = useNoticesStore((s) => s.liveNotices);
  const fetchLiveNotices = useNoticesStore((s) => s.fetchLiveNotices);
  const dueReminderLeadDays = useSettingsStore((s) => s.settings.dueReminderLeadDays ?? 2);

  useEffect(() => {
    void fetchLiveNotices();
    void fetchMyRequests();
  }, [fetchLiveNotices, fetchMyRequests]);

  const activeLoans = useMemo(
    () => (member ? loans.filter((l) => l.memberId === member.memberId && l.status === 'Active') : []),
    [loans, member],
  );

  const overdueLoans = useMemo(
    () => activeLoans.filter((l) => overdueDays(l.dueDate) > 0),
    [activeLoans],
  );

  const dueSoonLoans = useMemo(
    () =>
      activeLoans.filter((l) => {
        const days = daysUntil(l.dueDate);
        return days >= 0 && days <= dueReminderLeadDays;
      }),
    [activeLoans, dueReminderLeadDays],
  );

  const readyReservations = useMemo(
    () =>
      member
        ? reservations.filter((r) => r.memberId === member.memberId && r.status === 'Ready')
        : [],
    [reservations, member],
  );

  const approvedRequests = useMemo(
    () =>
      member
        ? requests.filter((r) => r.memberId === member.memberId && r.status === 'Approved')
        : [],
    [requests, member],
  );

  const outstandingFine = useMemo(
    () =>
      member
        ? fines
            .filter((f) => f.memberId === member.memberId && (f.status === 'Pending' || f.status === 'accruing' || f.status === 'Accruing' || f.isAccruing))
            .reduce((sum, f) => sum + Number(f.amount), 0)
        : 0,
    [fines, member],
  );

  const recentNotices = useMemo(
    () =>
      [...liveNotices]
        .sort((a, b) => (a.publishDate < b.publishDate ? 1 : -1))
        .slice(0, 3),
    [liveNotices],
  );

  const [selectedNotice, setSelectedNotice] = useState<Notice | null>(null);
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);

  // const isNocEligible = activeLoans.length === 0 && outstandingFine === 0;

  if (!member) {
    return (
      <EmptyState
        title="Member record not found"
        description="Your student membership record could not be located. Please contact the library desk."
      />
    );
  }

  return (
    <div className="space-y-6">
      <StudentDashboardBanner
        overdueCount={overdueLoans.length}
        dueSoonCount={dueSoonLoans.length}
        readyReservationsCount={readyReservations.length}
        readyRequestsCount={approvedRequests.length}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Books Issued"
          value={activeLoans.length}
          icon={BookMarked}
          accent="primary"
          onClick={() => navigate(ROUTES.studentMyBooks)}
        />
        <StatCard
          title="Next Due Date"
          value={activeLoans.length > 0 ? formatDate([...activeLoans].sort((a, b) => (a.dueDate > b.dueDate ? 1 : -1))[0].dueDate) : 'None'}
          icon={Clock3}
          accent={overdueLoans.length > 0 ? 'danger' : dueSoonLoans.length > 0 ? 'accent' : 'primary'}
          onClick={activeLoans.length > 0 ? () => navigate(ROUTES.studentMyBooks) : undefined}
        />
        <StatCard
          title="Outstanding Fine"
          value={formatCurrency(outstandingFine)}
          icon={Wallet}
          accent={outstandingFine > 0 ? 'danger' : 'success'}
          onClick={() => navigate(ROUTES.studentFines)}
        />
      </div>

      {/* Library Clearance Status Banner for Student (Download is staff-only) */}
      {/*isNocEligible && (
        <div className="flex items-center gap-3 rounded-xl border border-success-200 bg-success-50/70 p-4 shadow-2xs">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success-600 text-white shadow-xs">
            <FileCheck className="size-5" />
          </div>
          <div>
            <p className="font-semibold text-sm text-success-900">
              Library Clearance Status: Cleared (No Dues)
            </p>
            <p className="text-xs text-success-700">
              You have returned all library books and have zero outstanding dues. Official Library Clearance Certificates (NOC) are issued directly by the library staff.
            </p>
          </div>
        </div>
      )*/}

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
          {approvedRequests.length > 0 && (
            <div className="mb-4 rounded-lg border border-accent-200 bg-accent-50/70 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-accent-900">
                  Ready for Pickup ({approvedRequests.length})
                </span>
                <Link to={ROUTES.studentRequests} className="text-[11px] font-medium text-accent-700 hover:underline">
                  View Requests &rarr;
                </Link>
              </div>
              <p className="mt-0.5 text-[11px] text-accent-700">
                Your request was approved. Collect at the desk to complete checkout.
              </p>
              <ul className="mt-2 space-y-1">
                {approvedRequests.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between rounded bg-white px-2 py-1 text-xs border border-accent-100"
                  >
                    <span className="font-medium text-ink truncate mr-2">{r.bookTitle}</span>
                    <Badge tone="accent">Pickup at Desk</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Books Currently Issued</h3>
            <Link to={ROUTES.studentMyBooks} className="text-xs font-medium text-primary-500 hover:text-primary-600">
              View all
            </Link>
          </div>
          {activeLoans.length === 0 ? (
            <p className="text-sm text-secondary-500">You have no books issued right now.</p>
          ) : (
            <ul className="space-y-2">
              {activeLoans.map((loan) => {
                const days = overdueDays(loan.dueDate);
                return (
                  <li key={loan.id} className="flex items-center justify-between rounded-lg border border-secondary-100 p-2.5 text-sm">
                    <span className="font-medium text-ink">{loan.bookTitle}</span>
                    {days > 0 ? (
                      <Badge tone="danger">Overdue {days}d</Badge>
                    ) : (
                      <span className="text-xs text-secondary-500">Due {formatDate(loan.dueDate)}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">
              <Megaphone className="mr-1.5 inline size-4 text-accent-500" />
              Recent Notices
            </h3>
            <Link to={ROUTES.studentNotices} className="text-xs font-medium text-primary-500 hover:text-primary-600">
              View all
            </Link>
          </div>
          {recentNotices.length === 0 ? (
            <p className="text-sm text-secondary-500">No notices at the moment.</p>
          ) : (
            <ul className="space-y-3">
              {recentNotices.map((notice) => (
                <li key={notice.id} className="border-b border-secondary-50 pb-3 last:border-0 last:pb-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedNotice(notice);
                        setNoticeModalOpen(true);
                      }}
                      className="text-left text-sm font-medium text-ink hover:text-primary-600 hover:underline"
                    >
                      {notice.title}
                    </button>
                    {notice.isDefault && (
                      <Badge tone="accent" withDot={false}>
                        Default
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-secondary-500">
                    {notice.isDefault ? 'Standing Notice' : formatDate(notice.publishDate)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <NoticeDetailsModal
        notice={selectedNotice}
        isOpen={noticeModalOpen}
        onClose={() => setNoticeModalOpen(false)}
      />
    </div>
  );
}
