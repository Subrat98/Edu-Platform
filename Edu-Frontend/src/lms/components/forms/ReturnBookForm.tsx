import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Pencil, X } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { EditAssignedBookModal } from '@/components/modals/EditAssignedBookModal';
import { useLoansStore } from '@/store/loansStore';
import { useMembersStore } from '@/store/membersStore';
import { useRequestsStore } from '@/store/requestsStore';
import { useSettingsStore } from '@/store/settingsStore';
import { calculateFine } from '@/utils/fineCalculator';
import { formatCurrency } from '@/utils/currency';
import { formatDate } from '@/utils/date';
import { ROUTES } from '@/routes/routePaths';
import type { Loan } from '@/types';

export function ReturnBookForm({ onReturned }: { onReturned?: () => void }) {
  const navigate = useNavigate();
  const loans = useLoansStore((s) => s.loans);
  const fetchLoans = useLoansStore((s) => s.fetchLoans);
  const returnBook = useLoansStore((s) => s.returnBook);
  const members = useMembersStore((s) => s.members);
  const requests = useRequestsStore((s) => s.requests);
  const fetchRequests = useRequestsStore((s) => s.fetchRequests);
  const settings = useSettingsStore((s) => s.settings);

  useEffect(() => {
    if (loans.length === 0) void fetchLoans();
    void fetchRequests();
  }, [loans.length, fetchLoans, fetchRequests]);

  const [query, setQuery] = useState('');
  const [selectedLoan, setSelectedLoan] = useState<Loan | undefined>();
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeLoans = useMemo(() => loans.filter((l) => l.status === 'Active'), [loans]);

  const matches = useMemo(() => {
    if (!query.trim() || selectedLoan) return [];
    const q = query.trim().toLowerCase();
    return activeLoans
      .filter(
        (l) =>
          l.memberId.toLowerCase().includes(q) ||
          l.accessionNumber.toLowerCase().includes(q) ||
          l.copyBarcode.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [query, activeLoans, selectedLoan]);

  const heldRequestMatch = useMemo(() => {
    if (!query.trim() || selectedLoan) return undefined;
    const q = query.trim().toLowerCase();
    return requests.find(
      (r) =>
        r.status === 'Approved' &&
        (r.heldCopyBarcode?.toLowerCase() === q ||
          r.accessionNumber.toLowerCase() === q ||
          r.memberId.toLowerCase() === q ||
          r.bookTitle.toLowerCase().includes(q)),
    );
  }, [query, selectedLoan, requests]);

  function memberName(memberId: string) {
    return members.find((m) => m.memberId === memberId)?.name ?? memberId;
  }

  const finePreview = selectedLoan ? calculateFine(selectedLoan.dueDate, settings) : null;

  async function handleReturn() {
    if (!selectedLoan) return;
    setIsSubmitting(true);
    try {
      const result = await returnBook(selectedLoan.id);
      if (result.success) {
        setFeedback({
          type: 'success',
          message:
            result.fineAmount > 0
              ? `Book returned. A fine of ${formatCurrency(result.fineAmount)} has been recorded.`
              : 'Book returned on time — no fine due.',
        });
        setSelectedLoan(undefined);
        setQuery('');
        onReturned?.();
      } else {
        setFeedback({ type: 'error', message: result.error });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`rounded-lg px-3 py-2 text-sm ${
            feedback.type === 'success' ? 'bg-success-50 text-success-700' : 'bg-danger-50 text-danger-700'
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div>
        <label className="mb-1 block text-sm font-medium text-secondary-700">Scan Copy Barcode, or Search</label>
        {selectedLoan ? (
          <div className="flex items-center justify-between rounded-lg border border-secondary-200 bg-secondary-50 px-3 py-2">
            <div className="text-sm">
              <p className="font-medium text-ink">{selectedLoan.bookTitle}</p>
              <p className="text-xs text-secondary-500">
                {memberName(selectedLoan.memberId)} · <span className="font-mono">{selectedLoan.copyBarcode}</span> · Due {formatDate(selectedLoan.dueDate)}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setEditingLoan(selectedLoan)}
                className="flex items-center gap-1"
              >
                <Pencil className="size-3.5" />
                Edit
              </Button>
              <button
                type="button"
                onClick={() => setSelectedLoan(undefined)}
                className="rounded p-1 text-secondary-500 hover:bg-secondary-200"
                aria-label="Change loan"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="relative">
            <input
              aria-label="Search active loan"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matches.length === 1) {
                  e.preventDefault();
                  setSelectedLoan(matches[0]);
                  setQuery('');
                }
              }}
              placeholder="Scan a copy barcode, or type a member/accession number"
              className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
            {matches.length > 0 && (
              <ul className="absolute z-10 mt-1 w-full rounded-lg border border-secondary-100 bg-white shadow-lg max-h-72 overflow-y-auto">
                {matches.map((loan) => (
                  <li key={loan.id} className="flex items-center justify-between border-b last:border-b-0 border-secondary-100 px-3 py-2 hover:bg-secondary-50">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLoan(loan);
                        setQuery('');
                      }}
                      className="flex flex-1 flex-col items-start text-left text-sm"
                    >
                      <span className="font-medium text-ink">{loan.bookTitle}</span>
                      <span className="text-xs text-secondary-500">
                        {memberName(loan.memberId)} · <span className="font-mono">{loan.copyBarcode}</span> · Due {formatDate(loan.dueDate)}
                      </span>
                    </button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingLoan(loan);
                      }}
                      className="ml-2 flex shrink-0 items-center gap-1 text-xs"
                    >
                      <Pencil className="size-3.5" />
                      Edit
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {query.trim() && matches.length === 0 && (
              heldRequestMatch ? (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-950">
                    <AlertCircle className="size-4 shrink-0 text-amber-600" />
                    <span>This book is on hold for an approved request — not currently issued</span>
                  </div>
                  <p className="mt-1 text-amber-800">
                    <strong>{heldRequestMatch.bookTitle}</strong> (Copy:{' '}
                    <span className="font-mono">{heldRequestMatch.heldCopyBarcode}</span>) is held for{' '}
                    <strong>{memberName(heldRequestMatch.memberId)}</strong> ({heldRequestMatch.memberId}).
                  </p>
                  <p className="mt-1 text-amber-700">
                    No return is required because this book has not been issued yet. To complete checkout and issue it to the member, go to Issue Book.
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() =>
                        navigate(
                          `${ROUTES.circulationIssue}?memberId=${heldRequestMatch.memberId}&accessionNumber=${heldRequestMatch.accessionNumber}`,
                        )
                      }
                    >
                      Issue Book Now
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => navigate(ROUTES.requests)}>
                      View Requests
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-secondary-500">No active loan matches that search.</p>
              )
            )}
          </div>
        )}
      </div>

      {selectedLoan && finePreview && (
        <div className="space-y-2 rounded-lg border border-dashed border-secondary-200 p-3 text-sm">
          <div className="flex justify-between text-secondary-600">
            <span>Due Date</span>
            <span className="font-medium text-ink">{formatDate(selectedLoan.dueDate)}</span>
          </div>
          <div className="flex justify-between text-secondary-600">
            <span>Overdue Days</span>
            <span className={`font-medium ${finePreview.days > 0 ? 'text-danger-600' : 'text-ink'}`}>{finePreview.days}</span>
          </div>
          <div className="flex justify-between text-secondary-600">
            <span>Fine Amount</span>
            {finePreview.amount > 0 ? (
              <Badge tone="danger">{formatCurrency(finePreview.amount)}</Badge>
            ) : (
              <Badge tone="success">No Fine</Badge>
            )}
          </div>
        </div>
      )}

      <Button className="w-full" size="lg" disabled={!selectedLoan || isSubmitting} isLoading={isSubmitting} onClick={handleReturn}>
        Confirm Return
      </Button>

      <EditAssignedBookModal
        isOpen={!!editingLoan}
        onClose={() => setEditingLoan(null)}
        loan={editingLoan}
        onUpdated={(updatedLoan) => {
          if (selectedLoan?.id === updatedLoan.id) {
            setSelectedLoan(updatedLoan);
          }
        }}
      />
    </div>
  );
}
