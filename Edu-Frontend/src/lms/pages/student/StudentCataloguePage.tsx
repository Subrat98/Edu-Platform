import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import type { ColumnDef } from '@tanstack/react-table';
import { BookOpen, Search, Eye } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BookCover } from '@/components/common/BookCover';
import { DataTable } from '@/components/tables/DataTable';
import { useBooksStore } from '@/store/booksStore';
import { useReservationsStore } from '@/store/reservationsStore';
import { useRequestsStore } from '@/store/requestsStore';
import { useCurrentMember } from '@/hooks/useCurrentMember';
import { useDebounce } from '@/hooks/useDebounce';
import { BOOK_CLASSIFICATIONS, type Book } from '@/types';
import { StudentBookDetailsModal } from '@/components/modals/StudentBookDetailsModal';
import { ROUTES } from '@/routes/routePaths';

export function StudentCataloguePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [classification, setClassification] = useState<string>('All');
  const debouncedSearch = useDebounce(search, 300);

  const books = useBooksStore((s) => s.catalogBooks);
  const totalCount = useBooksStore((s) => s.totalCount);
  const isLoading = useBooksStore((s) => s.isLoading);
  const fetchBooksPage = useBooksStore((s) => s.fetchBooksPage);

  const reservations = useReservationsStore((s) => s.reservations);
  const fetchMyReservations = useReservationsStore((s) => s.fetchMyReservations);
  const reserve = useReservationsStore((s) => s.reserve);

  const requests = useRequestsStore((s) => s.requests);
  const fetchMyRequests = useRequestsStore((s) => s.fetchMyRequests);
  const requestBook = useRequestsStore((s) => s.request);
  const isAtLoanLimit = useRequestsStore((s) => s.isAtLoanLimit);

  const member = useCurrentMember();
  const atLoanLimit = member ? isAtLoanLimit(member.memberId) : false;
  const studentDepartment = member?.department;

  const [departmentFilter, setDepartmentFilter] = useState<string | undefined>(
    studentDepartment || undefined,
  );

  useEffect(() => {
    if (studentDepartment && departmentFilter === undefined) {
      setDepartmentFilter(studentDepartment);
    }
  }, [studentDepartment, departmentFilter]);

  const isSearching = debouncedSearch.trim().length > 0;
  const activeDepartment = !isSearching ? departmentFilter : undefined;

  const loadPage = useCallback(
    () =>
      fetchBooksPage({
        page,
        search: debouncedSearch.trim() || undefined,
        department: activeDepartment || undefined,
        classification: classification !== 'All' ? classification : undefined,
      }),
    [fetchBooksPage, page, debouncedSearch, activeDepartment, classification],
  );

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  useEffect(() => {
    void fetchMyReservations();
    void fetchMyRequests();
  }, [fetchMyReservations, fetchMyRequests]);

  // `reservations`/`requests` are already scoped to this student alone
  // (fetched via the /api/student/* endpoints), so no memberId check is
  // needed here.
  function alreadyReserved(book: Book) {
    return reservations.some((r) => r.accessionNumber === book.accessionNumber && (r.status === 'Waiting' || r.status === 'Ready'));
  }

  async function handleReserve(book: Book) {
    if (!member) return;
    if (alreadyReserved(book)) {
      toast.error('You already have a pending reservation for this title.');
      return;
    }
    const result = await reserve(member.memberId, book.accessionNumber);
    if (result.success) {
      toast.success('Reservation placed. You will be notified when a copy becomes available.');
    } else {
      toast.error(result.error);
    }
  }

  function hasOpenRequest(book: Book) {
    return requests.some((r) => r.accessionNumber === book.accessionNumber && (r.status === 'Pending' || r.status === 'Approved'));
  }

  async function handleRequest(book: Book) {
    if (!member) return;
    const result = await requestBook(member.memberId, book.accessionNumber);
    if (result.success) {
      toast.success(`Requested "${book.title}". You'll be notified once the librarian approves it.`);
    } else {
      toast.error(result.error);
    }
  }

  const columns = useMemo<ColumnDef<Book, unknown>[]>(
    () => [
      {
        accessorKey: 'title',
        header: 'Title',
        cell: ({ row }) => (
          <div
            className="group flex cursor-pointer items-center gap-3"
            onClick={() => setSelectedBook(row.original)}
            title="Click to view book details"
          >
            <BookCover coverImage={row.original.coverImage} title={row.original.title} size="sm" />
            <div className="min-w-0">
              <p className="font-medium text-ink transition-colors group-hover:text-primary-600 group-hover:underline">
                {row.original.title}
              </p>
              {row.original.subject && <p className="text-xs text-secondary-500">{row.original.subject}</p>}
            </div>
          </div>
        ),
      },
      { accessorKey: 'author', header: 'Author' },
      { accessorKey: 'category', header: 'Category' },
      {
        accessorKey: 'department',
        header: 'Department',
        cell: ({ row }) => row.original.department || row.original.category || '-',
      },
      { accessorKey: 'shelfLocation', header: 'Shelf' },
      {
        id: 'availability',
        header: 'Availability',
        cell: ({ row }) => {
          const book = row.original;
          if (book.libraryUseOnly) return <Badge tone="primary">Library Use Only</Badge>;
          return (
            <Badge tone={book.availableCopies > 0 ? 'success' : book.status === 'Reserved' ? 'accent' : 'warning'}>
              {book.availableCopies > 0
                ? `${book.availableCopies} Available`
                : book.status === 'Reserved'
                ? 'Reserved / On Hold'
                : 'Fully Issued'}
            </Badge>
          );
        },
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => {
          const book = row.original;
          const requested = hasOpenRequest(book);
          const reserved = alreadyReserved(book);
          return (
            <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelectedBook(book)}
                title="View book details"
              >
                <Eye className="size-3.5" /> Details
              </Button>

              {!book.libraryUseOnly && (
                <>
                  {book.availableCopies > 0 ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={requested || atLoanLimit}
                      onClick={() => void handleRequest(book)}
                    >
                      {requested ? 'Requested' : atLoanLimit ? 'Limit reached' : 'Request'}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reserved}
                      onClick={() => void handleReserve(book)}
                    >
                      {reserved ? 'Reserved' : 'Reserve'}
                    </Button>
                  )}
                </>
              )}
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reservations, requests, member, atLoanLimit],
  );

  return (
    <div>
      <PageHeader
        title="Library Catalogue"
        description={`${totalCount.toLocaleString()} titles available in the catalogue.`}
      />

      {departmentFilter && !isSearching && (
        <div className="mb-4 flex flex-col gap-1 rounded-xl border border-primary-100 bg-primary-50/60 p-3.5 text-sm text-primary-950 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="size-4 shrink-0 text-primary-600" />
            <span>
              Showing books for <strong>{departmentFilter}</strong> Department ({totalCount.toLocaleString()} total).
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDepartmentFilter(undefined);
              setPage(1);
            }}
            className="text-xs font-medium text-primary-700 hover:text-primary-900 hover:underline"
          >
            View all departments &rarr;
          </button>
        </div>
      )}

      {!departmentFilter && !isSearching && studentDepartment && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-secondary-200 bg-secondary-50/70 p-3 text-sm text-secondary-800">
          <div className="flex items-center gap-2">
            <BookOpen className="size-4 text-secondary-500" />
            <span>
              Showing books across <strong>all departments</strong> ({totalCount.toLocaleString()} total).
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDepartmentFilter(studentDepartment);
              setPage(1);
            }}
            className="text-xs font-medium text-primary-600 hover:text-primary-700 hover:underline"
          >
            Filter by {studentDepartment} &rarr;
          </button>
        </div>
      )}

      {isSearching && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-secondary-200 bg-secondary-50/70 p-3 text-sm text-secondary-800">
          <div className="flex items-center gap-2">
            <Search className="size-4 text-secondary-500" />
            <span>
              Searching across <strong>all departments</strong> for &ldquo;{search}&rdquo; ({totalCount.toLocaleString()} results found).
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setPage(1);
            }}
            className="text-xs font-medium text-primary-600 hover:text-primary-700 hover:underline"
          >
            Clear search
          </button>
        </div>
      )}

      <DataTable
        data={books}
        columns={columns}
        isLoading={isLoading}
        searchPlaceholder="Search by title, author, subject, publisher, price, accession no..."
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        toolbarActions={
          <div className="flex items-center gap-2">
            <label htmlFor="student-classification-filter" className="text-xs font-medium text-secondary-600 whitespace-nowrap">
              Classification:
            </label>
            <select
              id="student-classification-filter"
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
        pageSize={10}
        onRowClick={(book) => setSelectedBook(book)}
        emptyState={{
          title: 'No books found',
          description: isSearching
            ? 'Try adjusting your search terms to find books across all departments.'
            : classification !== 'All'
              ? `No books found for classification "${classification}".`
              : departmentFilter
                ? `No books currently found for ${departmentFilter} department.`
                : 'No books currently available in the catalogue.',
        }}
      />

      <StudentBookDetailsModal
        book={selectedBook}
        isOpen={!!selectedBook}
        onClose={() => setSelectedBook(null)}
        onRequest={(b) => void handleRequest(b)}
        onReserve={(b) => void handleReserve(b)}
        hasOpenRequest={selectedBook ? hasOpenRequest(selectedBook) : false}
        alreadyReserved={selectedBook ? alreadyReserved(selectedBook) : false}
        atLoanLimit={atLoanLimit}
        onViewFullPage={(bookId) => navigate(ROUTES.studentBookDetails(bookId))}
      />
    </div>
  );
}
