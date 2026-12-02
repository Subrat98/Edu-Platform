import { request } from '@/api/client';
import type { LibrarySettings } from '@/types';

export function getSettings(): Promise<LibrarySettings> {
  return request<LibrarySettings>('settings/');
}

export function updateSettings(partial: Partial<LibrarySettings>): Promise<LibrarySettings> {
  return request<LibrarySettings>('settings/', { method: 'PATCH', body: partial });
}
