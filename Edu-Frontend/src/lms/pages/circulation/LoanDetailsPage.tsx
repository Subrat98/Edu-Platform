import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Mail, Pencil, Phone } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Avatar } from '@/components/common/Avatar';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { EditAssignedBookModal } from '@/components/modals/EditAssignedBookModal';
import { ROLE_META } from '@/access/permissions';
import { getRoleBadgeTone } from '@/components/forms/MemberForm';
import { useLoansStore } from '@/store/loansStore';
import { useMembersStore } from '@/store/membersStore';
import { useBooksStore } from '@/store/booksStore';
import { formatDate, overdueDays } from '@/utils/date';
import { ROUTES } from '@/routes/routePaths';
import { useCan } from '@/access/useCan';
import type { Loan } from '@/types';

export function LoanDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const can = useCan();
  const canEdit = can('circulation', 'edit');
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const loan = useLoansStore((s) => s.loans.find((l) => l.id === id));
  const fetchLoanById = useLoansStore((s) => s.fetchLoanById);
  const members = useMembersStore((s) => s.members);
  const fetchMembers = useMembersStore((s) => s.fetchMembers);
  const book = useBooksStore((s) => (loan ? s.getById(loan.bookId) : undefined));
  const fetchBooks = useBooksStore((s) => s.fetchBooks);

  // The full loans/members list is normally already loaded (AdminLibrarianLayout
  // fetches them), but a direct navigation or page refresh might land here first.
  useEffect(() => {
    if (!loan && id) void fetchLoanById(id);
  }, [loan, id, fetchLoanById]);

  useEffect(() => {
    if (members.length === 0) void fetchMembers();
  }, [members.length, fetchMembers]);

  useEffect(() => {
    if (loan && !book) void fetchBooks();
  }, [loan, book, fetchBooks]);

  if (!loan) {
    return (
      <div>
        <PageHeader title="Loan Not Found" breadcrumbs={[{ label: 'Active Loans', href: ROUTES.circulationActive }, { label: 'Not Found' }]} />
        <EmptyState icon={BookOpen} title="This loan could not be found" action={{ label: 'Back to Active Loans', onClick: () => navigate(ROUTES.circulationActive) }} />
      </div>
    );
  }

  const member = members.find((m) => m.memberId === loan.memberId);
  const days = overdueDays(loan.dueDate);
  const statusBadge =
    loan.status === 'Returned' ? (
      <Badge tone="neutral">Returned</Badge>
    ) : days > 0 ? (
      <Badge tone="danger">Overdue ({days}d)</Badge>
    ) : (
      <Badge tone="success">Active</Badge>
    );

  return (
    <div>
      <PageHeader
        title={`Loan ${loan.id}`}
        breadcrumbs={[{ label: 'Active Loans', href: ROUTES.circulationActive }, { label: loan.id }]}
        actions={
          <div className="flex items-center gap-2">
            {loan.status === 'Active' && canEdit && (
              <Button variant="outline" onClick={() => setEditingLoan(loan)}>
                <Pencil className="size-4" /> Edit Assigned Book
              </Button>
            )}
            <Button variant="outline" onClick={() => navigate(ROUTES.circulationActive)}>
              <ArrowLeft className="size-4" /> Back
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Loan details */}
        <div className="rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Loan</h3>
            {statusBadge}
          </div>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-secondary-500">Copy Barcode</dt>
              <dd className="font-medium text-ink">{loan.copyBarcode}</dd>
            </div>
            <div>
              <dt className="text-secondary-500">Issue Date</dt>
              <dd className="font-medium text-ink">{formatDate(loan.issueDate)}</dd>
            </div>
            <div>
              <dt className="text-secondary-500">Due Date</dt>
              <dd className="font-medium text-ink">{formatDate(loan.dueDate)}</dd>
            </div>
            {loan.returnDate && (
              <div>
                <dt className="text-secondary-500">Return Date</dt>
                <dd className="font-medium text-ink">{formatDate(loan.returnDate)}</dd>
              </div>
            )}
            <div>
              <dt className="text-secondary-500">Renewal Count</dt>
              <dd className="font-medium text-ink">{loan.renewalCount}</dd>
            </div>
            {loan.fineId && (
              <div>
                <dt className="text-secondary-500">Fine</dt>
                <dd className="font-medium text-ink">
                  <Button size="sm" variant="outline" onClick={() => navigate(ROUTES.fineDetails(loan.fineId!))}>
                    View Fine ({loan.fineId})
                  </Button>
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Borrower / member details */}
        <div className="rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Borrower</h3>
            {member && (
              <div className="flex items-center gap-1.5">
                <Badge tone={getRoleBadgeTone(member.role)}>
                  {ROLE_META[member.role || 'student']?.label ?? (member.role || 'Student')}
                </Badge>
                <Badge tone={member.status === 'Active' ? 'success' : member.status === 'Suspended' ? 'danger' : 'neutral'}>
                  {member.status}
                </Badge>
              </div>
            )}
          </div>
          {member ? (
            <>
              <div className="mb-4 flex items-center gap-3">
                <Avatar name={member.name} imageUrl={member.avatarUrl} size="lg" />
                <div>
                  <p className="font-semibold text-ink">{member.name}</p>
                  <p className="text-sm text-secondary-500">{member.memberId}</p>
                </div>
              </div>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-secondary-500">
                    {member.role && member.role !== 'student' ? 'Employee / Staff ID' : 'Roll Number'}
                  </dt>
                  <dd className="font-medium text-ink">{member.rollNumber}</dd>
                </div>
                <div>
                  <dt className="text-secondary-500">Department</dt>
                  <dd className="font-medium text-ink">{member.department}</dd>
                </div>
                {member.academicYear && (
                  <div>
                    <dt className="text-secondary-500">Academic Year</dt>
                    <dd className="font-medium text-ink">{member.academicYear}</dd>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Mail className="size-4 text-secondary-500" />
                  <dd className="text-secondary-600">{member.email}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="size-4 text-secondary-500" />
                  <dd className="text-secondary-600">{member.phone}</dd>
                </div>
              </dl>
              <Button size="sm" variant="outline" className="mt-4 w-full" onClick={() => navigate(ROUTES.memberDetails(member.id))}>
                View Member Profile
              </Button>
            </>
          ) : (
            <p className="text-sm text-secondary-500">{loan.memberId}</p>
          )}
        </div>

        {/* Book details */}
        <div className="rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
          <h3 className="mb-4 text-sm font-semibold text-ink">Book</h3>
          {book ? (
            <>
              <p className="mb-4 font-semibold text-ink">{book.title}</p>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-secondary-500">Author</dt>
                  <dd className="font-medium text-ink">{book.author}</dd>
                </div>
                <div>
                  <dt className="text-secondary-500">Accession Number</dt>
                  <dd className="font-medium text-ink">{book.accessionNumber}</dd>
                </div>
                <div>
                  <dt className="text-secondary-500">ISBN</dt>
                  <dd className="font-medium text-ink">{book.isbn ?? '-'}</dd>
                </div>
                <div>
                  <dt className="text-secondary-500">Publisher</dt>
                  <dd className="font-medium text-ink">{book.publisher ?? '-'}</dd>
                </div>
                <div>
                  <dt className="text-secondary-500">Shelf Location</dt>
                  <dd className="font-medium text-ink">{book.shelfLocation}</dd>
                </div>
                <div>
                  <dt className="text-secondary-500">Category</dt>
                  <dd className="font-medium text-ink">{book.category}</dd>
                </div>
              </dl>
              <Button size="sm" variant="outline" className="mt-4 w-full" onClick={() => navigate(ROUTES.bookDetails(book.id))}>
                View Book Details
              </Button>
            </>
          ) : (
            <p className="text-sm text-secondary-500">{loan.bookTitle}</p>
          )}
        </div>
      </div>

      <EditAssignedBookModal
        isOpen={!!editingLoan}
        onClose={() => setEditingLoan(null)}
        loan={editingLoan}
      />
    </div>
  );
}
