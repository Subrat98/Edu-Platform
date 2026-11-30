import type { ColumnDef } from '@tanstack/react-table';
import type { Fine } from '@/types';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { formatCurrency } from '@/utils/currency';
import { formatDate } from '@/utils/date';

interface FineColumnHandlers {
  onView: (fine: Fine) => void;
  onCollect?: (fine: Fine) => void;
  onWaive?: (fine: Fine) => void;
}

export function createFineColumns({ onView, onCollect, onWaive }: FineColumnHandlers): ColumnDef<Fine, unknown>[] {
  return [
    { accessorKey: 'id', header: 'Fine ID' },
    { accessorKey: 'memberName', header: 'Member' },
    { accessorKey: 'bookTitle', header: 'Book Title' },
    { accessorKey: 'overdueDays', header: 'Overdue Days' },
    {
      accessorKey: 'amount',
      header: 'Amount',
      cell: ({ row }) => <span className="font-medium">{formatCurrency(row.original.amount)}</span>,
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const isLive = Boolean(row.original.isAccruing || row.original.status === 'accruing' || row.original.status === 'Accruing');
        const status = row.original.status;
        const tone = isLive ? 'danger' : status === 'Pending' ? 'warning' : status === 'Collected' ? 'success' : 'neutral';
        return <Badge tone={tone}>{isLive ? 'accruing' : status}</Badge>;
      },
    },
    { accessorKey: 'createdDate', header: 'Date', cell: ({ row }) => formatDate(row.original.createdDate) },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row }) => {
        const isUnsettled =
          row.original.status === 'Pending' ||
          row.original.status === 'accruing' ||
          row.original.status === 'Accruing' ||
          Boolean(row.original.isAccruing);
        return (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => onView(row.original)}>
              View
            </Button>
            {onCollect && isUnsettled && (
              <Button size="sm" variant="primary" onClick={() => onCollect(row.original)}>
                Collect
              </Button>
            )}
            {onWaive && isUnsettled && (
              <Button size="sm" variant="ghost" onClick={() => onWaive(row.original)}>
                Waive
              </Button>
            )}
          </div>
        );
      },
    },
  ];
}
