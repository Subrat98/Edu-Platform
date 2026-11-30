import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  BookOpen,
  MapPin,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Building,
  Maximize2,
} from 'lucide-react';
import { BookImageViewerModal, type BookImageItem } from '@/components/modals/BookImageViewerModal';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { BookCover, resolveCoverUrl } from '@/components/common/BookCover';
import { useBooksStore } from '@/store/booksStore';
import { useReservationsStore } from '@/store/reservationsStore';
import { useRequestsStore } from '@/store/requestsStore';
import { useCurrentMember } from '@/hooks/useCurrentMember';
import * as booksApi from '@/api/endpoints/books';
import { ROUTES } from '@/routes/routePaths';
import { cn } from '@/utils/cn';
import type { Book } from '@/types';

export function StudentBookDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const storeBook = useBooksStore((s) => s.getById(id ?? ''));
  const [fetchedBook, setFetchedBook] = useState<Book | null>(null);
  const [isLoading, setIsLoading] = useState(!storeBook);

  const book = storeBook ?? fetchedBook;

  const reservations = useReservationsStore((s) => s.reservations);
  const fetchMyReservations = useReservationsStore((s) => s.fetchMyReservations);
  const reserve = useReservationsStore((s) => s.reserve);

  const requests = useRequestsStore((s) => s.requests);
  const fetchMyRequests = useRequestsStore((s) => s.fetchMyRequests);
  const requestBook = useRequestsStore((s) => s.request);
  const isAtLoanLimit = useRequestsStore((s) => s.isAtLoanLimit);

  const member = useCurrentMember();
  const atLoanLimit = member ? isAtLoanLimit(member.memberId) : false;

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isViewerModalOpen, setViewerModalOpen] = useState(false);

  useEffect(() => {
    void fetchMyReservations();
    void fetchMyRequests();
  }, [fetchMyReservations, fetchMyRequests]);

  useEffect(() => {
    if (!storeBook && id) {
      setIsLoading(true);
      booksApi
        .getBook(id)
        .then((b) => {
          setFetchedBook(b);
          setIsLoading(false);
        })
        .catch((err) => {
          console.error('Failed to load book details:', err);
          setIsLoading(false);
        });
    }
  }, [id, storeBook]);

  function alreadyReserved(b: Book) {
    return reservations.some(
      (r) => r.accessionNumber === b.accessionNumber && (r.status === 'Waiting' || r.status === 'Ready'),
    );
  }

  function hasOpenRequest(b: Book) {
    return requests.some(
      (r) => r.accessionNumber === b.accessionNumber && (r.status === 'Pending' || r.status === 'Approved'),
    );
  }

  async function handleRequest(b: Book) {
    if (!member) return;
    const result = await requestBook(member.memberId, b.accessionNumber);
    if (result.success) {
      toast.success(`Requested "${b.title}". You will be notified once the librarian approves it.`);
    } else {
      toast.error(result.error);
    }
  }

  async function handleReserve(b: Book) {
    if (!member) return;
    if (alreadyReserved(b)) {
      toast.error('You already have a pending reservation for this title.');
      return;
    }
    const result = await reserve(member.memberId, b.accessionNumber);
    if (result.success) {
      toast.success('Reservation placed. You will be notified when a copy becomes available.');
    } else {
      toast.error(result.error);
    }
  }

  const allBookImages = useMemo<BookImageItem[]>(() => {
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
    if (list.length === 0 && book) {
      list.push({
        id: 'cover',
        url: book.coverImage || '',
        type: 'front',
        label: 'Front Cover',
      });
    }
    return list;
  }, [book]);

  const activeImage = allBookImages[activeImageIndex] ?? allBookImages[0];

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-4 border-primary-600 border-t-transparent" />
      </div>
    );
  }

  if (!book) {
    return (
      <div>
        <PageHeader
          title="Book Not Found"
          breadcrumbs={[{ label: 'Catalogue', href: ROUTES.studentCatalogue }, { label: 'Not Found' }]}
        />
        <EmptyState
          icon={BookOpen}
          title="Book details not found"
          description="This book may have been updated or removed from the library catalogue."
          action={{ label: 'Back to Catalogue', onClick: () => navigate(ROUTES.studentCatalogue) }}
        />
      </div>
    );
  }

  const isAvailable = book.availableCopies > 0;
  const isReferenceOnly = book.libraryUseOnly;
  const isRequested = hasOpenRequest(book);
  const isReserved = alreadyReserved(book);

  return (
    <div className="space-y-6">
      <PageHeader
        title={book.title}
        breadcrumbs={[{ label: 'Catalogue', href: ROUTES.studentCatalogue }, { label: book.accessionNumber }]}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => navigate(ROUTES.studentCatalogue)}>
              <ArrowLeft className="mr-1.5 size-4" /> Back to Catalogue
            </Button>

            {!isReferenceOnly && (
              <>
                {isAvailable ? (
                  <Button
                    variant="primary"
                    disabled={isRequested || atLoanLimit}
                    onClick={() => void handleRequest(book)}
                  >
                    {isRequested ? 'Requested' : atLoanLimit ? 'Limit reached' : 'Request Book'}
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    disabled={isReserved}
                    onClick={() => void handleReserve(book)}
                  >
                    {isReserved ? 'Reserved' : 'Reserve Book'}
                  </Button>
                )}
              </>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Gallery & Location */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-secondary-200 bg-white p-5 shadow-xs">
            <div className="flex flex-col items-center">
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
                  className="relative cursor-pointer overflow-hidden rounded-xl border border-secondary-200 shadow-sm transition hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                  title="Click to open full view"
                >
                  {activeImage ? (
                    <img
                      src={resolveCoverUrl(activeImage.url)}
                      alt={activeImage.label}
                      className="h-72 w-52 object-cover"
                    />
                  ) : (
                    <BookCover coverImage={book.coverImage} title={book.title} size="lg" className="h-72 w-52" />
                  )}

                  {activeImage && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-xs">
                        <Maximize2 className="size-3.5" /> Full View
                      </span>
                    </div>
                  )}
                </div>

                {activeImage && (
                  <div className="mt-2 text-center">
                    <button
                      type="button"
                      onClick={() => setViewerModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-secondary-100 px-3 py-1 text-xs font-semibold text-secondary-700 hover:bg-secondary-200 transition-colors"
                      title="Click to open full view"
                    >
                      <span>{activeImage.label}</span>
                      <Maximize2 className="size-3 text-secondary-500" />
                    </button>
                  </div>
                )}
              </div>

              {allBookImages.length > 1 && (
                <div className="mt-3 flex max-w-[280px] gap-2 overflow-x-auto pb-1 pt-1">
                  {allBookImages.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className={cn(
                        'relative flex-shrink-0 overflow-hidden rounded-md border-2 transition-all',
                        idx === activeImageIndex
                          ? 'border-primary-600 ring-2 ring-primary-500/30'
                          : 'border-secondary-200 opacity-60 hover:opacity-100',
                      )}
                      title={img.label}
                    >
                      <img
                        src={resolveCoverUrl(img.url)}
                        alt={img.label}
                        className="h-16 w-11 object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-5 border-t border-secondary-100 pt-4">
              <div className="flex items-start gap-3 rounded-lg border border-primary-200 bg-primary-50/70 p-3.5">
                <MapPin className="mt-0.5 size-5 shrink-0 text-primary-600" />
                <div>
                  <p className="text-xs font-semibold text-primary-900">Physical Shelf Location</p>
                  <p className="font-mono text-base font-bold text-primary-700">{book.shelfLocation || 'Main Stack'}</p>
                  <p className="mt-0.5 text-xs text-primary-800">Visit this shelf in the library to browse or retrieve the book.</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Book Details & Availability */}
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-xl border border-secondary-200 bg-white p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={
                  isReferenceOnly
                    ? 'primary'
                    : isAvailable
                    ? 'success'
                    : book.status === 'Reserved'
                    ? 'accent'
                    : 'warning'
                }
              >
                {isReferenceOnly
                  ? 'Library Use Only'
                  : isAvailable
                  ? `${book.availableCopies} of ${book.totalCopies} Available`
                  : book.status === 'Reserved'
                  ? 'Reserved / On Hold'
                  : 'Fully Issued'}
              </Badge>

              <Badge tone="neutral">{book.category}</Badge>
              {book.classification && <Badge tone="neutral">{book.classification}</Badge>}
              {book.department && (
                <span className="inline-flex items-center gap-1 rounded-md bg-secondary-100 px-2.5 py-0.5 text-xs font-medium text-secondary-700">
                  <Building className="size-3.5 text-secondary-500" />
                  {book.department}
                </span>
              )}
            </div>

            <div>
              <h2 className="text-xl font-bold text-ink sm:text-2xl leading-snug">{book.title}</h2>
              <p className="mt-1 text-base font-medium text-secondary-600">by {book.author}</p>
              {book.subject && (
                <p className="mt-2 text-sm text-secondary-600">
                  <span className="font-semibold text-ink">Subject:</span> {book.subject}
                </p>
              )}
            </div>

            <div className="border-t border-secondary-100 pt-5">
              <h3 className="text-sm font-bold uppercase tracking-wider text-secondary-500 mb-3">Book Specifications</h3>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <div className="rounded-lg bg-secondary-50 p-2.5">
                  <dt className="text-xs text-secondary-500 font-medium">Accession Number</dt>
                  <dd className="font-mono text-sm font-bold text-ink">{book.accessionNumber}</dd>
                </div>
                <div className="rounded-lg bg-secondary-50 p-2.5">
                  <dt className="text-xs text-secondary-500 font-medium">Department</dt>
                  <dd className="font-semibold text-ink">{book.department || '-'}</dd>
                </div>
                <div className="rounded-lg bg-secondary-50 p-2.5">
                  <dt className="text-xs text-secondary-500 font-medium">Classification</dt>
                  <dd className="font-semibold text-ink">{book.classification || '-'}</dd>
                </div>
                <div className="rounded-lg bg-secondary-50 p-2.5">
                  <dt className="text-xs text-secondary-500 font-medium">Category / Stream</dt>
                  <dd className="font-semibold text-ink">{book.category}</dd>
                </div>
                <div className="rounded-lg bg-secondary-50 p-2.5">
                  <dt className="text-xs text-secondary-500 font-medium">ISBN</dt>
                  <dd className="font-mono text-sm text-ink">{book.isbn || '-'}</dd>
                </div>
                <div className="rounded-lg bg-secondary-50 p-2.5">
                  <dt className="text-xs text-secondary-500 font-medium">Edition</dt>
                  <dd className="text-ink">{book.edition || '-'}</dd>
                </div>
                <div className="rounded-lg bg-secondary-50 p-2.5">
                  <dt className="text-xs text-secondary-500 font-medium">Publisher</dt>
                  <dd className="text-ink">{book.publisher || '-'}</dd>
                </div>
                <div className="rounded-lg bg-secondary-50 p-2.5">
                  <dt className="text-xs text-secondary-500 font-medium">Copies Held</dt>
                  <dd className="font-semibold text-ink">{book.totalCopies} copies in library</dd>
                </div>
              </dl>
            </div>

            {/* Guidance banner */}
            <div className="border-t border-secondary-100 pt-5">
              {isReferenceOnly ? (
                <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/80 p-4 text-sm text-blue-900">
                  <ShieldAlert className="mt-0.5 size-5 shrink-0 text-blue-600" />
                  <div>
                    <p className="font-semibold text-blue-950">Reference Material — In-Library Reading Only</p>
                    <p className="mt-1 leading-relaxed text-blue-800">
                      This book is part of the library reference collection and cannot be loaned out for home use.
                      You are welcome to read and study this book inside the library reading hall.
                    </p>
                  </div>
                </div>
              ) : isAvailable ? (
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-900">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold text-emerald-950">Book is Ready on Shelf</p>
                    <p className="mt-1 leading-relaxed text-emerald-800">
                      There are <strong>{book.availableCopies} available copies</strong>.
                      You can click the &quot;Request Book&quot; button above to request a hold from the librarian, or walk directly to shelf <strong>{book.shelfLocation}</strong> to borrow it at the circulation desk.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-900">
                  <Clock className="mt-0.5 size-5 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold text-amber-950">All Copies Currently Checked Out</p>
                    <p className="mt-1 leading-relaxed text-amber-800">
                      All copies of this title are currently on loan. Click the &quot;Reserve Book&quot; button above to join the waitlist.
                      As soon as a copy is returned, the library will hold it for you and notify you for pickup.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Enlarged Image Viewer Dialog (rendered to document.body via Portal) */}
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

