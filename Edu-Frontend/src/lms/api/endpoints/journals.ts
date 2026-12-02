import { listAll, request, requestBlobWithHeaders, requestUpload } from '@/api/client';
import type { Journal } from '@/types';

interface ApiJournal extends Omit<Journal, 'fileReference' | 'fileSize'> {
  file: string;
  fileSize: number;
}

function toJournal(j: ApiJournal): Journal {
  return {
    ...j,
    fileReference: j.file,
    fileSize: formatFileSize(j.fileSize),
    downloadCount: j.downloadCount ?? 0,
    viewCount: j.viewCount ?? 0,
  };
}

function formatFileSize(bytes: number): string {
  if (!bytes) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function listJournals(): Promise<Journal[]> {
  const rows = await listAll<ApiJournal>('journals/');
  return rows.map(toJournal);
}

export async function listPublishedJournals(): Promise<Journal[]> {
  const rows = await request<ApiJournal[]>('journals/published/');
  return rows.map(toJournal);
}

export interface CreateJournalInput {
  title: string;
  author: string;
  classification: string;
  description?: string;
  publishStatus?: 'Draft' | 'Published';
  file: File;
}

export async function createJournal(input: CreateJournalInput): Promise<Journal> {
  const formData = new FormData();
  formData.append('title', input.title);
  formData.append('author', input.author);
  formData.append('classification', input.classification);
  if (input.description) formData.append('description', input.description);
  if (input.publishStatus) formData.append('publishStatus', input.publishStatus);
  formData.append('file', input.file);
  const journal = await requestUpload<ApiJournal>('journals/', formData);
  return toJournal(journal);
}

export async function deleteJournal(id: string): Promise<void> {
  return request<void>(`journals/${id}/`, { method: 'DELETE' });
}

export async function publishJournal(id: string): Promise<Journal> {
  const journal = await request<ApiJournal>(`journals/${id}/publish/`, { method: 'POST' });
  return toJournal(journal);
}

export async function unpublishJournal(id: string): Promise<Journal> {
  const journal = await request<ApiJournal>(`journals/${id}/`, { method: 'PATCH', body: { publishStatus: 'Draft' } });
  return toJournal(journal);
}

export interface UpdateJournalInput {
  title?: string;
  author?: string;
  classification?: string;
  description?: string;
  publishStatus?: 'Draft' | 'Published';
  file?: File;
}

export async function updateJournal(id: string, input: UpdateJournalInput): Promise<Journal> {
  if (input.file) {
    const formData = new FormData();
    if (input.title !== undefined) formData.append('title', input.title);
    if (input.author !== undefined) formData.append('author', input.author);
    if (input.classification !== undefined) formData.append('classification', input.classification);
    if (input.description !== undefined) formData.append('description', input.description);
    if (input.publishStatus !== undefined) formData.append('publishStatus', input.publishStatus);
    formData.append('file', input.file);
    const journal = await requestUpload<ApiJournal>(`journals/${id}/`, formData, 'PATCH');
    return toJournal(journal);
  }

  const journal = await request<ApiJournal>(`journals/${id}/`, {
    method: 'PATCH',
    body: {
      title: input.title,
      author: input.author,
      classification: input.classification,
      description: input.description,
      publishStatus: input.publishStatus,
    },
  });
  return toJournal(journal);
}

export async function getJournal(id: string): Promise<Journal> {
  const row = await request<ApiJournal>(`journals/${id}/`);
  return toJournal(row);
}

export interface JournalReadResult {
  blob: Blob;
  contentType: string;
  filename: string;
  viewCount: number | null;
  downloadCount: number | null;
  viewIncremented: boolean;
}

/** Fetches the journal blob for reading inline, extracting response headers for view counts and MIME types. */
export async function fetchJournalReadBlob(id: string): Promise<JournalReadResult> {
  const { blob, headers } = await requestBlobWithHeaders(`journals/${id}/read/`);
  const disposition = headers.get('content-disposition') ?? '';
  let filename = '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  if (match) {
    filename = match[1];
  }
  const contentType = headers.get('content-type') || blob.type || '';
  const viewCountHeader = headers.get('x-journal-view-count') ?? headers.get('X-Journal-View-Count');
  const downloadCountHeader = headers.get('x-journal-download-count') ?? headers.get('X-Journal-Download-Count');
  const viewIncremented =
    (headers.get('x-view-incremented') ?? headers.get('X-View-Incremented')) === 'true';

  return {
    blob,
    contentType,
    filename,
    viewCount: viewCountHeader !== null ? parseInt(viewCountHeader, 10) : null,
    downloadCount: downloadCountHeader !== null ? parseInt(downloadCountHeader, 10) : null,
    viewIncremented,
  };
}

export interface JournalDownloadResult {
  downloadCount: number | null;
  downloadIncremented: boolean;
}

/** Downloads the journal file directly via `/download/`, only incrementing count on server if not previously downloaded. */
export async function downloadJournal(id: string, fallbackName: string): Promise<JournalDownloadResult> {
  const { blob, headers } = await requestBlobWithHeaders(`journals/${id}/download/`);
  const disposition = headers.get('content-disposition') ?? '';
  let filename = fallbackName;
  const match = disposition.match(/filename="?([^";]+)"?/i);
  if (match) {
    filename = match[1];
  } else if (!filename.includes('.')) {
    filename = `${filename}.pdf`;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);

  const dlCountHeader = headers.get('x-journal-download-count') ?? headers.get('X-Journal-Download-Count');
  const dlIncremented =
    (headers.get('x-download-incremented') ?? headers.get('X-Download-Incremented')) === 'true';

  return {
    downloadCount: dlCountHeader !== null ? parseInt(dlCountHeader, 10) : null,
    downloadIncremented: dlIncremented,
  };
}

/** Opens the journal file inline in a new tab via `/read/`. */
export async function readJournal(id: string): Promise<void> {
  const { blob } = await fetchJournalReadBlob(id);
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Legacy alias */
export const openJournal = (id: string, _filename?: string) => readJournal(id);
