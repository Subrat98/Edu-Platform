import { create } from 'zustand';
import * as booksApi from '@/api/endpoints/books';
import { ApiError } from '@/api/client';
import type { Book } from '@/types';

type Result = { ok: true; book: Book } | { ok: false; error: string };

interface BooksState {
  books: Book[];
  catalogBooks: Book[];
  catalogLoaded: boolean;
  totalCount: number;
  isLoading: boolean;
  fetchBooksPage: (params: booksApi.ListBooksPageParams) => Promise<void>;
  fetchBooks: () => Promise<void>;
  createBook: (input: booksApi.CreateBookInput) => Promise<Result>;
  updateBook: (id: string, updates: Partial<booksApi.CreateBookInput>) => Promise<Result>;
  retireBook: (id: string) => Promise<Result>;
  getByAccession: (accessionNumber: string) => Book | undefined;
  getById: (id: string) => Book | undefined;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

let latestRequest = 0; // ignores out-of-order responses when typing/paging fast
let isFetchingAll = false;

export const useBooksStore = create<BooksState>()((set, get) => ({
  books: [],
  catalogBooks: [],
  catalogLoaded: false,
  totalCount: 0,
  isLoading: false,

  fetchBooksPage: async (params) => {
    const requestId = ++latestRequest;
    set({ isLoading: true });
    try {
      const { results, count } = await booksApi.listBooksPage(params);
      if (requestId !== latestRequest) return;
      set({ catalogBooks: results, totalCount: count, catalogLoaded: true, isLoading: false });
    } catch (err) {
      console.error('Failed to fetch books page:', err);
      if (requestId === latestRequest) set({ isLoading: false });
    }
  },

  fetchBooks: async () => {
    if (isFetchingAll) return;
    isFetchingAll = true;
    if (get().books.length === 0) {
      set({ isLoading: true });
    }
    try {
      const books = await booksApi.listBooks((accumulated, _page, total) => {
        set((s) => ({
          books: accumulated,
          totalCount: Math.max(s.totalCount, total),
          catalogBooks: s.catalogLoaded ? s.catalogBooks : accumulated.slice(0, 10),
          isLoading: false,
        }));
      });
      set((s) => ({
        books,
        totalCount: s.totalCount || books.length,
        catalogBooks: s.catalogLoaded ? s.catalogBooks : books.slice(0, 10),
        isLoading: false,
      }));
    } catch (err) {
      console.error('Failed to fetch books:', err);
      set({ isLoading: false });
    } finally {
      isFetchingAll = false;
    }
  },

  createBook: async (input) => {
    try {
      const book = await booksApi.createBook(input);
      set((s) => ({
        books: [book, ...s.books],
        catalogBooks: [book, ...s.catalogBooks],
        totalCount: s.totalCount + 1,
      }));
      return { ok: true, book };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to add book.') };
    }
  },

  updateBook: async (id, updates) => {
    try {
      const book = await booksApi.updateBook(id, updates);
      set((s) => ({
        books: s.books.map((b) => (b.id === id ? book : b)),
        catalogBooks: s.catalogBooks.map((b) => (b.id === id ? book : b)),
      }));
      return { ok: true, book };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to update book.') };
    }
  },

  retireBook: async (id) => {
    try {
      const book = await booksApi.retireBook(id);
      set((s) => ({
        books: s.books.map((b) => (b.id === id ? book : b)),
        catalogBooks: s.catalogBooks.map((b) => (b.id === id ? book : b)),
      }));
      return { ok: true, book };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to retire book.') };
    }
  },

  getByAccession: (accessionNumber) =>
    get().books.find((b) => b.accessionNumber === accessionNumber) ??
    get().catalogBooks.find((b) => b.accessionNumber === accessionNumber),

  getById: (id) =>
    get().books.find((b) => b.id === id) ??
    get().catalogBooks.find((b) => b.id === id),
}));
