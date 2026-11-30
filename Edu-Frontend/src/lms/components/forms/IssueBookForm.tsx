import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pencil, ScanLine, X } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { ROLE_META } from '@/access/permissions';
import { getRoleBadgeTone } from '@/components/forms/MemberForm';
import { EditAssignedBookModal } from '@/components/modals/EditAssignedBookModal';
import { useMembersStore } from '@/store/membersStore';
import { useBooksStore } from '@/store/booksStore';
import { useRequestsStore } from '@/store/requestsStore';
import { useLoansStore } from '@/store/loansStore';
import { useSettingsStore } from '@/store/settingsStore';
import { findCopyByBarcode } from '@/api/endpoints/books';
import { calculateDueDate, canIssueMoreBooks } from '@/utils/loanCalculator';
import { formatDate, overdueDays, todayISO } from '@/utils/date';
import type { Book, BookCopy, Loan, Member } from '@/types';

interface IssueBookFormProps {
  onIssued?: () => void;
  lockMember?: Member;
}

export function IssueBookForm({ onIssued, lockMember }: IssueBookFormProps) {
  const [searchParams] = useSearchParams();
  const initialMemberId = searchParams.get('memberId');
  const initialAccession = searchParams.get('accessionNumber');

  const members = useMembersStore((s) => s.members);
  const fetchMembers = useMembersStore((s) => s.fetchMembers);
  const getByMemberId = useMembersStore((s) => s.getByMemberId);
  const books = useBooksStore((s) => s.books);
  const fetchBooks = useBooksStore((s) => s.fetchBooks);
  const requests = useRequestsStore((s) => s.requests);
  const fetchRequests = useRequestsStore((s) => s.fetchRequests);
  const loans = useLoansStore((s) => s.loans);
  const fetchLoans = useLoansStore((s) => s.fetchLoans);
  const issueBook = useLoansStore((s) => s.issueBook);
  const getActiveByMember = useLoansStore((s) => s.getActiveByMember);
  const settings = useSettingsStore((s) => s.settings);

  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setIsLoadingData(true);
      try {
        await Promise.all([
          members.length === 0 ? fetchMembers() : Promise.resolve(),
          books.length === 0 ? fetchBooks() : Promise.resolve(),
          loans.length === 0 ? fetchLoans() : Promise.resolve(),
          fetchRequests(),
        ]);
      } finally {
        if (active) setIsLoadingData(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [fetchMembers, fetchBooks, fetchLoans, fetchRequests, members.length, books.length, loans.length]);

  const [memberQuery, setMemberQuery] = useState('');
  const [selectedMember, setSelectedMember] = useState<Member | undefined>(lockMember);
  const [isMemberFocused, setIsMemberFocused] = useState(false);
  const [bookQuery, setBookQuery] = useState('');
  const [selectedBook, setSelectedBook] = useState<Book | undefined>();
  const [isBookFocused, setIsBookFocused] = useState(false);
  const [scannedCopy, setScannedCopy] = useState<BookCopy | undefined>();
  const [scanValue, setScanValue] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const memberMatches = useMemo(() => {
    if (selectedMember) return [];
    const q = memberQuery.trim().toLowerCase();
    if (!q) {
      return members.slice(0, 20);
    }
    return members
      .filter((m) => {
        const name = (m.name ?? '').toLowerCase();
        const id = (m.memberId ?? '').toLowerCase();
        const roll = (m.rollNumber ?? '').toLowerCase();
        const dept = (m.department ?? '').toLowerCase();
        const role = (m.role ?? '').toLowerCase();
        return name.includes(q) || id.includes(q) || roll.includes(q) || dept.includes(q) || role.includes(q);
      })
      .slice(0, 20);
  }, [memberQuery, members, selectedMember]);

  const bookMatches = useMemo(() => {
    if (selectedBook) return [];
    const q = bookQuery.trim().toLowerCase();
    const candidates = books.filter((b) => b.status !== 'Retired' && !b.libraryUseOnly);
    if (!q) {
      return candidates.slice(0, 20);
    }
    return candidates
      .filter((b) => {
        const title = (b.title ?? '').toLowerCase();
        const accession = (b.accessionNumber ?? '').toLowerCase();
        const isbn = (b.isbn ?? '').toLowerCase();
        const author = (b.author ?? '').toLowerCase();
        return title.includes(q) || accession.includes(q) || isbn.includes(q) || author.includes(q);
      })
      .slice(0, 20);
  }, [bookQuery, books, selectedBook]);

  function clearBookSelection() {
    setSelectedBook(undefined);
    setBookQuery('');
    setScannedCopy(undefined);
    setScanValue('');
    setScanError(null);
  }

  /** A USB/Bluetooth scanner types the barcode then an Enter — this field
   * just reacts to that. Does a live server lookup (the copy's status must
   * be current, not whatever happened to be locally cached). */
  async function handleScan() {
    const raw = scanValue.trim();
    if (!raw) return;
    setIsScanning(true);
    setScanError(null);
    try {
      const copy = await findCopyByBarcode(raw);
      if (!copy) {
        setScanError('No copy found for that barcode.');
        return;
      }
      const book = books.find((b) => b.accessionNumber === copy.accessionNumber);
      if (!book) {
        setScanError('That copy is not linked to a known book in the catalogue.');
        return;
      }

      if (copy.status === 'Held' && !selectedMember) {
        const heldFor = requests.find((r) => r.status === 'Approved' && r.heldCopyBarcode === copy.barcode);
        if (heldFor) {
          const holder = getByMemberId(heldFor.memberId);
          if (holder) {
            setSelectedMember(holder);
            setMemberQuery('');
          }
        }
      }

      setSelectedBook(book);
      setBookQuery('');
      setScannedCopy(copy);
    } finally {
      setIsScanning(false);
    }
  }

  // Match approved request using either currently selected member/book OR initial URL parameters
  const approvedRequestForMember = useMemo(() => {
    const accessionToMatch = (selectedBook?.accessionNumber || initialAccession || '').trim().toLowerCase();
    if (!accessionToMatch) return undefined;

    return requests.find((r) => {
      if (r.status !== 'Approved') return false;
      if ((r.accessionNumber ?? '').trim().toLowerCase() !== accessionToMatch) return false;

      if (selectedMember) {
        const matchesSelected =
          r.memberId === selectedMember.memberId ||
          r.memberId === selectedMember.id ||
          r.memberId === selectedMember.rollNumber ||
          (r.memberId ?? '').trim().toLowerCase() === (selectedMember.memberId ?? '').trim().toLowerCase() ||
          (r.memberId ?? '').trim().toLowerCase() === (selectedMember.rollNumber ?? '').trim().toLowerCase();
        if (matchesSelected) return true;
      }
      if (initialMemberId) {
        const cleanInitial = initialMemberId.trim().toLowerCase();
        return (r.memberId ?? '').trim().toLowerCase() === cleanInitial;
      }
      return false;
    });
  }, [selectedMember, selectedBook, requests, initialMemberId, initialAccession]);

  // Pre-select member from query param or from approved request
  useEffect(() => {
    if (!selectedMember && members.length > 0) {
      const targetId = initialMemberId || approvedRequestForMember?.memberId;
      if (targetId) {
        const clean = targetId.trim().toLowerCase();
        const m = members.find(
          (x) =>
            x.memberId?.toLowerCase() === clean ||
            x.id?.toLowerCase() === clean ||
            x.rollNumber?.toLowerCase() === clean,
        );
        if (m) setSelectedMember(m);
      }
    }
  }, [initialMemberId, approvedRequestForMember, selectedMember, members]);

  // Pre-select book from query param
  useEffect(() => {
    if (initialAccession && !selectedBook && books.length > 0) {
      const cleanAcc = initialAccession.trim().toLowerCase();
      const b = books.find((x) => x.accessionNumber?.toLowerCase() === cleanAcc);
      if (b) setSelectedBook(b);
    }
  }, [initialAccession, selectedBook, books]);

  const copyAdvisory = useMemo(() => {
    if (scannedCopy) {
      if (scannedCopy.status === 'Available') return { warning: false, message: `Copy ${scannedCopy.barcode} — Available.` };
      if (scannedCopy.status === 'Held') {
        const heldFor = requests.find((r) => r.status === 'Approved' && r.heldCopyBarcode === scannedCopy.barcode);
        if (heldFor) {
          const isForThisMember =
            (selectedMember && (
              heldFor.memberId === selectedMember.memberId ||
              heldFor.memberId === selectedMember.id ||
              heldFor.memberId === selectedMember.rollNumber ||
              (heldFor.memberId ?? '').trim().toLowerCase() === (selectedMember.memberId ?? '').trim().toLowerCase() ||
              (heldFor.memberId ?? '').trim().toLowerCase() === (selectedMember.rollNumber ?? '').trim().toLowerCase()
            )) ||
            (initialMemberId && (heldFor.memberId ?? '').trim().toLowerCase() === initialMemberId.trim().toLowerCase());

          if (isForThisMember) {
            return {
              warning: false,
              message: `Fulfils ${selectedMember?.name ?? 'student'}'s approved request (Copy ${scannedCopy.barcode}).`,
            };
          }
        }
        return { warning: true, message: 'This copy is on hold for another request — issuing will fail unless it matches that request.' };
      }
      return { warning: true, message: `This copy is marked ${scannedCopy.status}.` };
    }
    if (approvedRequestForMember) {
      return {
        warning: false,
        message: `Fulfils approved request for ${selectedMember?.name ?? 'member'} (Copy ${approvedRequestForMember.heldCopyBarcode} on hold at desk).`,
      };
    }
    return null;
  }, [scannedCopy, selectedMember, requests, approvedRequestForMember, initialMemberId]);

  const activeLoansForMember = selectedMember ? getActiveByMember(selectedMember.memberId) : [];
  const memberAtLimit = selectedMember ? !canIssueMoreBooks(activeLoansForMember, settings) : false;
  const dueDatePreview = calculateDueDate(todayISO(), settings);

  const hasHeldCopyForMember = !!approvedRequestForMember;
  const noCopyAvailable =
    !isLoadingData &&
    !!selectedBook &&
    !scannedCopy &&
    !hasHeldCopyForMember &&
    selectedBook.availableCopies <= 0;
  const canSubmit = !!selectedMember && !!selectedBook && !memberAtLimit && !noCopyAvailable && !isSubmitting;

  async function handleSubmit() {
    if (!selectedMember || !selectedBook) return;
    setIsSubmitting(true);
    try {
      const barcodeToUse = scannedCopy?.barcode || approvedRequestForMember?.heldCopyBarcode;
      const result = await issueBook(selectedMember.memberId, selectedBook.accessionNumber, barcodeToUse);
      if (result.success) {
        setFeedback({
          type: 'success',
          message: `Issued "${selectedBook.title}" (${result.loan.copyBarcode}) to ${selectedMember.name}. Due ${formatDate(result.loan.dueDate)}.`,
        });
        clearBookSelection();
        if (!lockMember) {
          setSelectedMember(undefined);
          setMemberQuery('');
        }
        onIssued?.();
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
        <label className="mb-1 block text-sm font-medium text-secondary-700">Member</label>
        {selectedMember ? (
          <div className="flex items-center justify-between rounded-lg border border-secondary-200 bg-secondary-50 px-3 py-2">
            <div className="text-sm">
              <div className="flex items-center gap-2">
                <p className="font-semibold text-ink">{selectedMember.name}</p>
                {selectedMember.role && (
                  <Badge tone={getRoleBadgeTone(selectedMember.role)}>
                    {ROLE_META[selectedMember.role]?.label ?? selectedMember.role}
                  </Badge>
                )}
                {selectedMember.isBlocked && <Badge tone="danger">Blocked</Badge>}
                {selectedMember.status && selectedMember.status !== 'Active' && (
                  <Badge tone="neutral">{selectedMember.status}</Badge>
                )}
              </div>
              <p className="text-xs text-secondary-500">
                {selectedMember.memberId}
                {selectedMember.rollNumber
                  ? ` · ${selectedMember.role && selectedMember.role !== 'student' ? 'ID' : 'Roll'}: ${selectedMember.rollNumber}`
                  : ''}
                {selectedMember.department ? ` · ${selectedMember.department}` : ''}
              </p>
            </div>
            {!lockMember && (
              <button
                type="button"
                onClick={() => {
                  setSelectedMember(undefined);
                  setMemberQuery('');
                }}
                className="rounded p-1 text-secondary-500 hover:bg-secondary-200"
                aria-label="Change member"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        ) : (
          <div className="relative">
            <input
              aria-label="Search member"
              value={memberQuery}
              onFocus={() => setIsMemberFocused(true)}
              onBlur={() => {
                setTimeout(() => setIsMemberFocused(false), 200);
              }}
              onChange={(e) => {
                setMemberQuery(e.target.value);
                setIsMemberFocused(true);
              }}
              placeholder="Search by name, roll/employee ID, role, or member ID"
              className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
            {isMemberFocused && (
              <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-secondary-200 bg-white py-1 shadow-xl">
                {memberMatches.length === 0 ? (
                  <div className="px-4 py-3 text-center text-xs text-secondary-500">
                    No members found matching &quot;{memberQuery}&quot;.
                  </div>
                ) : (
                  <ul className="divide-y divide-secondary-50">
                    {memberMatches.map((m) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSelectedMember(m);
                            setMemberQuery('');
                            setIsMemberFocused(false);
                          }}
                          className="flex w-full flex-col items-start px-3 py-2 text-left text-sm transition-colors hover:bg-primary-50"
                        >
                          <div className="flex w-full items-center justify-between">
                            <span className="font-semibold text-ink">{m.name}</span>
                            <div className="flex items-center gap-1.5">
                              {m.role && (
                                <Badge tone={getRoleBadgeTone(m.role)}>
                                  {ROLE_META[m.role]?.label ?? m.role}
                                </Badge>
                              )}
                              {m.isBlocked && <Badge tone="danger">Blocked</Badge>}
                              {m.status && m.status !== 'Active' && <Badge tone="neutral">{m.status}</Badge>}
                            </div>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-secondary-500">
                            <span className="font-mono font-medium text-secondary-700">{m.memberId}</span>
                            {m.rollNumber && (
                              <span>
                                · {m.role && m.role !== 'student' ? 'ID' : 'Roll'}:{' '}
                                <strong className="font-mono text-ink">{m.rollNumber}</strong>
                              </span>
                            )}
                            {m.department && <span>· Dept: {m.department}</span>}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
        {selectedMember && (
          <div className="mt-2 space-y-2">
            <p className="text-xs text-secondary-500">
              Active loans: {activeLoansForMember.length} / {settings.maxConcurrentLoans}
              {memberAtLimit && <span className="ml-1 font-medium text-danger-600">— limit reached</span>}
            </p>

            {activeLoansForMember.length > 0 && (
              <div className="rounded-lg border border-secondary-200 bg-secondary-50/70 p-3">
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-secondary-700">
                  Currently Assigned Books ({activeLoansForMember.length})
                </h4>
                <div className="space-y-2">
                  {activeLoansForMember.map((loan) => {
                    const days = overdueDays(loan.dueDate);
                    return (
                      <div
                        key={loan.id}
                        className="flex items-center justify-between gap-3 rounded-md border border-secondary-200 bg-white p-2.5 shadow-xs"
                      >
                        <div className="min-w-0 flex-1 text-xs">
                          <p className="truncate font-medium text-ink">{loan.bookTitle}</p>
                          <p className="text-secondary-500">
                            Acc: <span className="font-mono">{loan.accessionNumber}</span> · Copy:{' '}
                            <span className="font-mono">{loan.copyBarcode}</span> · Due:{' '}
                            <span className="font-medium text-ink">{formatDate(loan.dueDate)}</span>
                            {days > 0 && <span className="ml-1 font-semibold text-danger-600">(Overdue {days}d)</span>}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingLoan(loan)}
                          className="flex shrink-0 items-center gap-1.5"
                        >
                          <Pencil className="size-3.5" />
                          Edit
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-secondary-700">Book</label>
        {selectedBook ? (
          <div className="flex items-center justify-between rounded-lg border border-secondary-200 bg-secondary-50 px-3 py-2">
            <div className="text-sm">
              <p className="font-medium text-ink">{selectedBook.title}</p>
              <p className="text-xs text-secondary-500">
                {selectedBook.accessionNumber} ·{' '}
                {hasHeldCopyForMember
                  ? `Copy ${approvedRequestForMember?.heldCopyBarcode} on hold for this member`
                  : `${selectedBook.availableCopies} available`}
                {scannedCopy && <span className="ml-1 font-mono">· scanned {scannedCopy.barcode}</span>}
              </p>
            </div>
            <button
              type="button"
              onClick={clearBookSelection}
              className="rounded p-1 text-secondary-500 hover:bg-secondary-200"
              aria-label="Change book"
            >
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="relative">
              <ScanLine className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-400" />
              <input
                aria-label="Scan copy barcode"
                value={scanValue}
                disabled={isScanning}
                onChange={(e) => {
                  setScanValue(e.target.value);
                  setScanError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleScan();
                  }
                }}
                placeholder="Scan or type a copy barcode, then press Enter"
                className="w-full rounded-lg border border-secondary-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </div>
            {scanError && <p className="text-xs font-medium text-danger-600">{scanError}</p>}
            <div className="relative">
              <div className="flex items-center gap-2 text-xs text-secondary-400">
                <div className="h-px flex-1 bg-secondary-200" />
                or search
                <div className="h-px flex-1 bg-secondary-200" />
              </div>
              <input
                aria-label="Search book"
                value={bookQuery}
                onFocus={() => setIsBookFocused(true)}
                onBlur={() => {
                  setTimeout(() => setIsBookFocused(false), 200);
                }}
                onChange={(e) => {
                  setBookQuery(e.target.value);
                  setIsBookFocused(true);
                }}
                placeholder="Search by title or accession number"
                className="mt-2 w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
              {isBookFocused && (
                <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-secondary-200 bg-white py-1 shadow-xl">
                  {bookMatches.length === 0 ? (
                    <div className="px-4 py-3 text-center text-xs text-secondary-500">
                      No books found matching &quot;{bookQuery}&quot;.
                    </div>
                  ) : (
                    <ul className="divide-y divide-secondary-50">
                      {bookMatches.map((b) => {
                        const isHeldForThisMember =
                          (selectedMember || initialMemberId) &&
                          requests.some(
                            (r) =>
                              r.status === 'Approved' &&
                              ((selectedMember &&
                                (r.memberId === selectedMember.memberId ||
                                  r.memberId === selectedMember.id ||
                                  r.memberId === selectedMember.rollNumber ||
                                  (r.memberId ?? '').trim().toLowerCase() === (selectedMember.memberId ?? '').trim().toLowerCase())) ||
                                (initialMemberId && (r.memberId ?? '').trim().toLowerCase() === initialMemberId.trim().toLowerCase())) &&
                              r.accessionNumber === b.accessionNumber,
                          );
                        const badgeTone = isHeldForThisMember
                          ? 'accent'
                          : b.availableCopies > 0
                          ? 'success'
                          : b.status === 'Reserved'
                          ? 'accent'
                          : 'warning';
                        const badgeLabel = isHeldForThisMember
                          ? 'Held for Member'
                          : b.availableCopies > 0
                          ? `${b.availableCopies} avail.`
                          : b.status === 'Reserved'
                          ? 'On Hold'
                          : '0 avail.';
                        return (
                          <li key={b.id}>
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setSelectedBook(b);
                                setBookQuery('');
                                setIsBookFocused(false);
                              }}
                              className="flex w-full items-center justify-between px-3 py-2 text-left text-sm transition-colors hover:bg-primary-50"
                            >
                              <div>
                                <span className="font-medium text-ink">{b.title}</span>
                                <span className="ml-2 font-mono text-xs text-secondary-500">{b.accessionNumber}</span>
                              </div>
                              <Badge tone={badgeTone}>{badgeLabel}</Badge>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
        {copyAdvisory && (
          <p className={`mt-1.5 text-xs font-medium ${copyAdvisory.warning ? 'text-danger-600' : 'text-success-700'}`}>{copyAdvisory.message}</p>
        )}
        {isLoadingData && (
          <p className="mt-1.5 text-xs font-medium text-secondary-500">Checking copy availability...</p>
        )}
        {noCopyAvailable && <p className="mt-1.5 text-xs font-medium text-danger-600">No copies currently available.</p>}
      </div>

      {selectedMember && selectedBook && (
        <div className="rounded-lg border border-dashed border-secondary-200 p-3 text-sm text-secondary-600">
          Issue date: <span className="font-medium text-ink">{formatDate(todayISO())}</span> · Due date:{' '}
          <span className="font-medium text-ink">{formatDate(dueDatePreview)}</span> ({settings.loanPeriodDays}-day loan
          period)
        </div>
      )}

      <Button className="w-full" size="lg" disabled={!canSubmit} isLoading={isSubmitting} onClick={handleSubmit}>
        Confirm Issue
      </Button>

      <EditAssignedBookModal
        isOpen={!!editingLoan}
        onClose={() => setEditingLoan(null)}
        loan={editingLoan}
      />
    </div>
  );
}
