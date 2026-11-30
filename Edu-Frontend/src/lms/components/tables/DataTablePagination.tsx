import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import type { Table } from '@tanstack/react-table';
import { Button } from '@/components/common/Button';

export function DataTablePagination<T>({ table }: { table: Table<T> }) {
  const { pageIndex, pageSize } = table.getState().pagination;
  const totalRows = table.getRowCount();
  const pageCount = Math.max(1, table.getPageCount());
  const from = totalRows === 0 ? 0 : pageIndex * pageSize + 1;
  const to = Math.min(totalRows, (pageIndex + 1) * pageSize);

  const [inputPage, setInputPage] = useState(String(pageIndex + 1));

  useEffect(() => {
    setInputPage(String(pageIndex + 1));
  }, [pageIndex]);

  const handleJump = () => {
    const parsed = parseInt(inputPage, 10);
    if (!isNaN(parsed)) {
      const validPage = Math.min(Math.max(1, parsed), pageCount);
      table.setPageIndex(validPage - 1);
      setInputPage(String(validPage));
    } else {
      setInputPage(String(pageIndex + 1));
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-b-xl border-t border-[#465e85]/15 bg-[#465e85]/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-secondary-500">
        Showing <span className="font-medium text-ink">{from}</span>–
        <span className="font-medium text-ink">{to}</span> of{' '}
        <span className="font-medium text-ink">{totalRows}</span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
            aria-label="First page"
          >
            <ChevronsLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
            aria-label="Previous page"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="px-2 text-xs text-secondary-600">
            Page <span className="font-semibold text-ink">{pageIndex + 1}</span> of{' '}
            <span className="font-semibold text-ink">{pageCount}</span>
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
            aria-label="Next page"
          >
            <ChevronRight className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.setPageIndex(pageCount - 1)}
            disabled={!table.getCanNextPage()}
            aria-label="Last page"
          >
            <ChevronsRight className="size-4" />
          </Button>
        </div>

        <span className="hidden h-4 w-px bg-secondary-200 sm:inline-block" aria-hidden="true" />

        <div className="flex items-center gap-1.5 text-xs text-secondary-600">
          <label htmlFor="datatable-go-to-page" className="text-secondary-600">
            Go to:
          </label>
          <input
            id="datatable-go-to-page"
            type="number"
            min={1}
            max={pageCount}
            value={inputPage}
            onChange={(e) => setInputPage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleJump();
              }
            }}
            onBlur={handleJump}
            className="w-14 rounded-md border border-secondary-200 bg-white px-2 py-1 text-center text-xs font-medium text-ink shadow-2xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/20 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            aria-label="Go to page number"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={handleJump}
            className="px-2 py-1 text-xs font-medium"
          >
            Go
          </Button>
        </div>
      </div>
    </div>
  );
}
