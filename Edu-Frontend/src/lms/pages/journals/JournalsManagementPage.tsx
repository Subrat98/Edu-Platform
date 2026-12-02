import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Download, Trash2, Eye, EyeOff, BookOpen, Pencil } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { JournalUploadModal } from '@/components/modals/JournalUploadModal';
import { JournalEditModal } from '@/components/modals/JournalEditModal';
import { useJournalsStore } from '@/store/journalsStore';
import { useConfirm } from '@/components/common/ConfirmDialogProvider';
import { ROUTES } from '@/routes/routePaths';
import { BOOK_CLASSIFICATIONS, type Journal } from '@/types';

export function JournalsManagementPage() {
  const navigate = useNavigate();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingJournal, setEditingJournal] = useState<Journal | null>(null);
  const [selectedClassification, setSelectedClassification] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const journals = useJournalsStore((s) => s.journals);
  const fetchJournals = useJournalsStore((s) => s.fetchJournals);
  const togglePublishStatus = useJournalsStore((s) => s.togglePublishStatus);
  const deleteJournal = useJournalsStore((s) => s.deleteJournal);
  const downloadJournal = useJournalsStore((s) => s.downloadJournal);
  const confirm = useConfirm();

  useEffect(() => {
    void fetchJournals();
  }, [fetchJournals]);

  const filteredJournals = useMemo(() => {
    return journals
      .filter((b) => selectedClassification === 'All' || b.classification === selectedClassification)
      .filter((b) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.classification.toLowerCase().includes(q)
        );
      });
  }, [journals, selectedClassification, searchQuery]);

  async function handleDelete(journal: Journal) {
    const ok = await confirm({
      title: 'Delete Journal?',
      description: `Are you sure you want to permanently delete "${journal.title}"?`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (ok) {
      const result = await deleteJournal(journal.id);
      if (result.ok) {
        toast.success('Journal deleted.');
      } else {
        toast.error(result.error);
      }
    }
  }

  async function handleTogglePublish(journal: Journal) {
    const willBePublished = journal.publishStatus !== 'Published';
    const result = await togglePublishStatus(journal);
    if (result.ok) {
      toast.success(
        willBePublished
          ? `"${journal.title}" published! Now accessible to all students.`
          : `"${journal.title}" unpublished and moved back to Draft.`
      );
    } else {
      toast.error(result.error);
    }
  }

  function handleRead(journal: Journal) {
    navigate(ROUTES.journalReader(journal.id));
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
        description="Upload and publish electronic syllabus materials, lecture notes, and journals for student access (FR-ELIB-01)."
        actions={
          <Button onClick={() => setUploadOpen(true)}>
            <Plus className="mr-1.5 size-4" /> Upload Journal
          </Button>
        }
      />

      {/* Classification Filters */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-secondary-200 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-secondary-500">Classification:</span>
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

        <input
          type="text"
          placeholder="Filter journals..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="rounded-lg border border-secondary-200 px-3 py-1.5 text-xs focus:border-primary-400 focus:outline-none"
        />
      </div>

      {/* Documents Table */}
      <div className="rounded-xl border border-[#465e85]/20 bg-white shadow-md shadow-secondary-900/5 overflow-hidden">
        <div className="relative overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#465e85] bg-[#465e85] text-xs font-semibold uppercase tracking-wide text-white">
              <tr>
                <th className="px-4 py-3">Journal Title & Details</th>
                <th className="px-4 py-3">Classification</th>
                <th className="px-4 py-3">Uploaded By</th>
                <th className="px-4 py-3">Publish Status (FR-ELIB-01)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-secondary-100">
              {filteredJournals.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-secondary-500">
                    No journals found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredJournals.map((journal, index) => (
                  <tr
                    key={journal.id}
                    className={`transition-colors hover:bg-[#465e85]/10 ${index % 2 === 1 ? 'bg-[#465e85]/5' : ''}`}
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-start gap-3">
                        <BookOpen className="size-5 text-primary-600 mt-0.5 shrink-0" />
                        <div>
                          <p className="font-semibold text-ink">{journal.title}</p>
                          <p className="text-xs text-secondary-500">{journal.author}</p>
                          {journal.description && (
                            <p className="mt-1 text-xs text-secondary-600 line-clamp-1">{journal.description}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded bg-secondary-100 px-2 py-0.5 text-xs font-medium text-secondary-800">
                        {journal.classification}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-medium text-ink">{journal.uploadedBy || 'Library Staff'}</p>
                      <p className="mt-1 flex items-center gap-2 text-[11px] text-secondary-500">
                        <span className="flex items-center gap-0.5 text-primary-700 font-medium">
                          <Eye className="size-3 text-primary-500" />
                          {journal.viewCount ?? 0} {journal.viewCount === 1 ? 'view' : 'views'}
                        </span>
                        <span>·</span>
                        <span className="flex items-center gap-0.5 text-secondary-500">
                          <Download className="size-3 text-secondary-400" />
                          {journal.downloadCount ?? 0} {journal.downloadCount === 1 ? 'download' : 'downloads'}
                        </span>
                      </p>
                      <p className="text-[10px] text-secondary-400 mt-0.5">Added {journal.uploadedAt}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <Badge tone={journal.publishStatus === 'Published' ? 'success' : 'warning'}>
                          {journal.publishStatus}
                        </Badge>
                        <button
                          onClick={() => handleTogglePublish(journal)}
                          className="inline-flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700 underline font-medium cursor-pointer transition-colors"
                          title={journal.publishStatus === 'Published' ? 'Unpublish to Draft' : 'Publish to Students'}
                        >
                          {journal.publishStatus === 'Published' ? (
                            <>
                              <EyeOff className="size-3" /> Unpublish
                            </>
                          ) : (
                            <>
                              <Eye className="size-3" /> Publish
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="primary" size="sm" onClick={() => handleRead(journal)} title="Read in Browser">
                          <Eye className="mr-1 size-3.5" /> Read
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleDownload(journal)} title="Download File">
                          <Download className="mr-1 size-3.5" /> Download
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setEditingJournal(journal)} title="Edit Journal Details">
                          <Pencil className="mr-1 size-3.5" /> Edit
                        </Button>
                        <button
                          onClick={() => handleDelete(journal)}
                          className="rounded-lg p-1.5 text-danger-500 hover:bg-danger-50 hover:text-danger-600 transition-colors"
                          title="Delete Document"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <JournalUploadModal isOpen={uploadOpen} onClose={() => setUploadOpen(false)} />
      <JournalEditModal
        isOpen={Boolean(editingJournal)}
        onClose={() => setEditingJournal(null)}
        journal={editingJournal}
      />
    </div>
  );
}

