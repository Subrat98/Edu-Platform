import { useEffect, useRef, useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Images, ScanLine, Star, UploadCloud, X } from 'lucide-react';
import { bookSchema, MAX_COVER_IMAGE_SIZE, type BookFormValues } from '@/utils/validators/bookSchema';
import { BOOK_CATEGORIES, BOOK_DEPARTMENTS, type Book } from '@/types';
import { Button } from '@/components/common/Button';
import { resolveCoverUrl } from '@/components/common/BookCover';
import { validateIsbn } from '@/utils/barcode';
import { cn } from '@/utils/cn';

interface BookFormProps {
  initialValues?: Partial<BookFormValues>;
  existingBook?: Book;
  onSubmit: (values: BookFormValues) => void;
  onCancel: () => void;
}

interface ImageItem {
  id: string;
  name: string;
  previewUrl: string;
  file?: File;
  size?: number;
  isExisting?: boolean;
}

function buildDefaultValues(existingBook?: Book, initialValues?: Partial<BookFormValues>): BookFormValues {
  const merged = { ...existingBook, ...initialValues };
  return {
    accessionNumber: merged.accessionNumber ?? '',
    title: merged.title ?? '',
    author: merged.author ?? '',
    category: merged.category ?? 'Arts',
    department: merged.department ?? '',
    dateOfPurchase: merged.dateOfPurchase ?? existingBook?.acquisitionDate ?? '',
    coverImage: merged.coverImage ?? undefined,
    backCoverImage: merged.backCoverImage ?? undefined,
    otherImages: [],
    deletedImageIds: [],
    price: merged.price ?? undefined,
    isbn: merged.isbn ?? '',
    publisher: merged.publisher ?? '',
    edition: merged.edition ?? '',
    totalCopies: merged.totalCopies ?? 1,
    shelfLocation: merged.shelfLocation ?? '',
    libraryUseOnly: merged.libraryUseOnly ?? false,
  };
}

