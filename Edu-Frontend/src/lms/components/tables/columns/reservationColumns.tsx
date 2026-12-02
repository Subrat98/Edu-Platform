import type { ColumnDef } from '@tanstack/react-table';
import type { Reservation } from '@/types';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { formatDate } from '@/utils/date';

export interface ReservationRow extends Reservation {
  memberName: string;
}

interface ReservationColumnHandlers {
  onCancel?: (reservation: ReservationRow) => void;
}

const STATUS_TONE: Record<Reservation['status'], 'success' | 'warning' | 'neutral' | 'danger'> = {
  Waiting: 'warning',
  Ready: 'success',
  Expired: 'neutral',
  Cancelled: 'neutral',
  Fulfilled: 'success',
};

export function createReservationColumns({ onCancel }: ReservationColumnHandlers): ColumnDef<ReservationRow, unknown>[] {
  return [
    {
      accessorKey: 'memberName',
      header: 'Member',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-ink text-sm">{row.original.memberName}</p>
          <p className="font-mono text-xs text-secondary-500">{row.original.memberId}</p>
        </div>
      ),
    },
    {
      accessorKey: 'bookTitle',
      header: 'Book Title & Accession',
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-ink text-sm">{row.original.bookTitle}</p>
          <p className="font-mono text-xs text-secondary-500">{row.original.accessionNumber}</p>
        </div>
      ),
    },
    {
      accessorKey: 'queuePosition',
      header: 'Queue Position',
      cell: ({ row }) => (
        <span className="inline-flex items-center rounded-full bg-secondary-100 px-2.5 py-0.5 text-xs font-semibold text-secondary-800">
          #{row.original.queuePosition}
        </span>
      ),
    },
    {
      accessorKey: 'reservedDate',
      header: 'Reserved On',
      cell: ({ row }) => formatDate(row.original.reservedDate),
    },
    {
      accessorKey: 'expiryDate',
      header: 'Hold Expires',
      cell: ({ row }) =>
        row.original.status === 'Ready' && row.original.expiryDate ? (
          <div>
            <p className="font-medium text-xs text-success-800">{formatDate(row.original.expiryDate)}</p>
            <span className="text-[11px] text-success-600">Held at desk</span>
          </div>
        ) : (
          <span className="text-secondary-400 text-xs">-</span>
        ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <Badge tone={STATUS_TONE[row.original.status]}>{row.original.status}</Badge>,
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row }) =>
        onCancel &&
        (row.original.status === 'Waiting' || row.original.status === 'Ready') && (
          <Button size="sm" variant="outline" onClick={() => onCancel(row.original)}>
            Cancel
          </Button>
        ),
    },
  ];
}
