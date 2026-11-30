import { create } from 'zustand';
import { ApiError } from '@/api/client';
import * as journalsApi from '@/api/endpoints/journals';
import type { Journal } from '@/types';

type Result = { ok: true; journal: Journal } | { ok: false; error: string };

export interface JournalsState {
  journals: Journal[];
  fetchJournals: () => Promise<void>;
  fetchPublishedJournals: () => Promise<void>;
  fetchJournalById: (id: string) => Promise<Journal | null>;
  incrementViewCount: (id: string) => void;
  setViewAndDownloadCounts: (id: string, viewCount?: number | null, downloadCount?: number | null) => void;
  addJournal: (input: journalsApi.CreateJournalInput) => Promise<Result>;
  updateJournal: (id: string, input: journalsApi.UpdateJournalInput) => Promise<Result>;
  deleteJournal: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  togglePublishStatus: (journal: Journal) => Promise<Result>;
  readJournal: (journal: Journal) => Promise<{ ok: true } | { ok: false; error: string }>;
  downloadJournal: (journal: Journal) => Promise<{ ok: true; downloadIncremented?: boolean; downloadCount?: number | null } | { ok: false; error: string }>;
  openJournal: (journal: Journal) => Promise<{ ok: true } | { ok: false; error: string }>;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export const useJournalsStore = create<JournalsState>()((set, get) => ({
  journals: [],

  fetchJournals: async () => {
    try {
      const journals = await journalsApi.listJournals();
      set({ journals });
    } catch {
      // Keep whatever is already in state on a transient failure.
    }
  },

  fetchPublishedJournals: async () => {
    try {
      const journals = await journalsApi.listPublishedJournals();
      set({ journals });
    } catch {
      // ignore
    }
  },

  fetchJournalById: async (id: string) => {
    const existing = get().journals.find((j) => j.id === id);
    try {
      const journal = await journalsApi.getJournal(id);
      set((s) => ({
        journals: s.journals.some((j) => j.id === id)
          ? s.journals.map((j) => (j.id === id ? journal : j))
          : [journal, ...s.journals],
      }));
      return journal;
    } catch {
      return existing ?? null;
    }
  },

  incrementViewCount: (id: string) => {
    set((s) => ({
      journals: s.journals.map((j) =>
        j.id === id ? { ...j, viewCount: (j.viewCount ?? 0) + 1 } : j
      ),
    }));
  },

  setViewAndDownloadCounts: (id: string, viewCount?: number | null, downloadCount?: number | null) => {
    set((s) => ({
      journals: s.journals.map((j) => {
        if (j.id !== id) return j;
        return {
          ...j,
          viewCount: viewCount !== undefined && viewCount !== null ? viewCount : j.viewCount,
          downloadCount: downloadCount !== undefined && downloadCount !== null ? downloadCount : j.downloadCount,
        };
      }),
    }));
  },

  addJournal: async (input) => {
    try {
      const journal = await journalsApi.createJournal(input);
      set((s) => ({ journals: [journal, ...s.journals] }));
      return { ok: true, journal };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to upload journal.') };
    }
  },

  updateJournal: async (id, input) => {
    try {
      const journal = await journalsApi.updateJournal(id, input);
      set((s) => ({
        journals: s.journals.map((j) => (j.id === id ? journal : j)),
      }));
      return { ok: true, journal };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to update journal.') };
    }
  },

  deleteJournal: async (id) => {
    try {
      await journalsApi.deleteJournal(id);
      set((s) => ({ journals: s.journals.filter((j) => j.id !== id) }));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to delete journal.') };
    }
  },

  togglePublishStatus: async (journal) => {
    try {
      const updated =
        journal.publishStatus === 'Published'
          ? await journalsApi.unpublishJournal(journal.id)
          : await journalsApi.publishJournal(journal.id);
      set((s) => ({ journals: s.journals.map((j) => (j.id === journal.id ? updated : j)) }));
      return { ok: true, journal: updated };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to update publish status.') };
    }
  },

  readJournal: async (journal) => {
    try {
      await journalsApi.readJournal(journal.id);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to open journal for reading.') };
    }
  },

  downloadJournal: async (journal) => {
    try {
      const res = await journalsApi.downloadJournal(journal.id, journal.title);
      if (res.downloadCount !== null) {
        set((s) => ({
          journals: s.journals.map((j) => (j.id === journal.id ? { ...j, downloadCount: res.downloadCount! } : j)),
        }));
      }
      return { ok: true, downloadIncremented: res.downloadIncremented, downloadCount: res.downloadCount };
    } catch (error) {
      return { ok: false, error: errorMessage(error, 'Failed to download journal.') };
    }
  },

  openJournal: async (journal) => {
    return get().readJournal(journal);
  },
}));
