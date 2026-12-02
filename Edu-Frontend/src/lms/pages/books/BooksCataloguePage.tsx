import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FileSpreadsheet, Plus } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/common/Button';
import { DataTable } from '@/components/tables/DataTable';
import { createBookColumns } from '@/components/tables/columns/bookColumns';
import { BookFormModal } from '@/components/modals/BookFormModal';
import { BookBulkImportModal } from '@/components/modals/BookBulkImportModal';
import { useConfirm } from '@/components/common/ConfirmDialogProvider';
import { useCan } from '@/access/useCan';
import { useBooksStore } from '@/store/booksStore';
import { ROUTES } from '@/routes/routePaths';
import { BOOK_CLASSIFICATIONS, type Book } from '@/types';
import type { BookFormValues } from '@/utils/validators/bookSchema';
import { useDebounce } from '@/hooks/useDebounce';

export function BooksCataloguePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const confirm = useConfirm();

  const books = useBooksStore((s) => s.catalogBooks);
  const totalCount = useBooksStore((s) => s.totalCount);
  const isLoading = useBooksStore((s) => s.isLoading);
  const fetchBooksPage = useBooksStore((s) => s.fetchBooksPage);
  const fetchBooks = useBooksStore((s) => s.fetchBooks);
  const createBook = useBooksStore((s) => s.createBook);
  const updateBook = useBooksStore((s) => s.updateBook);
  const retireBook = useBooksStore((s) => s.retireBook);

  const [formOpen, setFormOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | undefined>(undefined);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [classification, setClassification] = useState<string>('All');
  const debouncedSearch = useDebounce(search, 300);

  const loadPage = useCallback(
    () =>
      fetchBooksPage({
        page,
        search: debouncedSearch.trim() || undefined,
        classification: classification !== 'All' ? classification : undefined,
      }),
    [fetchBooksPage, page, debouncedSearch, classification],
  );

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  function openAddForm() {
    setEditingBook(undefined);
    setFormOpen(true);
  }

  function openEditForm(book: Book) {
    setEditingBook(book);
    setFormOpen(true);
  }

  async function handleRetire(book: Book) {
    const ok = await confirm({
      title: 'Retire this book?',
      description: `"${book.title}" (${book.accessionNumber}) will be marked retired and can no longer be issued.`,
      confirmLabel: 'Retire',
      tone: 'danger',
    });
    if (ok) {
      const result = await retireBook(book.id);
      if (result.ok) {
        toast.success('Book retired.');
      } else {
        toast.error(result.error);
      }
    }
  }

  async function handleFormSubmit(values: BookFormValues) {
    const payload = {
      accessionNumber: values.accessionNumber,
      title: values.title,
      author: values.author,
      subject: values.subject || undefined,
      category: values.category,
      classification:
        values.classification ??
        editingBook?.classification ??
        (values.category === 'Science'
          ? 'Science'
          : values.category === 'Arts'
            ? 'Arts'
            : values.category === 'Commerce'
              ? 'Commerce'
              : 'Others'),
      department: values.department || undefined,
      dateOfPurchase: values.dateOfPurchase || undefined,
      acquisitionDate: values.dateOfPurchase || undefined,
      acquisitionSource: values.acquisitionSource || undefined,
      coverImage: values.coverImage instanceof File ? values.coverImage : undefined,
      backCoverImage: values.backCoverImage instanceof File ? values.backCoverImage : undefined,
      otherImages: values.otherImages,
      deletedImageIds: values.deletedImageIds,
      price: values.price !== undefined && !Number.isNaN(values.price) ? values.price : undefined,
      isbn: values.isbn || undefined,
      publisher: values.publisher || undefined,
      edition: values.edition || undefined,
      totalCopies: values.totalCopies,
      shelfLocation: values.shelfLocation,
      libraryUseOnly: values.libraryUseOnly,
    };

    if (editingBook) {
      const result = await updateBook(editingBook.id, payload);
      if (result.ok) {
        toast.success('Book updated.');
        setFormOpen(false);
      } else {
        toast.error(result.error);
      }
      return;
    }

    const result = await createBook(payload);
    if (result.ok) {
      toast.success('Book added to catalogue.');
      setFormOpen(false);
      navigate(ROUTES.bookDetails(result.book.id), { state: { printLabels: true } });
    } else {
      toast.error(result.error);
    }
  }

  const can = useCan();
  const canCreate = can('books', 'create');
  const canEdit = can('books', 'edit');
  const canRetire = can('books', 'delete');
  const columns = useMemo(
    () =>
      createBookColumns({
        onView: (book) => navigate(ROUTES.bookDetails(book.id)),
        onEdit: canEdit ? openEditForm : undefined,
        onRetire: canRetire ? handleRetire : undefined,
      }),
    [navigate, canEdit, canRetire],
  );

  return (
    <div className="-m-4 -mb-0 rounded-b-2xl bg-gradient-to-b from-[#465e85]/10 via-[#465e85]/3 to-transparent p-4 pb-0 sm:-m-6 sm:-mb-0 sm:p-6 sm:pb-0">
      <PageHeader
        title="Books Catalogue"
        description={`${totalCount.toLocaleString()} titles in the catalogue.`}
        actions={
          canCreate && (
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setBulkImportOpen(true)}>
                <FileSpreadsheet className="size-4" /> Upload Excel
              </Button>
              <Button onClick={openAddForm}>
                <Plus className="size-4" /> Add Book
              </Button>
            </div>
          )
        }
      />

      <DataTable
        data={books}
        columns={columns}
        isLoading={isLoading}
        searchPlaceholder="Search by title, author, accession no, subject, publisher, price..."
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        toolbarActions={
          <div className="flex items-center gap-2">
            <label htmlFor="staff-classification-filter" className="text-xs font-medium text-secondary-600 whitespace-nowrap">
              Classification:
            </label>
            <select
              id="staff-classification-filter"
              value={classification}
              onChange={(e) => {
                setClassification(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-secondary-200 bg-white px-2.5 py-1.5 text-xs text-ink focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            >
              <option value="All">All</option>
              {BOOK_CLASSIFICATIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {classification !== 'All' && (
              <button
                type="button"
                onClick={() => {
                  setClassification('All');
                  setPage(1);
                }}
                className="text-xs font-medium text-primary-600 hover:text-primary-700 hover:underline whitespace-nowrap"
              >
                Clear
              </button>
            )}
          </div>
        }
        serverPagination={{ page, totalCount, onPageChange: setPage }}
        onRowClick={(book) => navigate(ROUTES.bookDetails(book.id))}
        emptyState={{
          title: 'No books found',
          description:
            classification !== 'All' || search
              ? 'No books match the selected classification and search query. Try clearing filters.'
              : 'Try a different search term or add a new book to the catalogue.',
          action: canCreate ? { label: 'Add Book', onClick: openAddForm } : undefined,
        }}
        pageSize={10}
      />

      <BookFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleFormSubmit}
        existingBook={editingBook}
      />

      <BookBulkImportModal
        isOpen={bulkImportOpen}
        onClose={() => setBulkImportOpen(false)}
        onSuccess={() => {
          void loadPage();
          void fetchBooks();
        }}
      />
    </div>
  );
}
