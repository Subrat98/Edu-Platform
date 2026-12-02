import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { UploadCloud, AlertCircle, CheckCircle2, FileText, X } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { BOOK_CLASSIFICATIONS, type BookClassification } from '@/types';
import { useJournalsStore } from '@/store/journalsStore';
import { cn } from '@/utils/cn';

export interface JournalUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function JournalUploadModal({ isOpen, onClose }: JournalUploadModalProps) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [classification, setClassification] = useState<BookClassification>('Journals');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addJournal = useJournalsStore((s) => s.addJournal);

  function validateAndSetFile(selectedFile: File | null) {
    if (!selectedFile) {
      setFile(null);
      setFileError(null);
      return;
    }

    const name = selectedFile.name.toLowerCase();
    const isAllowed = name.endsWith('.pdf') || name.endsWith('.docx');

    if (!isAllowed) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFile(null);
      const ext = name.includes('.') ? name.substring(name.lastIndexOf('.')) : '';
      const msg = `Unsupported file format${ext ? ` (${ext})` : ''}. Only PDF (.pdf) and Word (.docx) files are allowed.`;
      setFileError(msg);
      toast.error(msg);
      return;
    }

    const MAX_SIZE = 50 * 1024 * 1024;
    if (selectedFile.size > MAX_SIZE) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFile(null);
      const msg = 'File exceeds maximum allowed size of 50 MB.';
      setFileError(msg);
      toast.error(msg);
      return;
    }

    setFileError(null);
    setFile(selectedFile);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selectedFile = e.target.files?.[0] ?? null;
    validateAndSetFile(selectedFile);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0] ?? null;
    validateAndSetFile(droppedFile);
  }

  function handleRemoveFile(e: React.MouseEvent) {
    e.stopPropagation();
    setFile(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !author.trim()) {
      toast.error('Please enter title and author.');
      return;
    }
    if (!file) {
      toast.error('Please select a valid PDF or DOCX file to upload.');
      return;
    }

    setSubmitting(true);
    const result = await addJournal({
      title: title.trim(),
      author: author.trim(),
      classification,
      description: description.trim() || undefined,
      publishStatus: isPublished ? 'Published' : 'Draft',
      file,
    });
    setSubmitting(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success(
      isPublished
        ? 'Journal uploaded and published to students!'
        : 'Journal uploaded as Draft. Publish it when ready for students to view.'
    );

    // Reset and close
    setTitle('');
    setAuthor('');
    setClassification('Journals');
    setDescription('');
    setIsPublished(false);
    setFile(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    onClose();
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Upload New Journal" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-ink mb-1">
            Journal Title <span className="text-danger-500">*</span>
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Constitutional Law & Governance in India"
            className="w-full px-3 py-2 border border-secondary-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-ink mb-1">
              Author / Editor / Publisher <span className="text-danger-500">*</span>
            </label>
            <input
              type="text"
              required
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="e.g. Prof. S. N. Rath"
              className="w-full px-3 py-2 border border-secondary-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1">
              Classification <span className="text-danger-500">*</span>
            </label>
            <select
              value={classification}
              onChange={(e) => setClassification(e.target.value as BookClassification)}
              className="w-full px-3 py-2 border border-secondary-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              {BOOK_CLASSIFICATIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-ink mb-1">
            Upload PDF / Document <span className="text-danger-500">*</span>
          </label>

          {/* Drag & Drop Zone */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={cn(
              'flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-5 text-center transition-all cursor-pointer select-none',
              isDragging
                ? 'border-primary-500 bg-primary-50/80 ring-2 ring-primary-300'
                : fileError
                  ? 'border-danger-300 bg-danger-50/40'
                  : file
                    ? 'border-success-400 bg-success-50/30'
                    : 'border-secondary-300 bg-white hover:border-primary-400 hover:bg-primary-50/20',
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              id="journal-file-input"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleFileChange}
              className="hidden"
            />

            <UploadCloud
              className={cn(
                'size-9 mb-2 transition-colors',
                isDragging
                  ? 'text-primary-600'
                  : fileError
                    ? 'text-danger-400'
                    : file
                      ? 'text-success-600'
                      : 'text-secondary-400',
              )}
            />

            {file ? (
              <div className="flex flex-col items-center gap-1.5 w-full max-w-sm">
                <div className="flex items-center gap-2 rounded-lg bg-white border border-success-200 px-3 py-1.5 text-xs text-success-800 shadow-2xs w-full">
                  <FileText className="size-4 shrink-0 text-success-600" />
                  <span className="truncate font-semibold flex-1 text-left">{file.name}</span>
                  <span className="text-[11px] text-secondary-500 shrink-0">
                    {(file.size / (1024 * 1024)).toFixed(1)} MB
                  </span>
                  <button
                    type="button"
                    onClick={handleRemoveFile}
                    className="rounded p-0.5 text-secondary-400 hover:text-danger-600 hover:bg-danger-50 transition"
                    title="Remove file"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-secondary-500">
                  Click or drag another file to replace
                </p>
              </div>
            ) : (
              <>
                <p className="text-sm font-medium text-secondary-800">
                  {isDragging ? 'Drop your journal file here' : 'Click to select or drag & drop journal file here'}
                </p>
                <p className="text-xs text-secondary-500 mt-1">
                  Allowed formats: <strong>PDF (.pdf)</strong> and <strong>Word (.docx)</strong> up to 50 MB
                </p>
              </>
            )}

            {fileError && (
              <p className="text-xs font-medium text-danger-600 mt-2.5 flex items-center justify-center gap-1.5">
                <AlertCircle className="size-4 shrink-0 text-danger-500" />
                {fileError}
              </p>
            )}

            {file && !fileError && (
              <p className="text-xs font-semibold text-success-700 mt-2 flex items-center justify-center gap-1.5">
                <CheckCircle2 className="size-4 shrink-0 text-success-600" />
                Valid document selected
              </p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-ink mb-1">Description / Syllabus Scope</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief overview of course curriculum topics covered..."
            className="w-full px-3 py-2 border border-secondary-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>

        <div className="bg-secondary-50 p-3 rounded-lg border border-secondary-200">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="mt-1 size-4 text-primary-600 rounded border-secondary-300 focus:ring-primary-500"
            />
            <div>
              <p className="text-sm font-medium text-ink">Publish immediately for student access</p>
              <p className="text-xs text-secondary-500">
                Leaving this unchecked keeps the journal in Draft status, hidden from students until explicitly published.
              </p>
            </div>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-secondary-100">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Uploading...' : 'Upload Journal'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
