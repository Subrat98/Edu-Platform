import { create } from 'zustand';
import * as settingsApi from '@/api/endpoints/librarySettings';
import { DEFAULT_SETTINGS, type LibrarySettings } from '@/types';

interface SettingsState {
  settings: LibrarySettings;
  fetchSettings: () => Promise<void>;
  updateSettings: (partial: Partial<LibrarySettings>) => Promise<{ ok: true } | { ok: false; error: string }>;
}

export const useSettingsStore = create<SettingsState>()((set) => ({
  settings: DEFAULT_SETTINGS,

  fetchSettings: async () => {
    try {
      const settings = await settingsApi.getSettings();
      set({ settings });
    } catch {
      // Keep whatever is already in state (the client-side defaults on
      // first load) rather than breaking every page that reads settings.
    }
  },

  updateSettings: async (partial) => {
    try {
      const settings = await settingsApi.updateSettings(partial);
      set({ settings });
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save settings.';
      return { ok: false, error: message };
    }
  },
}));