export function BookForm({ initialValues, existingBook, onSubmit, onCancel }: BookFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<BookFormValues>({
    resolver: zodResolver(bookSchema),
    defaultValues: buildDefaultValues(existingBook, initialValues),
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageList, setImageList] = useState<ImageItem[]>([]);
  const [deletedImageIds, setDeletedImageIds] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  // Initialize existing images from existingBook
  useEffect(() => {
    reset(buildDefaultValues(existingBook, initialValues));
    setDeletedImageIds([]);

    const items: ImageItem[] = [];
    if (existingBook?.coverImage) {
      items.push({
        id: 'front-cover',
        name: 'Front Page (Cover)',
        previewUrl: existingBook.coverImage,
        isExisting: true,
      });
    }
    if (existingBook?.backCoverImage) {
      items.push({
        id: 'back-cover',
        name: 'Back Page',
        previewUrl: existingBook.backCoverImage,
        isExisting: true,
      });
    }
    if (existingBook?.images && existingBook.images.length > 0) {
      existingBook.images.forEach((img, idx) => {
        if (img.imageType === 'other') {
          items.push({
            id: img.id,
            name: img.caption || `Page ${idx + 1}`,
            previewUrl: img.imageUrl,
            isExisting: true,
          });
        }
      });
    }
    setImageList(items);
  }, [existingBook, initialValues, reset]);

  // Sync imageList into react-hook-form fields
  const syncFormImages = useCallback(
    (currentList: ImageItem[], currentDeletedIds: string[]) => {
      // 1st item -> coverImage
      const first = currentList[0];
      if (first) {
        setValue('coverImage', first.file ? first.file : first.previewUrl, {
          shouldValidate: true,
          shouldDirty: true,
        });
      } else {
        setValue('coverImage', undefined, { shouldValidate: true, shouldDirty: true });
      }

      // 2nd item -> backCoverImage
      const second = currentList[1];
      if (second) {
        setValue('backCoverImage', second.file ? second.file : second.previewUrl, {
          shouldValidate: true,
          shouldDirty: true,
        });
      } else {
        setValue('backCoverImage', undefined, { shouldValidate: true, shouldDirty: true });
      }

      // 3rd+ items -> otherImages (new Files)
      const otherFiles = currentList
        .slice(2)
        .map((item) => item.file)
        .filter((f): f is File => f instanceof File);
      setValue('otherImages', otherFiles, { shouldValidate: true, shouldDirty: true });

      // deleted ids
      setValue('deletedImageIds', currentDeletedIds, { shouldDirty: true });
    },
    [setValue],
  );

  const processFiles = useCallback(
    (incomingFiles: File[]) => {
      setImageError(null);
      if (!incomingFiles || incomingFiles.length === 0) return;

      const newItems: ImageItem[] = [];
      for (const file of incomingFiles) {
        if (!file.type.startsWith('image/')) {
          setImageError(`File "${file.name}" is not an image. Only image files (PNG, JPG, WEBP) are allowed.`);
          return;
        }
        if (file.size > MAX_COVER_IMAGE_SIZE) {
          setImageError(`File "${file.name}" exceeds the 2 MB limit.`);
          return;
        }
        const previewUrl = URL.createObjectURL(file);
        newItems.push({
          id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${file.name}`,
          name: file.name,
          previewUrl,
          file,
          size: file.size,
          isExisting: false,
        });
      }

      const updated = [...imageList, ...newItems];
      setImageList(updated);
      syncFormImages(updated, deletedImageIds);
    },
    [imageList, deletedImageIds, syncFormImages],
  );

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    processFiles(files);
    e.target.value = '';
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    processFiles(files);
  }

  function handleRemoveImage(index: number) {
    const item = imageList[index];
    if (!item) return;

    let updatedDeleted = deletedImageIds;
    if (item.isExisting) {
      updatedDeleted = Array.from(new Set([...deletedImageIds, item.id]));
      setDeletedImageIds(updatedDeleted);
    }
    if (item.file && item.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(item.previewUrl);
    }

    const updated = imageList.filter((_, i) => i !== index);
    setImageList(updated);
    syncFormImages(updated, updatedDeleted);
  }

  function handleSetAsCover(index: number) {
    if (index === 0) return;
    const item = imageList[index];
    const rest = imageList.filter((_, i) => i !== index);
    const updated = [item, ...rest];
    setImageList(updated);
    syncFormImages(updated, deletedImageIds);
  }

  const isbnValue = watch('isbn') ?? '';
  const isbnCheck = validateIsbn(isbnValue);

  return (
    <form id="book-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="book-accession" className="mb-1 block text-sm font-medium text-secondary-700">
            Accession Number
          </label>
          <input
            id="book-accession"
            {...register('accessionNumber')}
            disabled={!!existingBook}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm disabled:bg-secondary-50 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.accessionNumber && <p className="mt-1 text-xs text-danger-600">{errors.accessionNumber.message}</p>}
        </div>
        <div>
          <label htmlFor="book-category" className="mb-1 block text-sm font-medium text-secondary-700">
            Category
          </label>
          <select
            id="book-category"
            {...register('category')}
            className="w-full rounded-lg border border-secondary-200 bg-white px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          >
            {BOOK_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          {errors.category && <p className="mt-1 text-xs text-danger-600">{errors.category.message}</p>}
        </div>
      </div>

      <div>
        <label htmlFor="book-title" className="mb-1 block text-sm font-medium text-secondary-700">
          Title
        </label>
        <input
          id="book-title"
          {...register('title')}
          className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
        {errors.title && <p className="mt-1 text-xs text-danger-600">{errors.title.message}</p>}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="book-author" className="mb-1 block text-sm font-medium text-secondary-700">
            Author
          </label>
          <input
            id="book-author"
            {...register('author')}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.author && <p className="mt-1 text-xs text-danger-600">{errors.author.message}</p>}
        </div>
        <div>
          <label htmlFor="book-department" className="mb-1 block text-sm font-medium text-secondary-700">
            Department
          </label>
          <select
            id="book-department"
            {...register('department')}
            className="w-full rounded-lg border border-secondary-200 bg-white px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          >
            <option value="">Select Department (optional)</option>
            {BOOK_DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
          {errors.department && <p className="mt-1 text-xs text-danger-600">{errors.department.message}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="book-purchase-date" className="mb-1 block text-sm font-medium text-secondary-700">
            Date of Purchase
          </label>
          <input
            id="book-purchase-date"
            type="date"
            {...register('dateOfPurchase')}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.dateOfPurchase && <p className="mt-1 text-xs text-danger-600">{errors.dateOfPurchase.message}</p>}
        </div>

        <div>
          <label htmlFor="book-price" className="mb-1 block text-sm font-medium text-secondary-700">
            Price (₹)
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary-500 font-semibold text-sm">
              ₹
            </span>
            <input
              id="book-price"
              type="number"
              step="any"
              min="0"
              {...register('price', {
                setValueAs: (v) => (v === '' || v === null || Number.isNaN(Number(v)) ? undefined : Number(v)),
              })}
              className="w-full rounded-lg border border-secondary-200 py-2 pl-7 pr-3 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>
          {errors.price && <p className="mt-1 text-xs text-danger-600">{errors.price.message}</p>}
        </div>

        <div>
          <label htmlFor="book-isbn" className="mb-1 block text-sm font-medium text-secondary-700">
            ISBN (optional)
          </label>
          <div className="relative">
            <ScanLine className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-400" />
            <input
              id="book-isbn"
              {...register('isbn')}
              placeholder="Scan or type ISBN"
              className="w-full rounded-lg border border-secondary-200 py-2 pl-9 pr-9 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
            {isbnValue.trim() && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2">
                {isbnCheck ? (
                  <Check className="size-4 text-success-600" aria-label="Valid ISBN" />
                ) : (
                  <X className="size-4 text-danger-500" aria-label="Invalid ISBN checksum" />
                )}
              </span>
            )}
          </div>
          {isbnValue.trim() && !isbnCheck && (
            <p className="mt-1 text-xs text-danger-600">
              Invalid ISBN-10/13 checksum.
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="book-copies" className="mb-1 block text-sm font-medium text-secondary-700">
            Total Copies
          </label>
          <input
            id="book-copies"
            type="number"
            min={1}
            {...register('totalCopies', { valueAsNumber: true })}
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.totalCopies && <p className="mt-1 text-xs text-danger-600">{errors.totalCopies.message}</p>}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="book-shelf" className="mb-1 block text-sm font-medium text-secondary-700">
            Shelf Location
          </label>
          <input
            id="book-shelf"
            {...register('shelfLocation')}
            placeholder="e.g. A-101"
            className="w-full rounded-lg border border-secondary-200 px-3 py-2 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
          {errors.shelfLocation && <p className="mt-1 text-xs text-danger-600">{errors.shelfLocation.message}</p>}
        </div>
      </div>

      {/* Single Drag & Drop Multi-Image Upload Field */}
      <div className="rounded-xl border border-secondary-200 bg-secondary-50/50 p-4 space-y-3">
        <div>
          <label className="text-sm font-semibold text-secondary-900 flex items-center gap-2">
            <Images className="size-4 text-primary-600" />
            Book Images (Front Cover, Back Cover & Other Pages)
          </label>
          <p className="text-xs text-secondary-500 mt-0.5">
            Click the box to browse or drag and drop multiple images at once. The first image will be the Front Cover.
          </p>
        </div>

        {/* Drag and Drop Zone */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            'flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-all cursor-pointer select-none',
            isDragging
              ? 'border-primary-500 bg-primary-50/80 ring-2 ring-primary-300'
              : 'border-secondary-300 bg-white hover:border-primary-400 hover:bg-primary-50/20',
          )}
        >
          <UploadCloud className={cn('size-10 mb-2 transition-colors', isDragging ? 'text-primary-600' : 'text-secondary-400')} />
          <p className="text-sm font-medium text-secondary-800">
            {isDragging ? 'Drop your images here' : 'Click to select multiple images or drag & drop here'}
          </p>
          <p className="text-xs text-secondary-500 mt-1">
            Upload Front Cover, Back Cover, and additional pages (PNG, JPG, WEBP up to 2 MB each)
          </p>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={handleFileInputChange}
            className="sr-only"
          />
        </div>

        {imageError && (
          <p className="text-xs font-medium text-danger-600">{imageError}</p>
        )}
        {errors.coverImage && (
          <p className="text-xs font-medium text-danger-600">{String(errors.coverImage.message)}</p>
        )}

        {/* Selected Images Grid */}
        {imageList.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs text-secondary-600">
              <span className="font-medium">
                {imageList.length} {imageList.length === 1 ? 'image' : 'images'} selected:
              </span>
              <span className="text-[11px] text-secondary-500">
                Tip: Click &quot;Make Cover&quot; to set any image as the Front Cover
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {imageList.map((item, idx) => {
                const isCover = idx === 0;
                const isBack = idx === 1;
                const roleLabel = isCover ? 'Front Cover' : isBack ? 'Back Cover' : `Page ${idx + 1}`;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'group relative flex flex-col items-center rounded-lg border p-2 text-center transition-all',
                      isCover
                        ? 'border-primary-500 bg-primary-50/40 ring-2 ring-primary-300'
                        : isBack
                          ? 'border-secondary-300 bg-white'
                          : 'border-secondary-200 bg-white',
                    )}
                  >
                    {/* Role badge */}
                    <div className="mb-1 flex w-full justify-between items-center px-0.5">
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none',
                          isCover
                            ? 'bg-primary-600 text-white'
                            : isBack
                              ? 'bg-secondary-200 text-secondary-800'
                              : 'bg-secondary-100 text-secondary-600',
                        )}
                      >
                        {roleLabel}
                      </span>
                    </div>

                    {/* Thumbnail */}
                    <img
                      src={resolveCoverUrl(item.previewUrl)}
                      alt={item.name}
                      className="h-24 w-full rounded object-cover border border-secondary-200"
                    />

                    {/* File name & size */}
                    <p className="mt-1 w-full truncate text-[11px] font-medium text-secondary-800" title={item.name}>
                      {item.name}
                    </p>
                    {item.size ? (
                      <span className="text-[10px] text-secondary-500">
                        {(item.size / 1024).toFixed(0)} KB
                      </span>
                    ) : null}

                    {/* Make Cover Button */}
                    {!isCover && (
                      <button
                        type="button"
                        onClick={() => handleSetAsCover(idx)}
                        className="mt-1 inline-flex items-center gap-1 rounded border border-secondary-300 bg-white px-1.5 py-0.5 text-[10px] font-medium text-secondary-700 shadow-2xs hover:border-primary-400 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                        title="Set this image as the Front Cover"
                      >
                        <Star className="size-2.5 text-amber-500 fill-amber-500" />
                        <span>Make Cover</span>
                      </button>
                    )}

                    {/* Remove button */}
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-danger-600 text-white shadow-xs hover:bg-danger-700 transition"
                      title="Remove image"
                      aria-label="Remove image"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <label className="flex items-center gap-2 text-sm text-secondary-600">
        <input
          type="checkbox"
          {...register('libraryUseOnly')}
          className="size-4 rounded border-secondary-300 text-primary-500 focus:ring-primary-400"
        />
        Library use only (reference/rare — not issued out)
      </label>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {existingBook ? 'Save Changes' : 'Add Book'}
        </Button>
      </div>
    </form>
  );
}
