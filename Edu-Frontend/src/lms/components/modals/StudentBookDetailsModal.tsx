import { useMemo, useState } from 'react';
import {
  MapPin,
  CheckCircle2,
  Clock,
  ExternalLink,
  Building,
  Maximize2,
  ShieldAlert,
} from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BookCover, resolveCoverUrl } from '@/components/common/BookCover';
import { BookImageViewerModal, type BookImageItem } from '@/components/modals/BookImageViewerModal';
import { cn } from '@/utils/cn';
import type { Book } from '@/types';

interface StudentBookDetailsModalProps {
  book: Book | null;
  isOpen: boolean;
  onClose: () => void;
  onRequest?: (book: Book) => void;
  onReserve?: (book: Book) => void;
  hasOpenRequest?: boolean;
  alreadyReserved?: boolean;
  atLoanLimit?: boolean;
  onViewFullPage?: (bookId: string) => void;
}

export function StudentBookDetailsModal({
  book,
  isOpen,
  onClose,
  onRequest,
  onReserve,
  hasOpenRequest = false,
  alreadyReserved = false,
  atLoanLimit = false,
  onViewFullPage,
}: StudentBookDetailsModalProps) {
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isViewerModalOpen, setViewerModalOpen] = useState(false);

  // Compile all images for gallery (front, back, and other uploaded pages)
  const allBookImages = useMemo<BookImageItem[]>(() => {
    const list: BookImageItem[] = [];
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

  if (!book) return null;

  const isAvailable = book.availableCopies > 0;
  const isReferenceOnly = book.libraryUseOnly;

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Book Details"
        size="xl"
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            {onViewFullPage ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onViewFullPage(book.id)}
              >
                <ExternalLink className="mr-1.5 size-4" /> Open Full Page
              </Button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>

              {!isReferenceOnly && (
                <>
                  {isAvailable ? (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={hasOpenRequest || atLoanLimit}
                      onClick={() => onRequest?.(book)}
                    >
                      {hasOpenRequest ? 'Requested' : atLoanLimit ? 'Loan limit reached' : 'Request Book'}
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={alreadyReserved}
                      onClick={() => onReserve?.(book)}
                    >
                      {alreadyReserved ? 'Reserved' : 'Reserve Book'}
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        }
      >
        <div className="space-y-6">
          {/* Header Badges */}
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
                <Building className="size-3 text-secondary-500" />
                {book.department}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            {/* Left: Book Cover & Gallery */}
            <div className="flex flex-col items-center gap-3 md:col-span-5">
              <div className="group relative">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setViewerModalOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setViewerModalOpen(true);
                    }
                  }}
                  className="relative cursor-pointer overflow-hidden rounded-xl border border-secondary-200 bg-secondary-50 shadow-md transition hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  title="Click to open full view"
                >
                  {activeImage && activeImage.url ? (
                    <img
                      src={resolveCoverUrl(activeImage.url)}
                      alt={activeImage.label}
                      className="h-64 w-44 object-cover"
                    />
                  ) : (
                    <BookCover coverImage={book.coverImage} title={book.title} size="lg" className="h-64 w-44" />
                  )}

                  <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/75 px-3 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-xs">
                      <Maximize2 className="size-3.5" /> Full View
                    </span>
                  </div>
                </div>

                {activeImage && (
                  <div className="mt-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => setViewerModalOpen(true)}
                      className="inline-flex items-center gap-1 rounded bg-secondary-100 px-2 py-0.5 text-xs font-semibold text-secondary-700 hover:bg-secondary-200 hover:text-ink transition-colors"
                      title="Click to open full view"
                    >
                      <span>{activeImage.label}</span>
                      <Maximize2 className="size-3 text-secondary-500" />
                    </button>
                  </div>
                )}
              </div>

              {/* Multiple page thumbnails */}
              {allBookImages.length > 1 && (
                <div className="flex max-w-[240px] gap-2 overflow-x-auto pb-1 pt-1">
                  {allBookImages.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className={cn(
                        'relative shrink-0 overflow-hidden rounded-md border-2 transition-all',
                        idx === activeImageIndex
                          ? 'border-primary-600 ring-2 ring-primary-500/30'
                          : 'border-secondary-200 opacity-60 hover:opacity-100',
                      )}
                      title={img.label}
                    >
                      <img
                        src={resolveCoverUrl(img.url)}
                        alt={img.label}
                        className="h-14 w-10 object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* Shelf Location Highlight Box */}
              <div className="mt-2 flex w-full max-w-[240px] items-start gap-2.5 rounded-xl border border-primary-200 bg-primary-50/70 p-3 text-left">
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary-600" />
                <div>
                  <p className="text-xs font-semibold text-primary-900">Physical Location</p>
                  <p className="font-mono text-sm font-bold text-primary-700">{book.shelfLocation || 'Main Stack'}</p>
                  <p className="mt-0.5 text-[11px] text-primary-800/80">Locate this book on the library floor</p>
                </div>
              </div>
            </div>

            {/* Right: Metadata & Circulation details */}
            <div className="space-y-4 md:col-span-7">
              <div>
                <h3 className="text-lg font-bold text-ink sm:text-xl leading-snug">{book.title}</h3>
                <p className="text-sm font-medium text-secondary-600">by {book.author}</p>
                {book.subject && (
                  <p className="mt-1 text-xs text-secondary-500">
                    <span className="font-semibold text-secondary-700">Subject:</span> {book.subject}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-secondary-200 bg-secondary-50/50 p-4">
                <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="font-medium text-secondary-500">Accession Number</dt>
                    <dd className="font-mono font-semibold text-ink">{book.accessionNumber}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-secondary-500">Department</dt>
                    <dd className="font-medium text-ink">{book.department || '-'}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-secondary-500">Classification</dt>
                    <dd className="font-medium text-ink">{book.classification || '-'}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-secondary-500">Category / Stream</dt>
                    <dd className="font-medium text-ink">{book.category}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-secondary-500">ISBN</dt>
                    <dd className="font-mono font-medium text-ink">{book.isbn || '-'}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-secondary-500">Edition</dt>
                    <dd className="font-medium text-ink">{book.edition || '-'}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-secondary-500">Publisher</dt>
                    <dd className="font-medium text-ink">{book.publisher || '-'}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-secondary-500">Total Copies</dt>
                    <dd className="font-medium text-ink">{book.totalCopies} physical copies held</dd>
                  </div>
                </dl>
              </div>

              {/* Status explanation for students */}
              {isReferenceOnly ? (
                <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0 text-blue-600" />
                  <div>
                    <p className="font-semibold">Library Reading Room Reference</p>
                    <p className="mt-0.5 leading-relaxed text-blue-800">
                      This title is catalogued for in-library study and consultation only. It cannot be issued for home lending.
                    </p>
                  </div>
                </div>
              ) : isAvailable ? (
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold">Available for Borrowing</p>
                    <p className="mt-0.5 leading-relaxed text-emerald-800">
                      {book.availableCopies} {book.availableCopies === 1 ? 'copy is' : 'copies are'} currently on shelf.
                      You can submit an online request or collect it directly from shelf <strong>{book.shelfLocation}</strong>.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
                  <Clock className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">Fully Issued / Waitlist Active</p>
                    <p className="mt-0.5 leading-relaxed text-amber-800">
                      All {book.totalCopies} copies are currently on loan. You can place a reservation to hold the next returned copy.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {/* Enlarged Image Viewer Dialog (rendered to document.body via Portal) */}
      <BookImageViewerModal
        isOpen={isViewerModalOpen}
        onClose={() => setViewerModalOpen(false)}
        title={book.title}
        images={allBookImages}
        activeIndex={activeImageIndex}
        onIndexChange={setActiveImageIndex}
      />
    </>
  );
}
