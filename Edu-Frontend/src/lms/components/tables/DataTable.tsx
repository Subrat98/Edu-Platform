import { useMemo, useState, type ReactNode } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
   type ColumnDef,
  type PaginationState,
  type SortingState,
  type Updater,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { SearchInput } from '@/components/common/SearchInput';
import { EmptyState } from '@/components/common/EmptyState';
import { Skeleton } from '@/components/common/Skeleton';
import { DataTablePagination } from './DataTablePagination';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/utils/cn';

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  searchPlaceholder?: string;
  isLoading?: boolean;
  emptyState?: { title: string; description?: string; action?: { label: string; onClick: () => void } };
  onRowClick?: (row: T) => void;
  pageSize?: number;
  toolbarActions?: ReactNode;
  initialSearch?: string;
  searchValue?: string;
    onSearchChange?: (value: string) => void;
  /** Server-side paging: `data` is only the current page. `page` is 1-based. */
  serverPagination?: {
    page: number;
    totalCount: number;
    onPageChange: (page: number) => void;
  };
}


export function DataTable<T>({
  data,
  columns,
  searchPlaceholder = 'Search...',
  isLoading,
  emptyState,
  onRowClick,
  pageSize = 10,
  toolbarActions,
  initialSearch = '',
    searchValue,
  onSearchChange,
  serverPagination,
}: DataTableProps<T>) {
  const [internalSearch, setInternalSearch] = useState(initialSearch);
  const searchInput = searchValue !== undefined ? searchValue : internalSearch;
  const globalFilter = useDebounce(searchInput, 250);
  const [sorting, setSorting] = useState<SortingState>([]);

  const handleSearchChange = (value: string) => {
    if (searchValue === undefined) {
      setInternalSearch(value);
    }
    onSearchChange?.(value);
  };

    const isServer = serverPagination !== undefined;
  const serverPage = serverPagination?.page ?? 1;
  const serverTotal = serverPagination?.totalCount ?? 0;
  const onServerPageChange = serverPagination?.onPageChange;
  const paginationState = useMemo<PaginationState>(
    () => ({ pageIndex: serverPage - 1, pageSize }),
    [serverPage, pageSize],
  );

  const table = useReactTable<T>({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onSortingChange: setSorting,
    ...(isServer
      ? {
          state: { sorting, pagination: paginationState },
          manualPagination: true,
          manualFiltering: true,
          manualSorting: true,
          enableSorting: false,
          pageCount: Math.max(1, Math.ceil(serverTotal / pageSize)),
          rowCount: serverTotal,
          onPaginationChange: (updater: Updater<PaginationState>) => {
            const next = typeof updater === 'function' ? updater(paginationState) : updater;
            onServerPageChange?.(next.pageIndex + 1);
          },
        }
      : {
          state: { globalFilter, sorting },
          initialState: { pagination: { pageSize } },
          globalFilterFn: (row, _columnId, filterValue) => {
            const q = String(filterValue).toLowerCase().trim();
            if (!q) return true;
            const rowData = row.original as Record<string, unknown>;
            return Object.values(rowData).some((val) => {
              if (typeof val === 'string' || typeof val === 'number') {
                return String(val).toLowerCase().includes(q);
              }
              return false;
            });
          },
        }),
  });

  return (
    <div className="rounded-xl border border-[#465e85]/20 bg-white shadow-md shadow-secondary-900/5">
      <div className="flex flex-col gap-3 rounded-t-xl border-b border-[#465e85]/15 bg-gradient-to-r from-[#465e85]/10 via-[#465e85]/5 to-transparent p-4 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          value={searchInput}
          onChange={handleSearchChange}
          placeholder={searchPlaceholder}
          containerClassName="w-full sm:max-w-xs"
        />
        {toolbarActions && <div className="flex flex-wrap items-center gap-2">{toolbarActions}</div>}
      </div>

      {isLoading ? (
        <div className="p-4">
          <Skeleton variant="table-row" count={5} />
        </div>
      ) : data.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title={emptyState?.title ?? 'No records found'}
            description={emptyState?.description}
            action={emptyState?.action}
          />
        </div>
      ) : (
        <>
          <div className="relative overflow-x-auto" role="region" aria-label="Table" tabIndex={0}>
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id} className="border-b border-[#465e85] bg-[#465e85]">
                    {headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sortDir = header.column.getIsSorted();
                      return (
                        <th
                          key={header.id}
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            'whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-white',
                            canSort && 'cursor-pointer select-none hover:text-white/80',
                          )}
                        >
                          {header.isPlaceholder ? null : (
                            <span className="inline-flex items-center gap-1">
                              {flexRender(header.column.columnDef.header, header.getContext())}
                              {canSort &&
                                (sortDir === 'asc' ? (
                                  <ArrowUp className="size-3.5" />
                                ) : sortDir === 'desc' ? (
                                  <ArrowDown className="size-3.5" />
                                ) : (
                                  <ArrowUpDown className="size-3.5 text-white/50" />
                                ))}
                            </span>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row, index) => (
                  <tr
                    key={row.id}
                    onClick={() => onRowClick?.(row.original)}
                    className={cn(
                      'border-b border-secondary-50 last:border-0',
                      index % 2 === 1 && 'bg-[#465e85]/5',
                      onRowClick && 'cursor-pointer hover:bg-[#465e85]/10',
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3 align-middle text-secondary-700">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DataTablePagination table={table} />
        </>
      )}
    </div>
  );
}
