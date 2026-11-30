import { useState } from 'react';
import toast from 'react-hot-toast';
import { Download, FileSpreadsheet, Upload, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { bulkImportBooks } from '@/api/endpoints/books';
import { ApiError } from '@/api/client';

interface BookBulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

interface RowError {
  row: number;
  reason: string;
}

export function BookBulkImportModal({ isOpen, onClose, onSuccess }: BookBulkImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [importStats, setImportStats] = useState<{ imported: number; failed: number } | null>(null);
  const [errorsList, setErrorsList] = useState<RowError[]>([]);

  function handleDownloadTemplate() {
    const headers = [
      'accessionNumber',
      'title',
      'author',
      'category',
      'shelfLocation',
      'totalCopies',
      'department',
      'classification',
      'price',
      'isbn',
      'publisher',
      'edition',
      'dateOfPurchase',
    ];
    const sampleRows = [
      'PSC-PHY-101,Concepts of Physics,H.C. Verma,Science,Shelf S-1,3,Physics,Science,450.00,9788177091878,Bharati Bhawan,Vol 1,2024-01-15',
      'PSC-ECO-201,Indian Economy,Ramesh Singh,Commerce,Shelf C-2,2,Economics,Commerce,625.00,9789389538359,McGraw Hill,12th,2024-02-10',
      'PSC-HIS-301,India After Gandhi,Ramachandra Guha,Arts,Shelf A-1,1,History,Arts,550.00,9780330505543,HarperCollins,1st,2023-11-20',
    ];
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...sampleRows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'ps_college_books_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function handleDownloadErrorReport() {
    if (errorsList.length === 0) return;
    const headers = ['RowNumber', 'Reason'];
    const rows = errorsList.map((err) => `"${err.row}","${err.reason.replace(/"/g, '""')}"`);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'book_import_error_report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  async function handleProcessImport() {
    if (!file) {
      toast.error('Please choose an Excel or CSV file first.');
      return;
    }

    setIsProcessing(true);
    try {
      const result = await bulkImportBooks(file);
      setImportStats({ imported: result.created, failed: result.skipped });
      setErrorsList(result.errors);

      if (result.created > 0 && result.skipped === 0) {
        toast.success(`Successfully imported all ${result.created} books!`);
        onSuccess?.();
      } else if (result.created > 0) {
        toast.success(`Imported ${result.created} books. ${result.skipped} row(s) had errors.`);
        onSuccess?.();
      } else {
        toast.error(`All ${result.skipped} rows failed validation. See error breakdown below.`);
      }
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Import failed. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  }

  function handleReset() {
    setFile(null);
    setImportStats(null);
    setErrorsList([]);
  }

  function handleModalClose() {
    handleReset();
    onClose();
  }

  return (
    <Modal isOpen={isOpen} onClose={handleModalClose} title="Bulk Upload Books (Excel / CSV)" size="lg">
      <div className="space-y-5">
        <p className="text-sm text-secondary-600">
          Upload an Excel spreadsheet (.xlsx, .xls) or CSV file with book details. New titles and their physical copies
          with barcodes will be generated and catalogued immediately.
        </p>

        {/* Step 1: Download Template */}
        <div className="flex items-center justify-between rounded-lg border border-secondary-200 bg-secondary-50 p-4">
          <div>
            <h4 className="text-sm font-medium text-secondary-900">Need the template format?</h4>
            <p className="text-xs text-secondary-500">
              Download the template with pre-filled sample titles for Science, Commerce, and Arts.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={handleDownloadTemplate}>
            <Download className="size-4" /> Download Template
          </Button>
        </div>

        {/* Step 2: Upload Zone */}
        {!importStats && (
          <div className="rounded-lg border-2 border-dashed border-secondary-200 p-6 text-center hover:border-primary-400">
            <input
              type="file"
              id="book-import-file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
              className="hidden"
              onChange={(e) => {
                const selected = e.target.files?.[0];
                if (selected) {
                  setFile(selected);
                  setErrorsList([]);
                }
              }}
            />
            <label htmlFor="book-import-file" className="flex cursor-pointer flex-col items-center gap-2">
              <FileSpreadsheet className="size-10 text-secondary-400" />
              <span className="text-sm font-medium text-secondary-700">
                {file ? file.name : 'Click to select Excel (.xlsx) or CSV file'}
              </span>
              <span className="text-xs text-secondary-400">
                Supports Excel (.xlsx, .xls) and CSV (.csv) spreadsheets
              </span>
            </label>
          </div>
        )}

        {/* Selected file state */}
        {file && !importStats && (
          <div className="flex items-center justify-between rounded-lg border border-primary-200 bg-primary-50 p-3 text-sm">
            <div className="flex items-center gap-2 text-primary-900">
              <FileSpreadsheet className="size-5 text-primary-600" />
              <span className="font-medium">{file.name}</span>
              <span className="text-xs text-primary-600">({(file.size / 1024).toFixed(1)} KB)</span>
            </div>
            <button
              type="button"
              onClick={() => setFile(null)}
              className="text-xs font-medium text-danger-600 hover:text-danger-800 hover:underline"
            >
              Remove
            </button>
          </div>
        )}

        {/* Step 3: Results Summary */}
        {importStats && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center gap-3 rounded-lg border border-success-200 bg-success-50 p-4">
                <CheckCircle2 className="size-8 text-success-600" />
                <div>
                  <div className="text-2xl font-bold text-success-900">{importStats.imported}</div>
                  <div className="text-xs text-success-700">Books Successfully Added</div>
                </div>
              </div>
              <div
                className={`flex items-center gap-3 rounded-lg border p-4 ${
                  importStats.failed > 0 ? 'border-danger-200 bg-danger-50' : 'border-secondary-200 bg-secondary-50'
                }`}
              >
                <AlertCircle
                  className={`size-8 ${importStats.failed > 0 ? 'text-danger-600' : 'text-secondary-400'}`}
                />
                <div>
                  <div
                    className={`text-2xl font-bold ${
                      importStats.failed > 0 ? 'text-danger-900' : 'text-secondary-700'
                    }`}
                  >
                    {importStats.failed}
                  </div>
                  <div
                    className={`text-xs ${importStats.failed > 0 ? 'text-danger-700' : 'text-secondary-500'}`}
                  >
                    Rows Failed Validation
                  </div>
                </div>
              </div>
            </div>

            {/* Error List Preview */}
            {errorsList.length > 0 && (
              <div className="rounded-lg border border-danger-200 bg-danger-50/50 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-danger-900">
                    Failed Rows Breakdown ({errorsList.length})
                  </h4>
                  <Button variant="outline" size="sm" onClick={handleDownloadErrorReport}>
                    <Download className="size-3.5" /> Download Error Report
                  </Button>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-2 text-xs">
                  {errorsList.slice(0, 10).map((err, i) => (
                    <div key={i} className="rounded border border-danger-200 bg-white p-2">
                      <div className="font-semibold text-danger-700">
                        Row {err.row}: {err.reason}
                      </div>
                    </div>
                  ))}
                  {errorsList.length > 10 && (
                    <div className="text-center text-xs text-secondary-500 pt-1">
                      ...and {errorsList.length - 10} more errors. Download full report to view all.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Modal Actions */}
        <div className="flex justify-end gap-2 border-t border-secondary-100 pt-4">
          <Button variant="outline" onClick={handleModalClose}>
            {importStats ? 'Close' : 'Cancel'}
          </Button>
          {importStats ? (
            <Button onClick={handleReset}>Upload Another File</Button>
          ) : (
            <Button disabled={!file || isProcessing} isLoading={isProcessing} onClick={handleProcessImport}>
              <Upload className="size-4" /> Start Bulk Import
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

