import type { ColumnDef } from '@tanstack/react-table';
import { Eye, FileCheck, Pencil, Trash2 } from 'lucide-react';
import type { Member, Role } from '@/types';
import { Badge } from '@/components/common/Badge';
import { ROLE_META } from '@/access/permissions';
import { getRoleBadgeTone } from '@/components/forms/MemberForm';
import { formatCurrency } from '@/utils/currency';
import { cn } from '@/utils/cn';

export interface MemberRow extends Member {
  totalBooksIssued: number;
  outstandingFine: number;
}

interface MemberColumnHandlers {
  onView: (member: MemberRow) => void;
  onEdit?: (member: MemberRow) => void;
  onDelete?: (member: MemberRow) => void;
  onDownloadNoc?: (member: MemberRow) => void;
}

export function createMemberColumns({
  onView,
  onEdit,
  onDelete,
  onDownloadNoc,
}: MemberColumnHandlers): ColumnDef<MemberRow, unknown>[] {
  return [
    { accessorKey: 'memberId', header: 'Member ID' },
    { accessorKey: 'name', header: 'Name' },
    {
      accessorKey: 'role',
      header: 'Role',
      cell: ({ row }) => {
        const role = (row.original.role || 'student') as Role;
        const label = ROLE_META[role]?.label ?? (role.charAt(0).toUpperCase() + role.slice(1));
        return <Badge tone={getRoleBadgeTone(role)}>{label}</Badge>;
      },
    },
    { accessorKey: 'rollNumber', header: 'Roll / ID' },
    { accessorKey: 'department', header: 'Department' },
    { accessorKey: 'totalBooksIssued', header: 'Books Issued' },
    {
      accessorKey: 'outstandingFine',
      header: 'Outstanding Fine',
      cell: ({ row }) => (
        <span className={row.original.outstandingFine > 0 ? 'font-medium text-danger-600' : 'text-secondary-500'}>
          {formatCurrency(row.original.outstandingFine)}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const status = row.original.status;
        const tone = status === 'Active' ? 'success' : status === 'Suspended' ? 'danger' : 'neutral';
        return <Badge tone={tone}>{status}</Badge>;
      },
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row }) => {
        const isNocReady = row.original.totalBooksIssued === 0 && row.original.outstandingFine === 0;

        return (
          <div className="flex items-center gap-1">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onView(row.original);
              }}
              className="rounded-lg p-1.5 text-secondary-500 hover:bg-secondary-100 hover:text-primary-500"
              aria-label="View member"
              title="View member details"
            >
              <Eye className="size-4" />
            </button>

            {onDownloadNoc && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDownloadNoc(row.original);
                }}
                className={cn(
                  'rounded-lg p-1.5 transition-colors',
                  isNocReady
                    ? 'text-success-600 hover:bg-success-50 hover:text-success-700'
                    : 'text-secondary-400 hover:bg-secondary-100 hover:text-secondary-600',
                )}
                aria-label="Download NOC"
                title={
                  isNocReady
                    ? 'Download Library NOC (PDF)'
                    : 'NOC not ready: student has active books or pending fines'
                }
              >
                <FileCheck className="size-4" />
              </button>
            )}

            {onEdit && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(row.original);
                }}
                className="rounded-lg p-1.5 text-secondary-500 hover:bg-secondary-100 hover:text-primary-500"
                aria-label="Edit member"
                title="Edit member"
              >
                <Pencil className="size-4" />
              </button>
            )}

            {onDelete && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(row.original);
                }}
                className="rounded-lg p-1.5 text-secondary-500 hover:bg-danger-50 hover:text-danger-600"
                aria-label="Delete member"
                title="Delete Member"
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
        );
      },
    },
  ];
}
