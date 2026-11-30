import { useMemo, useState } from 'react';
import { Bookmark, X, AlertCircle, Info } from 'lucide-react';
import toast from 'react-hot-toast';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { ROLE_META } from '@/access/permissions';
import { getRoleBadgeTone } from '@/components/forms/MemberForm';
import { useMembersStore } from '@/store/membersStore';
import { useBooksStore } from '@/store/booksStore';
import { useReservationsStore } from '@/store/reservationsStore';
import type { Book, Member } from '@/types';

interface NewReservationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

export function NewReservationModal({ isOpen, onClose, onCreated }: NewReservationModalProps) {
  const members = useMembersStore((s) => s.members);
  const books = useBooksStore((s) => s.books);
  const reserve = useReservationsStore((s) => s.reserve);

  const [selectedMember, setSelectedMember] = useState<Member | undefined>();
  const [memberQuery, setMemberQuery] = useState('');
  const [isMemberFocused, setIsMemberFocused] = useState(false);

  const [selectedBook, setSelectedBook] = useState<Book | undefined>();
  const [bookQuery, setBookQuery] = useState('');
  const [isBookFocused, setIsBookFocused] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const memberMatches = useMemo(() => {
    if (selectedMember) return [];
    const q = memberQuery.trim().toLowerCase();
    if (!q) return members.slice(0, 20);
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
    const candidateBooks = books.filter((b) => b.status !== 'Retired' && !b.libraryUseOnly);
    if (!q) return candidateBooks.slice(0, 20);
    return candidateBooks
      .filter((b) => {
        const title = (b.title ?? '').toLowerCase();
        const accession = (b.accessionNumber ?? '').toLowerCase();
        const isbn = (b.isbn ?? '').toLowerCase();
        const author = (b.author ?? '').toLowerCase();
        return title.includes(q) || accession.includes(q) || isbn.includes(q) || author.includes(q);
      })
      .slice(0, 20);
  }, [bookQuery, books, selectedBook]);

  function resetForm() {
    setSelectedMember(undefined);
    setMemberQuery('');
    setSelectedBook(undefined);
    setBookQuery('');
    setError(null);
  }

  function handleClose() {
    resetForm();
    onClose();
  }

  const isBookAvailable = selectedBook && selectedBook.availableCopies > 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMember || !selectedBook) return;

    if (selectedBook.availableCopies > 0) {
      setError(
        `"${selectedBook.title}" currently has ${selectedBook.availableCopies} available copy. Please issue it directly at Circulation -> Issue a Book instead of reserving.`,
      );
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const result = await reserve(selectedMember.memberId, selectedBook.accessionNumber);
      if (result.success) {
        toast.success(
          `Reservation placed for ${selectedMember.name} (#${result.reservation.queuePosition} in queue).`,
        );
        handleClose();
        onCreated?.();
      } else {
        setError(result.error);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="New Book Reservation" size="lg">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-lg border border-accent-200 bg-accent-50/70 p-3.5 text-xs text-accent-800">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 size-4 shrink-0 text-accent-600" />
            <div>
              <p className="font-semibold text-accent-900">Desk Reservation Policy</p>
              <p className="mt-0.5 leading-relaxed text-accent-700">
                Reservations are intended for titles where <strong>all copies are currently checked out (0 available)</strong>.
                When placed, the member enters a FIFO waiting queue. When a copy is returned, it is automatically held for
                pickup.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-danger-200 bg-danger-50 p-3 text-xs text-danger-700">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger-500" />
            <p>{error}</p>
          </div>
        )}

        {/* Member Field */}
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
            </div>
          ) : (
            <div className="relative">
              <input
                aria-label="Search member"
                value={memberQuery}
                onFocus={() => setIsMemberFocused(true)}
                onBlur={() => setTimeout(() => setIsMemberFocused(false), 200)}
                onChange={(e) => {
                  setMemberQuery(e.target.value);
                  setIsMemberFocused(true);
                }}
                placeholder="Search member by name, roll/employee ID, role, or ID..."
                className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
              {isMemberFocused && (
                <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-secondary-200 bg-white py-1 shadow-xl">
                  {memberMatches.length === 0 ? (
                    <div className="px-4 py-3 text-center text-xs text-secondary-500">
                      {memberQuery.trim()
                        ? `No members found matching "${memberQuery}".`
                        : 'No members registered in the system.'}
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
                              setError(null);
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
        </div>

        {/* Book Field */}
        <div>
          <label className="mb-1 block text-sm font-medium text-secondary-700">Book Title</label>
          {selectedBook ? (
            <div className="rounded-lg border border-secondary-200 bg-secondary-50 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm text-ink">{selectedBook.title}</p>
                  <p className="font-mono text-xs text-secondary-500">
                    {selectedBook.accessionNumber} · {selectedBook.author}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBook(undefined);
                    setBookQuery('');
                    setError(null);
                  }}
                  className="rounded p-1 text-secondary-500 hover:bg-secondary-200"
                  aria-label="Change book"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="mt-2 flex items-center gap-2">
                {isBookAvailable ? (
                  <Badge tone="warning">
                    {selectedBook.availableCopies} copy available (Issue directly)
                  </Badge>
                ) : (
                  <Badge tone="accent">Fully Issued (0 available — eligible to reserve)</Badge>
                )}
              </div>
            </div>
          ) : (
            <div className="relative">
              <input
                aria-label="Search book"
                value={bookQuery}
                onFocus={() => setIsBookFocused(true)}
                onBlur={() => setTimeout(() => setIsBookFocused(false), 200)}
                onChange={(e) => {
                  setBookQuery(e.target.value);
                  setIsBookFocused(true);
                }}
                placeholder="Search title, author, or accession number..."
                className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
              {isBookFocused && (
                <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-secondary-200 bg-white py-1 shadow-xl">
                  {bookMatches.length === 0 ? (
                    <div className="px-4 py-3 text-center text-xs text-secondary-500">
                      {bookQuery.trim()
                        ? `No books found matching "${bookQuery}".`
                        : 'No books available to reserve.'}
                    </div>
                  ) : (
                    <ul className="divide-y divide-secondary-50">
                      {bookMatches.map((b) => {
                        const isAvail = b.availableCopies > 0;
                        return (
                          <li key={b.id}>
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setSelectedBook(b);
                                setBookQuery('');
                                setIsBookFocused(false);
                                setError(null);
                              }}
                              className="flex w-full items-center justify-between px-3 py-2 text-left text-sm transition-colors hover:bg-primary-50"
                            >
                              <div className="min-w-0 flex-1 pr-3">
                                <p className="truncate font-medium text-ink">{b.title}</p>
                                <p className="font-mono text-xs text-secondary-500">{b.accessionNumber}</p>
                              </div>
                              <Badge tone={isAvail ? 'neutral' : 'accent'}>
                                {isAvail ? `${b.availableCopies} avail.` : 'Fully Issued'}
                              </Badge>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            disabled={!selectedMember || !selectedBook || isBookAvailable}
          >
            <Bookmark className="mr-1.5 size-4" /> Place Reservation
          </Button>
        </div>
      </form>
    </Modal>
  );
}

