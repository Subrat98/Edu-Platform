import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Clock, CheckCircle2, Bookmark } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/common/Button';
import { DataTable } from '@/components/tables/DataTable';
import { createReservationColumns, type ReservationRow } from '@/components/tables/columns/reservationColumns';
import { useConfirm } from '@/components/common/ConfirmDialogProvider';
import { useReservationsStore } from '@/store/reservationsStore';
import { useMembersStore } from '@/store/membersStore';
import { useBooksStore } from '@/store/booksStore';
import { useCan } from '@/access/useCan';
import { NewReservationModal } from '@/components/modals/NewReservationModal';
import type { ReservationStatus } from '@/types';

type FilterTab = 'All' | ReservationStatus;

export function ReservationsPage() {
  const reservations = useReservationsStore((s) => s.reservations);
  const fetchReservations = useReservationsStore((s) => s.fetchReservations);
  const cancel = useReservationsStore((s) => s.cancel);
  const members = useMembersStore((s) => s.members);
  const fetchMembers = useMembersStore((s) => s.fetchMembers);
  const books = useBooksStore((s) => s.books);
  const fetchBooks = useBooksStore((s) => s.fetchBooks);
  const confirm = useConfirm();

  const [activeTab, setActiveTab] = useState<FilterTab>('All');
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  useEffect(() => {
    void fetchReservations();
    if (members.length === 0) void fetchMembers();
    if (books.length === 0) void fetchBooks();
  }, [fetchReservations, fetchMembers, fetchBooks, members.length, books.length]);

  const counts = useMemo(() => {
    return {
      all: reservations.length,
      waiting: reservations.filter((r) => r.status === 'Waiting').length,
      ready: reservations.filter((r) => r.status === 'Ready').length,
      fulfilled: reservations.filter((r) => r.status === 'Fulfilled').length,
      cancelled: reservations.filter((r) => r.status === 'Cancelled').length,
      expired: reservations.filter((r) => r.status === 'Expired').length,
    };
  }, [reservations]);

  const rows: ReservationRow[] = useMemo(() => {
    const memberName = (id: string) => {
      const clean = id?.trim().toLowerCase();
      const m = members.find(
        (x) =>
          x.memberId?.toLowerCase() === clean ||
          x.id?.toLowerCase() === clean ||
          x.rollNumber?.toLowerCase() === clean,
      );
      return m?.name ?? id;
    };

    let filtered = reservations;
    if (activeTab !== 'All') {
      filtered = filtered.filter((r) => r.status === activeTab);
    }

    return [...filtered]
      .sort((a, b) => (a.reservedDate < b.reservedDate ? 1 : -1))
      .map((r) => ({ ...r, memberName: memberName(r.memberId) }));
  }, [reservations, members, activeTab]);

  async function handleCancel(reservation: ReservationRow) {
    const ok = await confirm({
      title: 'Cancel this reservation?',
      description: `${reservation.memberName}'s reservation for "${reservation.bookTitle}" will be cancelled.`,
      confirmLabel: 'Cancel Reservation',
      tone: 'danger',
    });
    if (ok) {
      const result = await cancel(reservation.id);
      if (result.success) {
        toast.success('Reservation cancelled.');
      } else {
        toast.error(result.error);
      }
    }
  }

  const can = useCan();
  const canCreate = can('reservations', 'create');
  const canEdit = can('reservations', 'edit');
  const columns = useMemo(() => createReservationColumns({ onCancel: canEdit ? handleCancel : undefined }), [canEdit]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reservations"
        description="Patron waitlist management for fully issued titles. When a reserved book is returned at the desk, it automatically becomes Ready for collection."
        actions={
          canCreate ? (
            <Button variant="primary" onClick={() => setIsNewModalOpen(true)}>
              <Plus className="mr-1.5 size-4" /> New Reservation
            </Button>
          ) : undefined
        }
      />

      {/* Workflow Explanatory Card */}
      <div className="rounded-xl border border-secondary-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
              <Bookmark className="size-5" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-ink">How Reservations Work in the Library</h4>
              <p className="mt-0.5 text-xs text-secondary-600 leading-relaxed">
                • <strong>When used:</strong> Only when <strong>all copies are checked out (0 available)</strong>. (If a copy is available on shelf, issue or request it directly).<br />
                • <strong>Queue & Hold:</strong> Waiting patrons enter a FIFO queue. When an issued copy is returned at Circulation, it transitions to <strong>Ready</strong> and is held for pickup.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-center">
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 border border-amber-200">
              <Clock className="size-3.5 text-amber-600" />
              Waiting: {counts.waiting}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 border border-emerald-200">
              <CheckCircle2 className="size-3.5 text-emerald-600" />
              Ready for Pickup: {counts.ready}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-secondary-200 pb-2">
        {(['All', 'Waiting', 'Ready', 'Fulfilled', 'Cancelled', 'Expired'] as FilterTab[]).map((tab) => {
          const count =
            tab === 'All'
              ? counts.all
              : tab === 'Waiting'
              ? counts.waiting
              : tab === 'Ready'
              ? counts.ready
              : tab === 'Fulfilled'
              ? counts.fulfilled
              : tab === 'Cancelled'
              ? counts.cancelled
              : counts.expired;

          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-primary-600 text-white shadow-xs'
                  : 'text-secondary-600 hover:bg-secondary-100 hover:text-ink'
              }`}
            >
              <span>{tab}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-secondary-200 text-secondary-700'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search by member, roll number, or book title..."
        emptyState={{
          title: activeTab === 'All' ? 'No reservations found' : `No ${activeTab.toLowerCase()} reservations`,
          description:
            activeTab === 'All'
              ? 'No members currently have books reserved. Click "New Reservation" above to place a reservation for a fully issued title.'
              : `There are currently no reservations with status "${activeTab}".`,
        }}
      />

      <NewReservationModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onCreated={() => void fetchReservations()}
      />
    </div>
  );
}
