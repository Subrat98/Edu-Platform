import { listAll, request, requestUpload, type Paginated } from '@/api/client';
import type { Book, BookCopy, CopyStatus } from '@/types';

export function listBooks(onPage?: (accumulated: Book[], pageResults: Book[], total: number) => void): Promise<Book[]> {
  return listAll<Book>('books/', undefined, onPage);
}

export interface ListBooksPageParams {
  page: number;
  pageSize?: number;
  search?: string;
  department?: string;
  category?: string;
  classification?: string;
  is_retired?: boolean;
}

export function listBooksPage(params: ListBooksPageParams): Promise<Paginated<Book>> {
  return request<Paginated<Book>>('books/', {
    query: {
      page: params.page,
      pageSize: params.pageSize ?? 10,
      search: params.search || undefined,
      department: params.department || undefined,
      category: params.category || undefined,
      classification: params.classification || undefined,
      is_retired: params.is_retired !== undefined ? String(params.is_retired) : undefined,
    },
  });
}

export function getBook(id: string): Promise<Book> {
  return request<Book>(`books/${id}/`);
}

export type CreateBookInput = Omit<
  Book,
  'id' | 'availableCopies' | 'status' | 'addedDate' | 'coverImage' | 'backCoverImage' | 'images'
> & {
  coverImage?: File | string | null;
  backCoverImage?: File | string | null;
  otherImages?: File[];
  deletedImageIds?: string[];
};

function toBookFormData(input: Partial<CreateBookInput>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null || value === '') continue;
    if (key === 'otherImages' && Array.isArray(value)) {
      value.forEach((file) => {
        if (file instanceof File) {
          formData.append('otherImages', file);
        }
      });
    } else if (key === 'deletedImageIds' && Array.isArray(value)) {
      value.forEach((id) => {
        if (typeof id === 'string') {
          formData.append('deletedImageIds', id);
        }
      });
    } else if (value instanceof File) {
      formData.append(key, value);
    } else {
      formData.append(key, String(value));
    }
  }
  return formData;
}

function shouldUseUpload(input: Partial<CreateBookInput>): boolean {
  return Boolean(
    input.coverImage instanceof File ||
      input.backCoverImage instanceof File ||
      (Array.isArray(input.otherImages) && input.otherImages.some((f) => f instanceof File)) ||
      (Array.isArray(input.deletedImageIds) && input.deletedImageIds.length > 0)
  );
}

export function createBook(input: CreateBookInput): Promise<Book> {
  if (shouldUseUpload(input)) {
    return requestUpload<Book>('books/', toBookFormData(input), 'POST');
  }
  const { coverImage: _c, backCoverImage: _b, otherImages: _o, deletedImageIds: _d, ...jsonBody } = input;
  return request<Book>('books/', { method: 'POST', body: jsonBody });
}

export function updateBook(id: string, input: Partial<CreateBookInput>): Promise<Book> {
  if (shouldUseUpload(input)) {
    return requestUpload<Book>(`books/${id}/`, toBookFormData(input), 'PATCH');
  }
  const { coverImage: _c, backCoverImage: _b, otherImages: _o, deletedImageIds: _d, ...jsonBody } = input;
  return request<Book>(`books/${id}/`, { method: 'PATCH', body: jsonBody });
}

export function deleteBookImage(bookId: string, imageId: string): Promise<void> {
  return request<void>(`books/${bookId}/images/${imageId}/`, { method: 'DELETE' });
}

export function retireBook(id: string): Promise<Book> {
  return request<Book>(`books/${id}/`, { method: 'PATCH', body: { isRetired: true } });
}

export function listCopies(bookId: string): Promise<BookCopy[]> {
  return request<BookCopy[]>(`books/${bookId}/copies/`);
}

/** Flat, unfiltered copies list across every book — used for reports/exports
 * that need the full inventory rather than one book's copies. */
export function listAllCopies(query?: { special?: boolean; status?: string }): Promise<BookCopy[]> {
  return listAll<BookCopy>(
    'copies/',
    query ? { special: query.special ? 'true' : undefined, status: query.status } : undefined,
  );
}

export function listSpecialCopies(): Promise<BookCopy[]> {
  return listAll<BookCopy>('copies/', { special: 'true' });
}

export function addCopy(bookId: string): Promise<BookCopy> {
  return request<BookCopy>(`books/${bookId}/copies/`, { method: 'POST' });
}

export function updateCopyStatus(copyId: string, status: CopyStatus, reason?: string): Promise<BookCopy> {
  return request<BookCopy>(`copies/${copyId}/`, { method: 'PATCH', body: { status, reason } });
}

export function findCopyByBarcode(barcode: string): Promise<BookCopy | undefined> {
  return request<{ results: BookCopy[] }>('copies/', { query: { barcode } }).then((r) => r.results[0]);
}

export interface BarcodeLabel {
  barcode: string;
  accessionNumber: string;
  title: string;
  shelfLocation: string;
}

export function getBarcodeLabels(bookId: string): Promise<BarcodeLabel[]> {
  return request<BarcodeLabel[]>(`books/${bookId}/barcode-labels/`);
}

export interface BookBulkImportResult {
  created: number;
  skipped: number;
  errors: { row: number; reason: string }[];
}

export function bulkImportBooks(file: File): Promise<BookBulkImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  return requestUpload<BookBulkImportResult>('books/bulk-import/', formData);
}
