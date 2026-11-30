import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/common/Button';
import { DataTable } from '@/components/tables/DataTable';
import { createLoanColumns, type LoanRow } from '@/components/tables/columns/loanColumns';
import { EditAssignedBookModal } from '@/components/modals/EditAssignedBookModal';
import { useConfirm } from '@/components/common/ConfirmDialogProvider';
import { useLoansStore } from '@/store/loansStore';
import { useMembersStore } from '@/store/membersStore';
import { ROUTES } from '@/routes/routePaths';
import { formatCurrency } from '@/utils/currency';
import { useCan } from '@/access/useCan';
import type { Loan } from '@/types';

export function ActiveLoansPage() {
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const loans = useLoansStore((s) => s.loans);
  const returnBook = useLoansStore((s) => s.returnBook);
  const renewLoan = useLoansStore((s) => s.renewLoan);
  const members = useMembersStore((s) => s.members);
  const confirm = useConfirm();
  const navigate = useNavigate();

  const rows: LoanRow[] = useMemo(() => {
    const memberName = (id: string) => members.find((m) => m.memberId === id)?.name ?? id;
    return loans
      .filter((l) => l.status === 'Active')
      .map((l) => ({ ...l, memberName: memberName(l.memberId) }));
  }, [loans, members]);

  async function handleReturn(loan: LoanRow) {
    const ok = await confirm({
      title: 'Return this book?',
      description: `Confirm return of "${loan.bookTitle}" from ${loan.memberName}.`,
      confirmLabel: 'Return',
    });
    if (!ok) return;
    const result = await returnBook(loan.id);
    if (result.success) {
      toast.success(result.fineAmount > 0 ? `Returned. Fine: ${formatCurrency(result.fineAmount)}` : 'Returned — no fine due.');
    } else {
      toast.error(result.error);
    }
  }

  async function handleRenew(loan: LoanRow) {
    // The backend is the authority on renewal eligibility (including the
    // pending-reservation check) — its rejection message surfaces directly.
    const result = await renewLoan(loan.id);
    if (result.success) {
      toast.success('Loan renewed successfully.');
    } else {
      toast.error(result.error);
    }
  }

  const can = useCan();
  const canIssue = can('circulation', 'create');
  const canReturn = can('circulation', 'edit');
  const columns = useMemo(
    () =>
      createLoanColumns({
        members,
        onView: (loan) => navigate(ROUTES.loanDetails(loan.id)),
        onEdit: canReturn ? (loan) => setEditingLoan(loan) : undefined,
        onReturn: canReturn ? handleReturn : undefined,
        onRenew: canReturn ? handleRenew : undefined,
      }),
    [members, canReturn, navigate],
  );

  return (
    <div>
      <PageHeader title="Active Loans" description={`${rows.length} books currently on loan.`} />
      {(canIssue || canReturn) && (
        <div className="mb-4 flex justify-end gap-2">
          {canIssue && (
            <Link to={ROUTES.circulationIssue}>
              <Button variant="outline">Issue a Book</Button>
            </Link>
          )}
          {canReturn && (
            <Link to={ROUTES.circulationReturn}>
              <Button>Return a Book</Button>
            </Link>
          )}
        </div>
      )}
      <DataTable
        data={rows}
        columns={columns}
        searchPlaceholder="Search by member, book, accession no..."
        emptyState={{ title: 'No active loans', description: 'All books have been returned.' }}
      />
      <EditAssignedBookModal
        isOpen={!!editingLoan}
        onClose={() => setEditingLoan(null)}
        loan={editingLoan}
      />
    </div>
  );
}
