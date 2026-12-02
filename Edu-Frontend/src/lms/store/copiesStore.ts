import { create } from 'zustand';
import * as booksApi from '@/api/endpoints/books';
import type { BookCopy, CopyStatus } from '@/types';

interface CopiesState {
  copies: BookCopy[];
  /** Fetches (and replaces any already-cached entries for) one book's copies. */
  fetchByBook: (bookId: string) => Promise<void>;
  /** Fetches every copy across all books — for reports/exports only. */
  fetchAllCopies: (options?: { all?: boolean }) => Promise<void>;
  addCopy: (bookId: string) => Promise<BookCopy | undefined>;
  updateCopyStatus: (copyId: string, status: CopyStatus, reason?: string) => Promise<BookCopy | undefined>;
  getByAccession: (accessionNumber: string) => BookCopy[];
  getByBarcode: (barcode: string) => BookCopy | undefined;
}

export const useCopiesStore = create<CopiesState>()((set, get) => ({
  copies: [],

  fetchByBook: async (bookId) => {
    try {
      const fresh = await booksApi.listCopies(bookId);
      set((s) => ({ copies: [...s.copies.filter((c) => c.bookId !== bookId), ...fresh] }));
    } catch {
      // Keep whatever is already cached on a transient failure.
    }
  },

  fetchAllCopies: async (options?: { all?: boolean }) => {
    try {
      const copies = options?.all
        ? await booksApi.listAllCopies()
        : await booksApi.listSpecialCopies();
      set({ copies });
    } catch {
      // Keep whatever is already cached on a transient failure.
    }
  },

  addCopy: async (bookId) => {
    try {
      const copy = await booksApi.addCopy(bookId);
      set((s) => ({ copies: [...s.copies, copy] }));
      return copy;
    } catch {
      return undefined;
    }
  },

  updateCopyStatus: async (copyId, status, reason) => {
    try {
      const updated = await booksApi.updateCopyStatus(copyId, status, reason);
      set((s) => ({ copies: s.copies.map((c) => (c.id === copyId ? updated : c)) }));
      return updated;
    } catch {
      return undefined;
    }
  },

  getByAccession: (accessionNumber) => get().copies.filter((c) => c.accessionNumber === accessionNumber),
  getByBarcode: (barcode) => get().copies.find((c) => c.barcode === barcode.trim().toUpperCase()),
}));
