import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Barcode, Calendar, Search, User, X } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { useLoansStore } from '@/store/loansStore';
import { useBooksStore } from '@/store/booksStore';
import { useMembersStore } from '@/store/membersStore';
import { formatDate } from '@/utils/date';
import type { Book, Loan } from '@/types';

interface EditAssignedBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  loan: Loan | null;
  onUpdated?: (updatedLoan: Loan) => void;
}

export function EditAssignedBookModal({ isOpen, onClose, loan, onUpdated }: EditAssignedBookModalProps) {
  const [dueDate, setDueDate] = useState('');
  const [copyBarcode, setCopyBarcode] = useState('');
  const [bookSearchQuery, setBookSearchQuery] = useState('');
  const [replacementBook, setReplacementBook] = useState<Book | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateLoan = useLoansStore((s) => s.updateLoan);
  const members = useMembersStore((s) => s.members);
  const getByMemberId = useMembersStore((s) => s.getByMemberId);
  const books = useBooksStore((s) => s.books);
  const fetchBooks = useBooksStore((s) => s.fetchBooks);

  const member = loan ? getByMemberId(loan.memberId) ?? members.find((m) => m.memberId === loan.memberId) : undefined;

  useEffect(() => {
    if (isOpen && loan) {
      setDueDate(loan.dueDate ?? '');
      setCopyBarcode(loan.copyBarcode ?? '');
      setReplacementBook(null);
      setBookSearchQuery('');
      setError(null);
      if (books.length === 0) {
        void fetchBooks();
      }
    }
  }, [isOpen, loan, books.length, fetchBooks]);

  const bookMatches = useMemo(() => {
    if (!bookSearchQuery.trim() || replacementBook) return [];
    const q = bookSearchQuery.trim().toLowerCase();
    return books
      .filter((b) => b.status !== 'Retired' && !b.libraryUseOnly)
      .filter((b) => {
        const title = (b.title ?? '').toLowerCase();
        const acc = (b.accessionNumber ?? '').toLowerCase();
        const isbn = (b.isbn ?? '').toLowerCase();
        const author = (b.author ?? '').toLowerCase();
        return title.includes(q) || acc.includes(q) || isbn.includes(q) || author.includes(q);
      })
      .slice(0, 8);
  }, [bookSearchQuery, books, replacementBook]);

  if (!loan) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!loan) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await updateLoan(loan.id, {
        dueDate: dueDate || undefined,
        accessionNumber: replacementBook ? replacementBook.accessionNumber : undefined,
        copyBarcode: copyBarcode.trim() || undefined,
      });

      if (result.success) {
        toast.success(
          replacementBook
            ? `Assigned book changed to "${result.loan.bookTitle}".`
            : 'Assigned book details updated successfully.',
        );
        onUpdated?.(result.loan);
        onClose();
      } else {
        setError(result.error);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Assigned Book"
      size="md"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="rounded-lg bg-danger-50 p-3 text-sm text-danger-700">
            {error}
          </div>
        )}

        {/* Current Assignment Details */}
        <div className="rounded-xl border border-secondary-200 bg-secondary-50/70 p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between border-b border-secondary-200/80 pb-2">
            <span className="font-semibold uppercase tracking-wider text-secondary-500">Currently Assigned</span>
            <Badge tone="primary">Active Loan</Badge>
          </div>

          <div className="space-y-1 text-secondary-700">
            <p className="text-sm font-semibold text-ink">{loan.bookTitle}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-secondary-500">
              <span>Accession No: <strong className="font-mono text-ink">{loan.accessionNumber}</strong></span>
              <span>Copy Barcode: <strong className="font-mono text-ink">{loan.copyBarcode}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 pt-1 text-secondary-600">
              <User className="size-3.5 text-secondary-400" />
              <span>Assigned to: <strong className="text-ink">{member?.name ?? loan.memberId}</strong> ({loan.memberId})</span>
            </div>
            <div className="flex items-center gap-1.5 text-secondary-500">
              <Calendar className="size-3.5 text-secondary-400" />
              <span>Issue Date: {formatDate(loan.issueDate)}</span>
            </div>
          </div>
        </div>

        {/* Mistakenly Assigned Book Replacement Section */}
        <div className="rounded-xl border border-dashed border-secondary-200 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold uppercase tracking-wider text-secondary-700">
              Change Book (If Mistakenly Assigned)
            </label>
            {replacementBook && (
              <Badge tone="success">Replacement Selected</Badge>
            )}
          </div>

          <p className="text-xs text-secondary-500">
            If the wrong book was assigned, search and select the correct book to reassign this loan.
          </p>

          {replacementBook ? (
            <div className="flex items-center justify-between rounded-lg border border-success-200 bg-success-50/60 p-2.5 text-sm">
              <div>
                <p className="font-semibold text-success-900">{replacementBook.title}</p>
                <p className="text-xs text-success-700">
                  Acc: <span className="font-mono">{replacementBook.accessionNumber}</span> · {replacementBook.availableCopies} copy(ies) available
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReplacementBook(null);
                  setBookSearchQuery('');
                  setCopyBarcode(loan.copyBarcode ?? '');
                }}
                className="rounded p-1 text-secondary-400 hover:bg-secondary-100 hover:text-secondary-600"
                aria-label="Remove replacement book"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-secondary-400" />
              <input
                type="text"
                value={bookSearchQuery}
                onChange={(e) => setBookSearchQuery(e.target.value)}
                placeholder="Search replacement by title, accession no, or author..."
                className="w-full rounded-lg border border-secondary-200 pl-9 pr-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />

              {bookMatches.length > 0 && (
                <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-secondary-200 bg-white py-1 shadow-lg text-xs">
                  {bookMatches.map((b) => (
                    <li key={b.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setReplacementBook(b);
                          setBookSearchQuery('');
                          setCopyBarcode(''); // Let backend pick available copy or user can scan
                        }}
                        className="flex w-full flex-col px-3 py-2 text-left hover:bg-secondary-50"
                      >
                        <span className="font-medium text-ink">{b.title}</span>
                        <span className="text-secondary-500">
                          Acc: <span className="font-mono">{b.accessionNumber}</span> · {b.author} · {b.availableCopies} available
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Copy Barcode */}
          <div>
            <label htmlFor="copy-barcode" className="block text-xs font-medium text-secondary-600 mb-1">
              {replacementBook ? 'Specific Copy Barcode (Optional)' : 'Assigned Copy Barcode'}
            </label>
            <div className="relative">
              <input
                id="copy-barcode"
                type="text"
                value={copyBarcode}
                onChange={(e) => setCopyBarcode(e.target.value)}
                placeholder={replacementBook ? 'Leave empty to auto-select available copy' : 'e.g. BC-001'}
                className="w-full font-mono rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
              <Barcode className="pointer-events-none absolute right-3 top-2.5 size-4 text-secondary-400" />
            </div>
            <p className="mt-1 text-xs text-secondary-500">
              {replacementBook
                ? 'Optionally specify a barcode, or leave empty to assign the first available copy.'
                : 'Correct or update the physical copy barcode assigned to this loan.'}
            </p>
          </div>
        </div>

        {/* Due Date field */}
        <div>
          <label htmlFor="edit-due-date" className="block text-xs font-semibold uppercase tracking-wider text-secondary-700 mb-1">
            Due Date
          </label>
          <input
            id="edit-due-date"
            type="date"
            value={dueDate}
            min={loan.issueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            required
          />
          <p className="mt-1 text-xs text-secondary-500">
            Extend or modify the return deadline for this member.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end gap-2 pt-2 border-t border-secondary-100">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isSubmitting} disabled={isSubmitting}>
            Save Changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}
