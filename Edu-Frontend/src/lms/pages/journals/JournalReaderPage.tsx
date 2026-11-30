import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Download, Eye, AlertCircle, Loader2, ExternalLink, FileText } from 'lucide-react';
import { renderAsync } from 'docx-preview';
import { fetchJournalReadBlob } from '@/api/endpoints/journals';
import { useJournalsStore } from '@/store/journalsStore';
import { useAuthStore } from '@/store/authStore';
import { ROUTES } from '@/routes/routePaths';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import type { Journal } from '@/types';

type DocType = 'pdf' | 'docx' | 'text' | 'image' | 'unsupported';

function detectDocType(filename: string, contentType: string): DocType {
  const lowerName = filename.toLowerCase();
  const lowerType = contentType.toLowerCase();

  if (lowerName.endsWith('.docx') || lowerType.includes('wordprocessingml')) {
    return 'docx';
  }
  if (lowerName.endsWith('.pdf') || lowerType.includes('pdf')) {
    return 'pdf';
  }
  if (
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.md') ||
    lowerName.endsWith('.json') ||
    lowerName.endsWith('.csv') ||
    lowerType.startsWith('text/')
  ) {
    return 'text';
  }
  if (
    lowerName.endsWith('.png') ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg') ||
    lowerName.endsWith('.webp') ||
    lowerName.endsWith('.svg') ||
    lowerType.startsWith('image/')
  ) {
    return 'image';
  }
  return 'unsupported';
}

