import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useCurrentMember } from '@/hooks/useCurrentMember';
import { useLoansStore } from '@/store/loansStore';
import { useRequestsStore } from '@/store/requestsStore';
import { useClickOutside } from '@/hooks/useClickOutside';
import { formatDate, overdueDays } from '@/utils/date';
import { ROUTES } from '@/routes/routePaths';
import { cn } from '@/utils/cn';

export function StudentMyBooksPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightParam = searchParams.get('highlight');
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(highlightParam);
  const highlightedRef = useRef<HTMLLIElement | null>(null);
  const highlightedCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveHighlightId(highlightParam);
  }, [highlightParam]);

  useClickOutside(
    highlightedRef,
    () => {
      if (activeHighlightId) {
        setActiveHighlightId(null);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('highlight');
            return next;
          },
          { replace: true },
        );
      }
    },
    Boolean(activeHighlightId),
  );

  useClickOutside(
    highlightedCardRef,
    () => {
      if (activeHighlightId) {
        setActiveHighlightId(null);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('highlight');
            return next;
          },
          { replace: true },
        );
      }
    },
    Boolean(activeHighlightId),
  );

  const member = useCurrentMember();
  const loans = useLoansStore((s) => s.loans);
  const renewLoan = useLoansStore((s) => s.renewLoan);
  const requests = useRequestsStore((s) => s.requests);
  const fetchMyRequests = useRequestsStore((s) => s.fetchMyRequests);

  useEffect(() => {
    void fetchMyRequests();
  }, [fetchMyRequests]);

  const approvedRequests = useMemo(
    () =>
      member
        ? requests.filter((r) => r.memberId === member.memberId && r.status === 'Approved')
        : [],
    [requests, member],
  );

  const activeLoans = useMemo(
    () => (member ? loans.filter((l) => l.memberId === member.memberId && l.status === 'Active') : []),
    [loans, member],
  );
  const history = useMemo(
    () =>
      member
        ? [...loans].filter((l) => l.memberId === member.memberId).sort((a, b) => (a.issueDate < b.issueDate ? 1 : -1))
        : [],
    [loans, member],
  );

  const highlightLoan = useMemo(
    () => (activeHighlightId ? loans.find((l) => l.id === activeHighlightId || l.bookId === activeHighlightId) : undefined),
    [loans, activeHighlightId],
  );

  useEffect(() => {
    if (activeHighlightId && highlightedRef.current) {
      highlightedRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeHighlightId, activeLoans, history]);

  async function handleRenew(loanId: string) {
    // The backend is the authority on renewal eligibility (including
    // whether another member has reserved the title) — its rejection
    // message surfaces directly rather than being pre-checked client-side.
    const result = await renewLoan(loanId);
    if (result.success) {
      toast.success(`Renewed. New due date: ${formatDate(result.loan.dueDate)}`);
    } else {
      toast.error(result.error);
    }
  }

  if (!member && highlightLoan) {
    return (
      <div>
        <PageHeader title="My Books" description="Assigned book information." />
        <div ref={highlightedCardRef} className="rounded-xl border border-primary-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold text-ink">Assigned Book</h3>
            <Badge tone="primary">Highlighted</Badge>
          </div>
          <p className="text-lg font-bold text-ink">{highlightLoan.bookTitle}</p>
          <p className="mt-1 text-sm text-secondary-600">
            Barcode: {highlightLoan.copyBarcode} · Due {formatDate(highlightLoan.dueDate)}
          </p>
          <p className="mt-2 text-xs text-secondary-500">
            Issued {formatDate(highlightLoan.issueDate)} · Status: {highlightLoan.status}
          </p>
        </div>
      </div>
    );
  }

  if (!member) return <EmptyState title="Member record not found" description="No member borrowing profile is linked to this account." />;

  return (
    <div>
      <PageHeader title="My Books" description="Books currently issued to you and your borrowing history." />

      {approvedRequests.length > 0 && (
        <div className="mb-6 rounded-xl border border-accent-200 bg-accent-50/70 p-4 text-accent-900 shadow-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="size-5 shrink-0 text-accent-600" />
              <div>
                <p className="text-sm font-semibold">
                  {approvedRequests.length} book request{approvedRequests.length > 1 ? 's' : ''} approved & ready for pickup at the desk!
                </p>
                <p className="text-xs text-secondary-600">
                  These books are held for you and will move into &quot;Currently Issued&quot; once checked out by the librarian.
                </p>
              </div>
            </div>
            <Link
              to={ROUTES.studentRequests}
              className="inline-flex items-center text-xs font-semibold text-accent-700 hover:text-accent-800 hover:underline"
            >
              View My Requests &rarr;
            </Link>
          </div>
        </div>
      )}

      <div className="mb-6 rounded-xl border border-secondary-100 bg-white shadow-sm">
        <div className="border-b border-secondary-100 px-5 py-4">
          <h3 className="text-sm font-semibold text-ink">Currently Issued ({activeLoans.length})</h3>
        </div>
        {activeLoans.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No books currently issued" description="Visit the catalogue to find something to read." />
          </div>
        ) : (
          <ul className="divide-y divide-secondary-50">
            {activeLoans.map((loan) => {
              const days = overdueDays(loan.dueDate);
              const canRenew = loan.renewalCount === 0;
              const isHighlighted = Boolean(activeHighlightId && (loan.id === activeHighlightId || loan.bookId === activeHighlightId));
              return (
                <li
                  key={loan.id}
                  ref={isHighlighted ? highlightedRef : undefined}
                  className={cn(
                    'flex flex-col gap-2 p-4 transition-all duration-500 sm:flex-row sm:items-center sm:justify-between',
                    isHighlighted && 'rounded-lg bg-primary-50/80 ring-2 ring-primary-500 shadow-sm',
                  )}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-ink">{loan.bookTitle}</p>
                      {isHighlighted && <Badge tone="primary">Assigned Book</Badge>}
                    </div>
                    <p className="text-xs text-secondary-500">
                      Issued {formatDate(loan.issueDate)} · Due {formatDate(loan.dueDate)}
                      {loan.renewalCount > 0 && ' · Renewed once'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {days > 0 && <Badge tone="danger">Overdue {days}d</Badge>}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!canRenew}
                      title={loan.renewalCount > 0 ? 'Already renewed once' : undefined}
                      onClick={() => void handleRenew(loan.id)}
                    >
                      Renew
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-secondary-100 bg-white shadow-sm">
        <div className="border-b border-secondary-100 px-5 py-4">
          <h3 className="text-sm font-semibold text-ink">Loan History</h3>
        </div>
        {history.length === 0 ? (
          <p className="p-5 text-sm text-secondary-500">No loan history yet.</p>
        ) : (
          <ul className="divide-y divide-secondary-50">
            {history.map((loan) => {
              const isHighlighted = Boolean(activeHighlightId && (loan.id === activeHighlightId || loan.bookId === activeHighlightId));
              return (
                <li
                  key={loan.id}
                  ref={isHighlighted ? highlightedRef : undefined}
                  className={cn(
                    'flex items-center justify-between p-4 text-sm transition-all duration-500',
                    isHighlighted && 'rounded-lg bg-primary-50/80 ring-2 ring-primary-500 shadow-sm',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink">{loan.bookTitle}</span>
                    {isHighlighted && <Badge tone="primary">Assigned Book</Badge>}
                  </div>
                  <span className="text-xs text-secondary-500">
                    {formatDate(loan.issueDate)} → {loan.returnDate ? formatDate(loan.returnDate) : 'Active'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
