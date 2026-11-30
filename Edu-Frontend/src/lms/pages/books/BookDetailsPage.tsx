import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Printer, Pencil, Maximize2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { BookCover, resolveCoverUrl } from '@/components/common/BookCover';
import { BookImageViewerModal } from '@/components/modals/BookImageViewerModal';
import { useBooksStore } from '@/store/booksStore';
import { useLoansStore } from '@/store/loansStore';
import { useMembersStore } from '@/store/membersStore';
import { useCopiesStore } from '@/store/copiesStore';
import { useCan } from '@/access/useCan';
import { useAuthStore } from '@/store/authStore';
import { BarcodeLabelsSheet } from '@/components/modals/BarcodeLabelsSheet';
import { CopyStatusModal } from '@/components/modals/CopyStatusModal';
import { formatDate } from '@/utils/date';
import { ROUTES } from '@/routes/routePaths';
import { cn } from '@/utils/cn';
import type { BookCopy } from '@/types';

export function BookDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const can = useCan();
  const currentUser = useAuthStore((s) => s.currentUser);
  const canManageCopies =
    can('books', 'edit') ||
    can('circulation', 'edit') ||
    currentUser?.role === 'admin' ||
    currentUser?.role === 'librarian' ||
    currentUser?.role === 'staff' ||
    !currentUser;

  const book = useBooksStore((s) => s.getById(id ?? ''));
  const fetchBooks = useBooksStore((s) => s.fetchBooks);
  const loans = useLoansStore((s) => s.loans);
  const members = useMembersStore((s) => s.members);
  const allCopies = useCopiesStore((s) => s.copies);
  const fetchCopiesByBook = useCopiesStore((s) => s.fetchByBook);

  const [labelsOpen, setLabelsOpen] = useState(false);
  const [selectedCopy, setSelectedCopy] = useState<BookCopy | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isViewerModalOpen, setViewerModalOpen] = useState(false);

  // Books aren't fetched by this page directly (the catalogue list page
  // owns that) — if the user navigated here directly (e.g. a bookmark or
  // page refresh), make sure the list is loaded so getById can resolve.
  useEffect(() => {
    if (!book) void fetchBooks();
  }, [book, fetchBooks]);

  useEffect(() => {
    if ((location.state as { printLabels?: boolean } | null)?.printLabels) {
      setLabelsOpen(true);
      navigate(location.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (book) void fetchCopiesByBook(book.id);
  }, [book?.id, fetchCopiesByBook]);

  // Compile all images for gallery
  const allBookImages = useMemo(() => {
    const list: { id: string; url: string; type: 'front' | 'back' | 'other'; label: string }[] = [];
    if (book?.images && book.images.length > 0) {
      book.images.forEach((img, idx) => {
        let label = 'Other Page';
        if (img.imageType === 'front') label = 'Front Page';
        else if (img.imageType === 'back') label = 'Back Page';
        else label = img.caption || `Page ${idx + 1}`;
        list.push({
          id: img.id,
          url: img.imageUrl,
          type: img.imageType,
          label,
        });
      });
    } else {
      if (book?.coverImage) {
        list.push({
          id: 'front',
          url: book.coverImage,
          type: 'front',
          label: 'Front Page',
        });
      }
      if (book?.backCoverImage) {
        list.push({
          id: 'back',
          url: book.backCoverImage,
          type: 'back',
          label: 'Back Page',
        });
      }
    }
    return list;
  }, [book]);

  const activeImage = allBookImages[activeImageIndex] ?? allBookImages[0];

  const bookLoans = useMemo(
    () => (book ? loans.filter((l) => l.accessionNumber === book.accessionNumber) : []),
    [loans, book],
  );
  const activeLoans = useMemo(() => bookLoans.filter((l) => l.status === 'Active'), [bookLoans]);
  const history = useMemo(
    () => [...bookLoans].sort((a, b) => (a.issueDate < b.issueDate ? 1 : -1)),
    [bookLoans],
  );
  const copies = useMemo(
    () =>
      book
        ? allCopies.filter((c) => c.accessionNumber === book.accessionNumber).sort((a, b) => a.copyNumber - b.copyNumber)
        : [],
    [allCopies, book],
  );

  function handleOpenCopyStatus(copy: BookCopy) {
    setSelectedCopy(copy);
  }

  function memberName(memberId: string) {
    return members.find((m) => m.memberId === memberId)?.name ?? memberId;
  }

  if (!book) {
    return (
      <div>
        <PageHeader title="Book Not Found" breadcrumbs={[{ label: 'Books Catalogue', href: ROUTES.books }, { label: 'Not Found' }]} />
        <EmptyState
          icon={BookOpen}
          title="This book could not be found"
          description="It may have been removed from the catalogue."
          action={{ label: 'Back to Catalogue', onClick: () => navigate(ROUTES.books) }}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={book.title}
        breadcrumbs={[{ label: 'Books Catalogue', href: ROUTES.books }, { label: book.accessionNumber }]}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setLabelsOpen(true)}>
              <Printer className="size-4" /> Print Labels
            </Button>
            <Button variant="outline" onClick={() => navigate(ROUTES.books)}>
              <ArrowLeft className="size-4" /> Back
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-secondary-100 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge tone={book.status === 'Available' ? 'success' : book.status === 'Fully Issued' ? 'warning' : book.status === 'Reserved' ? 'accent' : 'neutral'}>
              {book.status}
            </Badge>
            {book.libraryUseOnly && <Badge tone="primary">Library Use Only</Badge>}
            <Badge tone="neutral">{book.category}</Badge>
            {book.classification && <Badge tone="neutral">{book.classification}</Badge>}
          </div>

          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            {/* Book Image Gallery */}
            <div className="flex flex-col items-center gap-2 sm:items-start">
              <div className="group relative">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => activeImage && setViewerModalOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (activeImage) setViewerModalOpen(true);
                    }
                  }}
                  className="relative cursor-pointer overflow-hidden rounded-lg border border-secondary-200 shadow-sm transition hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                  title="Click to open full view"
                >
                  {activeImage ? (
                    <img
                      src={resolveCoverUrl(activeImage.url)}
                      alt={activeImage.label}
                      className="h-44 w-32 object-cover"
                    />
                  ) : (
                    <BookCover coverImage={book.coverImage} title={book.title} size="lg" />
                  )}

                  {activeImage && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                      <span className="inline-flex items-center gap-1 rounded bg-black/60 px-2 py-1 text-xs font-medium text-white backdrop-blur-xs">
                        <Maximize2 className="size-3.5" /> Full View
                      </span>
                    </div>
                  )}
                </div>

                {activeImage && (
                  <div className="mt-1 text-center sm:text-left">
                    <button
                      type="button"
                      onClick={() => setViewerModalOpen(true)}
                      className="inline-flex items-center gap-1 rounded bg-secondary-100 px-2 py-0.5 text-[11px] font-semibold text-secondary-700 hover:bg-secondary-200 transition-colors"
                      title="Click to open full view"
                    >
                      <span>{activeImage.label}</span>
                      <Maximize2 className="size-3 text-secondary-500" />
                    </button>
                  </div>
                )}
              </div>

              {/* Thumbnails if multiple images exist */}
              {allBookImages.length > 1 && (
                <div className="flex max-w-[280px] gap-1.5 overflow-x-auto pb-1 pt-1">
                  {allBookImages.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className={cn(
                        'relative flex-shrink-0 overflow-hidden rounded border transition-all',
                        idx === activeImageIndex
                          ? 'border-primary-600 ring-2 ring-primary-500/30'
                          : 'border-secondary-200 opacity-70 hover:opacity-100',
                      )}
                      title={img.label}
                    >
                      <img
                        src={resolveCoverUrl(img.url)}
                        alt={img.label}
                        className="h-12 w-9 object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <dl className="grid flex-1 grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-secondary-500">Accession Number</dt>
                <dd className="font-medium text-ink">{book.accessionNumber}</dd>
              </div>
              <div>
                <dt className="text-secondary-500">Author</dt>
                <dd className="font-medium text-ink">{book.author}</dd>
              </div>
              <div>
                <dt className="text-secondary-500">Subject</dt>
                <dd className="font-medium text-ink">{book.subject || '-'}</dd>
              </div>
              <div>
                <dt className="text-secondary-500">Classification</dt>
                <dd className="font-medium text-ink">{book.classification || '-'}</dd>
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
                <dt className="text-secondary-500">Edition</dt>
                <dd className="font-medium text-ink">{book.edition ?? '-'}</dd>
              </div>
              <div>
                <dt className="text-secondary-500">Shelf Location</dt>
                <dd className="font-medium text-ink">{book.shelfLocation}</dd>
              </div>
              <div>
                <dt className="text-secondary-500">Total / Available Copies</dt>
                <dd className="font-medium text-ink">
                  {book.totalCopies} / {book.availableCopies}
                </dd>
              </div>
              <div>
                <dt className="text-secondary-500">Department</dt>
                <dd className="font-medium text-ink">{book.department ?? '-'}</dd>
              </div>
              <div>
                <dt className="text-secondary-500">Price</dt>
                <dd className="font-medium text-ink">{book.price ? `₹${book.price}` : '-'}</dd>
              </div>
              <div>
                <dt className="text-secondary-500">Date of Purchase</dt>
                <dd className="font-medium text-ink">
                  {book.dateOfPurchase ? formatDate(book.dateOfPurchase) : book.acquisitionDate ? formatDate(book.acquisitionDate) : '-'}
                </dd>
              </div>
              <div>
                <dt className="text-secondary-500">Acquisition Source</dt>
                <dd className="font-medium text-ink">{book.acquisitionSource || '-'}</dd>
              </div>
              <div>
                <dt className="text-secondary-500">Added On</dt>
                <dd className="font-medium text-ink">{formatDate(book.addedDate)}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">Copy Status</h3>
              {canManageCopies && copies.length > 0 && (
                <span className="text-xs text-secondary-500">
                  Click the <Pencil className="inline size-3 text-primary-600" /> <strong>Edit</strong> button on any copy to change its status
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {copies.length === 0 ? (
                <p className="text-sm text-secondary-500">No copies recorded for this book.</p>
              ) : (
                copies.map((copy) => (
                  <div
                    key={copy.id}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-xs font-medium shadow-2xs',
                      copy.status === 'Available' && 'border-success-500/30 bg-success-50 text-success-700',
                      copy.status === 'Held' && 'border-warning-500/30 bg-warning-50 text-warning-700',
                      copy.status === 'Issued' && 'border-primary-500/30 bg-primary-50 text-primary-700',
                      (copy.status === 'Lost' || copy.status === 'Damaged') && 'border-danger-500/30 bg-danger-50 text-danger-700',
                      copy.status === 'Withdrawn' && 'border-secondary-300 bg-secondary-100 text-secondary-700',
                    )}
                  >
                    <span>
                      {copy.barcode} · {copy.status}
                    </span>
                    {canManageCopies && (
                      <button
                        type="button"
                        onClick={() => handleOpenCopyStatus(copy)}
                        className="ml-1 inline-flex items-center gap-1 rounded border border-secondary-300 bg-white px-2 py-0.5 text-xs font-sans font-semibold text-secondary-700 shadow-2xs transition-colors hover:border-primary-400 hover:bg-primary-50 hover:text-primary-700 focus:outline-hidden focus:ring-2 focus:ring-primary-500/20"
                        title={`Edit status for copy ${copy.barcode}`}
                        aria-label={`Edit status for copy ${copy.barcode}`}
                      >
                        <Pencil className="size-3 text-primary-600" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-ink">Currently Issued To</h3>
          {activeLoans.length === 0 ? (
            <p className="text-sm text-secondary-500">All copies are currently available.</p>
          ) : (
            <ul className="space-y-2">
              {activeLoans.map((loan) => (
                <li key={loan.id} className="rounded-lg border border-secondary-100 p-2.5 text-sm">
                  <p className="font-medium text-ink">{memberName(loan.memberId)}</p>
                  <p className="font-mono text-xs text-secondary-500">
                    {loan.copyBarcode} · Due {formatDate(loan.dueDate)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-ink">Issue History</h3>
        {history.length === 0 ? (
          <p className="text-sm text-secondary-500">This book has not been issued yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-secondary-100 text-xs uppercase text-secondary-500">
                  <th className="px-3 py-2">Member</th>
                  <th className="px-3 py-2">Issue Date</th>
                  <th className="px-3 py-2">Due Date</th>
                  <th className="px-3 py-2">Return Date</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map((loan) => (
                  <tr key={loan.id} className="border-b border-secondary-50 last:border-0">
                    <td className="px-3 py-2">{memberName(loan.memberId)}</td>
                    <td className="px-3 py-2">{formatDate(loan.issueDate)}</td>
                    <td className="px-3 py-2">{formatDate(loan.dueDate)}</td>
                    <td className="px-3 py-2">{formatDate(loan.returnDate)}</td>
                    <td className="px-3 py-2">
                      <Badge tone={loan.status === 'Active' ? 'success' : 'neutral'}>{loan.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {labelsOpen && <BarcodeLabelsSheet book={book} copies={copies} onClose={() => setLabelsOpen(false)} />}

      {selectedCopy && <CopyStatusModal copy={selectedCopy} onClose={() => setSelectedCopy(null)} />}

      {/* Enlarged Image Viewer Modal with Zoom */}
      <BookImageViewerModal
        isOpen={isViewerModalOpen}
        onClose={() => setViewerModalOpen(false)}
        title={book.title}
        images={allBookImages}
        activeIndex={activeImageIndex}
        onIndexChange={setActiveImageIndex}
      />
    </div>
  );
}