export function JournalReaderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.currentUser);
  const isStudent = currentUser?.role === 'student';

  const storeJournal = useJournalsStore((s) => s.journals.find((j) => j.id === id));
  const fetchJournalById = useJournalsStore((s) => s.fetchJournalById);
  const setViewAndDownloadCounts = useJournalsStore((s) => s.setViewAndDownloadCounts);
  const downloadJournal = useJournalsStore((s) => s.downloadJournal);

  const [journal, setJournal] = useState<Journal | null>(storeJournal ?? null);
  const [docType, setDocType] = useState<DocType>('pdf');
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [resolvedFilename, setResolvedFilename] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const docxContainerRef = useRef<HTMLDivElement | null>(null);
  const docxBlobRef = useRef<Blob | null>(null);

  useEffect(() => {
    let active = true;
    let localUrl: string | null = null;

    if (!id) {
      setError('No journal ID provided.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    // 1. Fetch metadata if not already available in store
    void fetchJournalById(id).then((j) => {
      if (active && j) {
        setJournal(j);
      }
    });

    // 2. Fetch file blob via /read/ endpoint
    fetchJournalReadBlob(id)
      .then(async (res) => {
        if (!active) return;

        const effectiveFilename = res.filename || journal?.title || 'document';
        setResolvedFilename(effectiveFilename);

        const type = detectDocType(effectiveFilename, res.contentType);
        setDocType(type);

        // Update view & download counts accurately based on backend response
        if (res.viewCount !== null || res.downloadCount !== null) {
          setViewAndDownloadCounts(id, res.viewCount, res.downloadCount);
          setJournal((prev) =>
            prev
              ? {
                  ...prev,
                  viewCount: res.viewCount !== null ? res.viewCount : prev.viewCount,
                  downloadCount: res.downloadCount !== null ? res.downloadCount : prev.downloadCount,
                }
              : prev
          );
        }

        if (type === 'docx') {
          docxBlobRef.current = res.blob;
          // Render DOCX once container is ready
          if (docxContainerRef.current) {
            docxContainerRef.current.innerHTML = '';
            await renderAsync(res.blob, docxContainerRef.current, undefined, {
              inWrapper: true,
              breakPages: true,
              ignoreWidth: false,
              ignoreHeight: false,
            });
          }
        } else if (type === 'text') {
          const text = await res.blob.text();
          if (active) setTextContent(text);
        } else if (type === 'pdf') {
          // Wrap with explicit application/pdf so browser PDF viewers recognize it
          const pdfBlob = new Blob([res.blob], { type: 'application/pdf' });
          localUrl = URL.createObjectURL(pdfBlob);
          setObjectUrl(localUrl);
        } else if (type === 'image') {
          localUrl = URL.createObjectURL(res.blob);
          setObjectUrl(localUrl);
        }

        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Failed to load journal document.';
        setError(msg);
        setLoading(false);
      });

    return () => {
      active = false;
      if (localUrl) {
        URL.revokeObjectURL(localUrl);
      }
    };
  }, [id, fetchJournalById, setViewAndDownloadCounts]);

  // When docxContainerRef becomes available after loading finishes, render if pending
  useEffect(() => {
    if (!loading && docType === 'docx' && docxContainerRef.current && docxBlobRef.current) {
      docxContainerRef.current.innerHTML = '';
      void renderAsync(docxBlobRef.current, docxContainerRef.current, undefined, {
        inWrapper: true,
        breakPages: true,
        ignoreWidth: false,
        ignoreHeight: false,
      });
    }
  }, [loading, docType]);

  function handleBack() {
    if (isStudent) {
      navigate(ROUTES.studentJournals);
    } else {
      navigate(ROUTES.journals);
    }
  }

  async function handleDownload() {
    if (!journal) return;
    setDownloading(true);
    toast.success(`Downloading "${journal.title}"...`);
    const result = await downloadJournal(journal);
    setDownloading(false);
    if (result.ok) {
      if (result.downloadCount !== undefined && result.downloadCount !== null) {
        setJournal((prev) => (prev ? { ...prev, downloadCount: result.downloadCount! } : prev));
      }
    } else {
      toast.error(result.error);
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-100px)] space-y-3">
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-secondary-200 bg-white px-4 py-3 shadow-sm shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleBack}
            className="flex items-center gap-1.5 text-secondary-600 hover:text-ink shrink-0"
          >
            <ArrowLeft className="size-4" />
            <span className="hidden sm:inline">Back</span>
          </Button>

          <div className="h-5 w-px bg-secondary-200 shrink-0" />

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-semibold text-ink truncate max-w-md sm:max-w-xl">
                {journal?.title || 'Journal Document'}
              </h1>
              {journal?.classification && (
                <span className="inline-flex rounded-md bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-700 shrink-0">
                  {journal.classification}
                </span>
              )}
              {journal?.publishStatus && !isStudent && (
                <Badge tone={journal.publishStatus === 'Published' ? 'success' : 'warning'}>
                  {journal.publishStatus}
                </Badge>
              )}
            </div>
            <p className="text-xs text-secondary-500 truncate">
              {journal?.author ? `By ${journal.author}` : ''}
              {resolvedFilename ? ` · ${resolvedFilename}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 ml-auto sm:ml-0">
          {journal && (
            <div className="hidden md:flex items-center gap-3 text-xs text-secondary-500">
              <span className="flex items-center gap-1 font-medium text-secondary-700">
                <Eye className="size-3.5 text-primary-600" />
                {journal.viewCount ?? 0} {journal.viewCount === 1 ? 'view' : 'views'}
              </span>
              <span>·</span>
              <span className="flex items-center gap-1 text-secondary-500">
                <Download className="size-3.5 text-secondary-400" />
                {journal.downloadCount ?? 0} {journal.downloadCount === 1 ? 'download' : 'downloads'}
              </span>
            </div>
          )}

          {journal && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownload}
              disabled={downloading}
              className="flex items-center gap-1.5"
            >
              <Download className="size-3.5" />
              <span>{downloading ? 'Downloading...' : 'Download'}</span>
            </Button>
          )}

          {objectUrl && docType === 'pdf' && (
            <a
              href={objectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-secondary-200 px-2.5 py-1.5 text-xs font-medium text-secondary-700 hover:bg-secondary-50 transition-colors"
              title="Open in new window"
            >
              <ExternalLink className="size-3.5" />
              <span className="hidden sm:inline">New Tab</span>
            </a>
          )}
        </div>
      </div>

      {/* Main Document Viewer Card */}
      <div className="relative flex-1 rounded-xl border border-secondary-200 bg-white shadow-sm overflow-hidden flex flex-col min-h-0">
        {loading && (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <Loader2 className="size-10 text-primary-600 animate-spin mb-3" />
            <h3 className="text-base font-semibold text-ink">Loading Journal Document...</h3>
            <p className="mt-1 text-xs text-secondary-500">Please wait while the document is prepared for reading.</p>
          </div>
        )}

        {!loading && error && (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center max-w-md mx-auto">
            <div className="rounded-full bg-danger-50 p-3 mb-3 text-danger-600">
              <AlertCircle className="size-8" />
            </div>
            <h3 className="text-base font-semibold text-ink">Unable to Load Journal</h3>
            <p className="mt-1 text-sm text-secondary-500">{error}</p>
            <div className="mt-5 flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleBack}>
                Back to Journals
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  window.location.reload();
                }}
              >
                Retry
              </Button>
            </div>
          </div>
        )}

        {!loading && !error && docType === 'docx' && (
          <div className="relative flex-1 w-full h-full bg-secondary-100 flex flex-col min-h-0">
            <div
              ref={docxContainerRef}
              className="flex-1 w-full h-full overflow-y-auto p-4 sm:p-8 flex flex-col items-center"
            />
            <div className="border-t border-secondary-200 bg-secondary-50 px-4 py-1.5 text-center text-[11px] text-secondary-500 shrink-0">
              Reading Word Document · {journal?.title}
            </div>
          </div>
        )}

        {!loading && !error && docType === 'pdf' && objectUrl && (
          <div className="relative flex-1 w-full h-full bg-secondary-100 flex flex-col min-h-0">
            <iframe
              src={`${objectUrl}#toolbar=1&navpanes=0`}
              title={journal?.title || 'Journal Document'}
              className="w-full flex-1 border-0"
            />
            <div className="border-t border-secondary-200 bg-secondary-50 px-4 py-1.5 text-center text-[11px] text-secondary-500 shrink-0">
              Reading PDF · Having trouble viewing? Use the <strong>Download</strong> button above to open with your device's PDF reader.
            </div>
          </div>
        )}

        {!loading && !error && docType === 'text' && textContent !== null && (
          <div className="relative flex-1 w-full h-full bg-white flex flex-col min-h-0">
            <pre className="flex-1 w-full h-full overflow-auto p-6 text-sm text-ink font-mono whitespace-pre-wrap leading-relaxed select-text">
              {textContent}
            </pre>
            <div className="border-t border-secondary-200 bg-secondary-50 px-4 py-1.5 text-center text-[11px] text-secondary-500 shrink-0">
              Reading Text Document · {journal?.title}
            </div>
          </div>
        )}

        {!loading && !error && docType === 'image' && objectUrl && (
          <div className="relative flex-1 w-full h-full bg-secondary-100 flex items-center justify-center p-6 overflow-auto min-h-0">
            <img
              src={objectUrl}
              alt={journal?.title || 'Document Image'}
              className="max-w-full max-h-full object-contain rounded-lg shadow-md bg-white"
            />
          </div>
        )}

        {!loading && !error && docType === 'unsupported' && (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center max-w-md mx-auto">
            <div className="rounded-full bg-primary-50 p-3 mb-3 text-primary-600">
              <FileText className="size-8" />
            </div>
            <h3 className="text-base font-semibold text-ink">External Document Format</h3>
            <p className="mt-1 text-sm text-secondary-500">
              This document ({resolvedFilename || 'attached file'}) cannot be rendered directly in the web browser.
              Download the file below to view it using the appropriate application on your device.
            </p>
            <div className="mt-5 flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleBack}>
                Back to Journals
              </Button>
              <Button variant="primary" size="sm" onClick={handleDownload} disabled={downloading}>
                <Download className="mr-1.5 size-4" />
                {downloading ? 'Downloading...' : 'Download Document'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
