import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { resolveCoverUrl } from '@/components/common/BookCover';
import { BookImageMagnifier } from '@/components/common/BookImageMagnifier';
import { cn } from '@/utils/cn';

export interface BookImageItem {
  id: string;
  url: string;
  label: string;
  type?: 'front' | 'back' | 'other';
}

interface BookImageViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  images: BookImageItem[];
  activeIndex: number;
  onIndexChange: (index: number) => void;
}

export function BookImageViewerModal({
  isOpen,
  onClose,
  title,
  images,
  activeIndex,
  onIndexChange,
}: BookImageViewerModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        if (images.length > 1) {
          onIndexChange((activeIndex - 1 + images.length) % images.length);
        }
      } else if (e.key === 'ArrowRight') {
        if (images.length > 1) {
          onIndexChange((activeIndex + 1) % images.length);
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose, images.length, activeIndex, onIndexChange]);

  if (!isOpen || images.length === 0) return null;

  const currentImage = images[activeIndex] ?? images[0];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} image viewer`}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md transition-opacity"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[96vh] max-w-[96vw] flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header / controls */}
        <div className="mb-2.5 flex w-full items-center justify-between px-2 text-white">
          <div className="flex items-center gap-2 overflow-hidden pr-4">
            <span className="truncate text-sm font-semibold sm:text-base">{title}</span>
            <span className="shrink-0 rounded bg-white/20 px-2 py-0.5 text-xs text-white">
              {currentImage.label} ({activeIndex + 1} of {images.length})
            </span>
            <span className="hidden sm:inline-block text-xs text-white/60">
              · Move cursor on image to zoom &amp; explore
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-full bg-white/20 p-1.5 text-white transition hover:bg-white/40 focus:outline-none focus:ring-2 focus:ring-white"
            aria-label="Close image viewer"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Main image display with magnifier */}
        <div className="relative flex items-center justify-center overflow-hidden rounded-xl bg-black/50 p-2 shadow-2xl">
          <BookImageMagnifier
            src={currentImage.url}
            alt={currentImage.label}
            className="max-h-[75vh] max-w-[85vw] rounded-lg object-contain shadow-md"
            containerClassName="border-white/10 bg-transparent shadow-none"
            zoomScale={2.2}
            label={currentImage.label}
          />

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => onIndexChange((activeIndex - 1 + images.length) % images.length)}
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/70 p-2.5 text-white transition hover:bg-black/95 focus:outline-none focus:ring-2 focus:ring-white"
                aria-label="Previous image"
              >
                <ChevronLeft className="size-6" />
              </button>
              <button
                type="button"
                onClick={() => onIndexChange((activeIndex + 1) % images.length)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/70 p-2.5 text-white transition hover:bg-black/95 focus:outline-none focus:ring-2 focus:ring-white"
                aria-label="Next image"
              >
                <ChevronRight className="size-6" />
              </button>
            </>
          )}
        </div>

        {/* Thumbnail strip */}
        {images.length > 1 && (
          <div className="mt-3 flex max-w-[85vw] gap-2 overflow-x-auto py-1">
            {images.map((img, idx) => (
              <button
                key={`viewer-thumb-${img.id || idx}`}
                type="button"
                onClick={() => onIndexChange(idx)}
                className={cn(
                  'relative shrink-0 overflow-hidden rounded-md border-2 transition-all',
                  idx === activeIndex
                    ? 'border-white ring-2 ring-primary-400'
                    : 'border-white/30 opacity-60 hover:opacity-100',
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
      </div>
    </div>,
    document.body,
  );
}

