import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Download, Eye, BookOpen, Search } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/common/Button';
import { useJournalsStore } from '@/store/journalsStore';
import { ROUTES } from '@/routes/routePaths';
import { BOOK_CLASSIFICATIONS, type Journal } from '@/types';

export function StudentJournalsPage() {
  const navigate = useNavigate();
  const [selectedClassification, setSelectedClassification] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // The published/ endpoint already returns only published journals, scoped
  // server-side per FR-ELIB-01 & FR-ELIB-02 — no client-side status filter needed.
  const journals = useJournalsStore((s) => s.journals);
  const fetchPublishedJournals = useJournalsStore((s) => s.fetchPublishedJournals);
  const downloadJournal = useJournalsStore((s) => s.downloadJournal);

  useEffect(() => {
    void fetchPublishedJournals();
  }, [fetchPublishedJournals]);

  const publishedJournals = useMemo(() => {
    return journals
      .filter((b) => selectedClassification === 'All' || b.classification === selectedClassification)
      .filter((b) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.classification.toLowerCase().includes(q) ||
          (b.description && b.description.toLowerCase().includes(q))
        );
      });
  }, [journals, selectedClassification, searchQuery]);

  function handleRead(journal: Journal) {
    navigate(ROUTES.studentJournalReader(journal.id));
  }

  async function handleDownload(journal: Journal) {
    toast.success(`Downloading "${journal.title}"...`);
    const result = await downloadJournal(journal);
    if (!result.ok) toast.error(result.error);
  }

  return (
    <div>
      <PageHeader
        title="Journals"
        description="Browse, read, and download college journals, research publications, and study resources (FR-ELIB-02)."
      />

      {/* Filter and Search Bar */}
      <div className="mb-6 space-y-4">
        {/* Classification Filters */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-secondary-200 pb-3">
          <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-secondary-500">
            Classification:
          </span>
          {['All', ...BOOK_CLASSIFICATIONS].map((cls) => (
            <button
              key={cls}
              onClick={() => setSelectedClassification(cls)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                selectedClassification === cls
                  ? 'bg-primary-600 text-white shadow-sm'
                  : 'bg-secondary-100 text-secondary-700 hover:bg-secondary-200'
              }`}
            >
              {cls}
            </button>
          ))}
        </div>

        {/* Search input */}
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-400" />
          <input
            type="text"
            placeholder="Search journals by title, author, or keyword..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-secondary-200 py-2 pl-9 pr-3 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
        </div>
      </div>

      {/* Grid of Journals */}
      {publishedJournals.length === 0 ? (
        <div className="rounded-xl border border-secondary-200 bg-white p-12 text-center shadow-sm">
          <BookOpen className="mx-auto size-12 text-secondary-300 mb-3" />
          <h3 className="text-base font-semibold text-ink">No journals found</h3>
          <p className="mt-1 text-sm text-secondary-500">
            {searchQuery
              ? 'No publications match your search term. Try another keyword.'
              : 'There are currently no published journals in this classification.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {publishedJournals.map((journal) => (
            <div
              key={journal.id}
              className="flex flex-col justify-between rounded-xl border border-secondary-100 bg-white p-5 shadow-sm hover:shadow-md transition-shadow"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <span className="inline-flex rounded-md bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700">
                    {journal.classification}
                  </span>
                </div>

                <h3 className="font-semibold text-ink text-base line-clamp-2">{journal.title}</h3>
                <p className="mt-1 text-xs text-secondary-600 font-medium">By {journal.author}</p>

                {journal.description && (
                  <p className="mt-2.5 text-xs text-secondary-500 line-clamp-3 leading-relaxed">
                    {journal.description}
                  </p>
                )}
              </div>

              <div className="mt-5 pt-3 border-t border-secondary-100 flex items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5 text-[11px] text-secondary-500">
                  <span className="flex items-center gap-1 font-medium text-secondary-700">
                    <Eye className="size-3 text-primary-600" />
                    {journal.viewCount ?? 0} {journal.viewCount === 1 ? 'view' : 'views'}
                  </span>
                  <span className="flex items-center gap-1 text-secondary-400">
                    <Download className="size-3 text-secondary-400" />
                    {journal.downloadCount ?? 0} {journal.downloadCount === 1 ? 'download' : 'downloads'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="primary" onClick={() => handleRead(journal)} className="flex items-center gap-1">
                    <Eye className="size-3.5" /> Read
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleDownload(journal)} className="flex items-center gap-1">
                    <Download className="size-3.5" /> Download
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

