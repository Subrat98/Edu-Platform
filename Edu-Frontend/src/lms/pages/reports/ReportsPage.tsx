import { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileDown,
  Printer,
  BookOpen,
  Users,
  Calendar,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  SlidersHorizontal,
  ArrowUpDown,
  RotateCcw,
  X,
  Search,
} from 'lucide-react';
import { addDays, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { ChartCard } from '@/components/common/ChartCard';
import { CategoryDistributionChart } from '@/components/charts/CategoryDistributionChart';
import { MonthlyCirculationChart } from '@/components/charts/MonthlyCirculationChart';
import { CategoryUsageChart } from '@/components/charts/DepartmentUsageChart';
import { useBooksStore } from '@/store/booksStore';
import { useLoansStore } from '@/store/loansStore';
import { useMembersStore } from '@/store/membersStore';
import { useFinesStore } from '@/store/finesStore';
import { useCopiesStore } from '@/store/copiesStore';
import { useAuthStore } from '@/store/authStore';
import { useJournalsStore } from '@/store/journalsStore';
import { emblemUrl } from '@/assets/images/images';
import { COLLEGE } from '@/constants/college';
import { BOOK_CATEGORIES, BOOK_DEPARTMENTS } from '@/types';
import { CATEGORY_CHART_COLORS } from '@/constants/categories';
import { buildCategoryDistribution, buildMonthlyCirculation, type CategoryDistributionPoint } from '@/utils/circulationStats';
import { exportToExcel } from '@/utils/excelExport';
import { exportToPdf } from '@/utils/pdfExport';
import { formatCurrency } from '@/utils/currency';
import { formatDate, overdueDays, todayISO, addDaysISO } from '@/utils/date';
import { cn } from '@/utils/cn';
import { useDebounce } from '@/hooks/useDebounce';
import {
  getHoldingsSummary,
  getDepartmentHoldings,
  getCategoryDistribution,
  getAssetValuation,
  getReportsBooksPage,
  getUsageReport,
  type HoldingsSummaryResponse,
  type DepartmentHoldingsItem,
  type AssetValuationResponse,
  type UsageReportResponse,
} from '@/api/endpoints/reports';
import type { Book } from '@/types';

export const OFFICIAL_CLASSIFICATIONS = [
  'Science',
  'Commerce',
  'Arts',
  'Journals & Magazines',
] as const;

export type OfficialClassification = (typeof OFFICIAL_CLASSIFICATIONS)[number];

export function resolveBookClassification(book: {
  category?: string;
  classification?: string;
  department?: string;
}): OfficialClassification {
  if (
    book.category === 'Journals and Magazines' ||
    book.classification === 'Journals' ||
    book.classification === 'Current Affairs' ||
    book.classification === 'CurrentAffairs'
  ) {
    return 'Journals & Magazines';
  }
  if (book.category === 'Science' || book.classification === 'Science' || book.classification === 'Stream - Science') return 'Science';
  if (book.category === 'Commerce' || book.classification === 'Commerce') return 'Commerce';
  if (book.category === 'Arts' || book.classification === 'Arts' || book.classification === 'Stream - Arts') return 'Arts';

  const dept = (book.department ?? '').toLowerCase();
  if (['physics', 'chemistry', 'mathematics', 'botany', 'zoology'].some((d) => dept.includes(d))) return 'Science';
  if (['commerce', 'computer science', 'accounting', 'finance'].some((d) => dept.includes(d))) return 'Commerce';
  if (
    ['history', 'political science', 'odia', 'english', 'philosophy', 'sanskrit', 'sociology', 'education'].some(
      (d) => dept.includes(d),
    )
  ) {
    return 'Arts';
  }

  return 'Science';
}

export const CATALOG_TABS = [
  'Total Holdings',
  'Books by Category',
  'Department Holdings',
  'Available Books',
  'Asset Valuation',
  'Lost / Damaged / Withdrawn',
  'E-Journals & Publications',
] as const;

export const ASSIGNMENT_TABS = [
  'Issue & Return Summary',
  'Daily Circulation',
  'Usage Report',
  'Currently Assigned Books',
  'Overdue Books',
  'Category-wise Usage',
  'Fine Collection',
  'Circulation Trends',
] as const;

export const USAGE_PRESET_OPTIONS = [
  { label: 'Last 30 Days', days: 30 },
  { label: 'Last 90 Days', days: 90 },
  { label: 'Last 180 Days', days: 180 },
  { label: 'Last 1 Year', days: 365 },
  { label: 'Last 3 Years', days: 1095 },
  { label: 'Last 5 Years', days: 1825 },
] as const;

export type CatalogTab = (typeof CATALOG_TABS)[number];
export type AssignmentTab = (typeof ASSIGNMENT_TABS)[number];
export type ReportTab = CatalogTab | AssignmentTab;

export function ReportsPage() {
  const [activeTab, setActiveTab] = useState<ReportTab>('Total Holdings');
  const [dailyFromDate, setDailyFromDate] = useState(() => addDaysISO(todayISO(), -30));
  const [dailyToDate, setDailyToDate] = useState(() => todayISO());
  const [dailySortOrder, setDailySortOrder] = useState<'desc' | 'asc'>('desc');
  const [usageFromDate, setUsageFromDate] = useState(() => addDaysISO(todayISO(), -365));
  const [usageToDate, setUsageToDate] = useState(() => todayISO());
  const [selectedClassificationDrilldown, setSelectedClassificationDrilldown] = useState<string>('All');

  // External department filters for aggregated reports
  const [holdingsDeptFilter, setHoldingsDeptFilter] = useState('');
  const [assetDeptFilter, setAssetDeptFilter] = useState('');
  const [dailyDeptFilter, setDailyDeptFilter] = useState('');
  const [issueReturnDeptFilter, setIssueReturnDeptFilter] = useState('');

  // Backend pre-aggregated data state
  const [holdingsData, setHoldingsData] = useState<HoldingsSummaryResponse | null>(null);
  const [deptHoldingsData, setDeptHoldingsData] = useState<DepartmentHoldingsItem[] | null>(null);
  const [assetValuationData, setAssetValuationData] = useState<AssetValuationResponse | null>(null);
  const [categoryDistData, setCategoryDistData] = useState<CategoryDistributionPoint[] | null>(null);
  const [backendUsageData, setBackendUsageData] = useState<UsageReportResponse | null>(null);

  // Server-side pagination state for Title Drilldown table
  const [drilldownPage, setDrilldownPage] = useState(1);
  const [drilldownSearch, setDrilldownSearch] = useState('');
  const debouncedDrilldownSearch = useDebounce(drilldownSearch, 300);
  const [drilldownSortCol, setDrilldownSortCol] = useState('accession_number');
  const [drilldownSortOrder, setDrilldownSortOrder] = useState<'asc' | 'desc'>('asc');
  const [drilldownBooksPage, setDrilldownBooksPage] = useState<Book[]>([]);
  const [drilldownTotalCount, setDrilldownTotalCount] = useState(0);
  const [isDrilldownLoading, setIsDrilldownLoading] = useState(false);

  // Server-side pagination state for Available Books table
  const [availPage, setAvailPage] = useState(1);
  const [availSearch, setAvailSearch] = useState('');
  const debouncedAvailSearch = useDebounce(availSearch, 300);
  const [availDeptFilter, setAvailDeptFilter] = useState('');
  const [availSortCol, setAvailSortCol] = useState('accession_number');
  const [availSortOrder, setAvailSortOrder] = useState<'asc' | 'desc'>('asc');
  const [availBooksPage, setAvailBooksPage] = useState<Book[]>([]);
  const [availTotalCount, setAvailTotalCount] = useState(0);
  const [isAvailLoading, setIsAvailLoading] = useState(false);

  const books = useBooksStore((s) => s.books);
  const loans = useLoansStore((s) => s.loans);
  const members = useMembersStore((s) => s.members);
  const fines = useFinesStore((s) => s.fines);
  const copies = useCopiesStore((s) => s.copies);
  const fetchAllCopies = useCopiesStore((s) => s.fetchAllCopies);
  const journals = useJournalsStore((s) => s.journals);
  const fetchJournals = useJournalsStore((s) => s.fetchJournals);
  const currentUser = useAuthStore((s) => s.currentUser);

  // Books/loans/members/fines are fetched globally; copies only fetches special copies (Lost/Damaged/Withdrawn) in ~5ms.
  useEffect(() => {
    void fetchAllCopies();
  }, [fetchAllCopies]);

  useEffect(() => {
    void fetchJournals();
  }, [fetchJournals]);

  // Fetch Holdings Summary from backend (instant aggregation)
  useEffect(() => {
    let cancelled = false;
    getHoldingsSummary(holdingsDeptFilter)
      .then((res) => {
        if (!cancelled) setHoldingsData(res);
      })
      .catch((err) => {
        console.error('Failed to fetch holdings summary:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [holdingsDeptFilter]);

  // Fetch Department Holdings from backend
  useEffect(() => {
    if (activeTab === 'Department Holdings' && !deptHoldingsData) {
      getDepartmentHoldings()
        .then((res) => {
          setDeptHoldingsData(res);
        })
        .catch((err) => {
          console.error('Failed to fetch department holdings:', err);
        });
    }
  }, [activeTab, deptHoldingsData]);

  // Fetch Asset Valuation from backend
  useEffect(() => {
    let cancelled = false;
    getAssetValuation(assetDeptFilter)
      .then((res) => {
        if (!cancelled) setAssetValuationData(res);
      })
      .catch((err) => {
        console.error('Failed to fetch asset valuation:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [assetDeptFilter]);

  // Fetch Category Distribution from backend (exact database counts, no streaming fluctuation)
  useEffect(() => {
    let cancelled = false;
    if (activeTab === 'Books by Category' || !categoryDistData) {
      getCategoryDistribution()
        .then((res) => {
          if (!cancelled) setCategoryDistData(res);
        })
        .catch((err) => {
          console.error('Failed to fetch category distribution:', err);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  // Fetch Usage Report from backend for instant high-performance calculation
  useEffect(() => {
    if (activeTab !== 'Usage Report') return;
    let cancelled = false;
    getUsageReport({ start: usageFromDate, end: usageToDate })
      .then((res) => {
        if (!cancelled) setBackendUsageData(res);
      })
      .catch((err) => {
        console.error('Failed to fetch backend usage report:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, usageFromDate, usageToDate]);

  // Fetch Drilldown Books page
  useEffect(() => {
    if (activeTab !== 'Total Holdings') return;
    let cancelled = false;
    setIsDrilldownLoading(true);
    getReportsBooksPage({
      view: 'all',
      classification: selectedClassificationDrilldown,
      department: holdingsDeptFilter,
      search: debouncedDrilldownSearch.trim(),
      sort: drilldownSortCol,
      order: drilldownSortOrder,
      page: drilldownPage,
      pageSize: 10,
    })
      .then((res) => {
        if (!cancelled) {
          setDrilldownBooksPage(res.results);
          setDrilldownTotalCount(res.count);
          setIsDrilldownLoading(false);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch drilldown books:', err);
        if (!cancelled) setIsDrilldownLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeTab,
    selectedClassificationDrilldown,
    holdingsDeptFilter,
    debouncedDrilldownSearch,
    drilldownSortCol,
    drilldownSortOrder,
    drilldownPage,
  ]);

  // Fetch Available Books page
  useEffect(() => {
    if (activeTab !== 'Available Books') return;
    let cancelled = false;
    setIsAvailLoading(true);
    getReportsBooksPage({
      view: 'available',
      department: availDeptFilter,
      search: debouncedAvailSearch.trim(),
      sort: availSortCol,
      order: availSortOrder,
      page: availPage,
      pageSize: 10,
    })
      .then((res) => {
        if (!cancelled) {
          setAvailBooksPage(res.results);
          setAvailTotalCount(res.count);
          setIsAvailLoading(false);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch available books:', err);
        if (!cancelled) setIsAvailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, availDeptFilter, debouncedAvailSearch, availSortCol, availSortOrder, availPage]);

  // Reference book IDs and accession numbers to hide reference books from all tables
  const refBookIds = useMemo(() => new Set(books.filter((b) => b.libraryUseOnly).map((b) => b.id)), [books]);
  const refBookAccs = useMemo(
    () => new Set(books.filter((b) => b.libraryUseOnly).map((b) => b.accessionNumber)),
    [books],
  );

  // All college departments for department-wise filters
  const allCollegeDepartments = useMemo(() => {
    const fromBooks = books.map((b) => b.department).filter(Boolean) as string[];
    const fromMembers = members.map((m) => m.department).filter(Boolean) as string[];
    return Array.from(new Set([...BOOK_DEPARTMENTS, ...fromBooks, ...fromMembers]))
      .filter((d) => d && d !== '-' && d !== 'Others')
      .sort();
  }, [books, members]);

  // --- CATALOG VIEW DATA ---
  // Hide reference books (libraryUseOnly) from holdings
  const holdingsByClassification = useMemo(() => {
    if (holdingsData) {
      return holdingsData.byClassification.map((item) => ({
        ...item,
        departments: [] as string[],
        books: [] as Book[],
      }));
    }

    const nonRefBooks = books.filter((b) => b.status !== 'Retired' && !b.libraryUseOnly);
    const filteredByDept = holdingsDeptFilter
      ? nonRefBooks.filter((b) => b.department?.toLowerCase() === holdingsDeptFilter.toLowerCase())
      : nonRefBooks;

    const lostDamagedByBookId = new Map<string, number>();
    copies.forEach((c) => {
      if (
        (c.status === 'Lost' || c.status === 'Damaged' || c.status === 'Withdrawn') &&
        !refBookIds.has(c.bookId) &&
        !refBookAccs.has(c.accessionNumber)
      ) {
        lostDamagedByBookId.set(c.bookId, (lostDamagedByBookId.get(c.bookId) ?? 0) + 1);
      }
    });

    return OFFICIAL_CLASSIFICATIONS.map((classification) => {
      const matching = filteredByDept.filter((b) => resolveBookClassification(b) === classification);

      let titles = matching.length;
      let totalCopies = matching.reduce((sum, b) => sum + b.totalCopies, 0);
      let availableCopies = matching.reduce((sum, b) => sum + b.availableCopies, 0);

      if (classification === 'Journals & Magazines' && !holdingsDeptFilter) {
        const publishedCount = journals.filter((j) => j.publishStatus === 'Published').length;
        titles += journals.length;
        totalCopies += journals.length;
        availableCopies += publishedCount;
      }

      const matchingBookIds = new Set(matching.map((b) => b.id));
      const matchingAccs = new Set(matching.map((b) => b.accessionNumber));
      const issuedCopies = loans.filter(
        (l) =>
          l.status === 'Active' &&
          (matchingBookIds.has(l.bookId) || matchingAccs.has(l.accessionNumber)),
      ).length;

      const lostDamagedCount = matching.reduce(
        (sum, b) => sum + (lostDamagedByBookId.get(b.id) ?? 0),
        0,
      );

      const totalValuation = matching.reduce((sum, b) => sum + (b.price ?? 0) * b.totalCopies, 0);
      const avgPrice = totalCopies > 0 ? Math.round(totalValuation / totalCopies) : 0;
      const utilizationRate = totalCopies > 0 ? ((issuedCopies / totalCopies) * 100).toFixed(1) : '0.0';

      const departments = Array.from(
        new Set(matching.map((b) => b.department).filter(Boolean)),
      ) as string[];

      const heldCopies = matching.reduce(
        (sum, b) => Math.max(0, sum + (b.totalCopies - b.availableCopies - issuedCopies - (lostDamagedByBookId.get(b.id) ?? 0))),
        0,
      );

      return {
        classification,
        titles,
        totalCopies,
        availableCopies,
        issuedCopies,
        heldCopies,
        lostDamagedCount,
        totalValuation,
        avgPrice,
        utilizationRate,
        departments,
        books: matching,
      };
    });
  }, [holdingsData, books, copies, loans, holdingsDeptFilter, refBookIds, refBookAccs, journals]);

  const classificationTotals = useMemo(() => {
    if (holdingsData) {
      return holdingsData.overall;
    }

    const titles = holdingsByClassification.reduce((sum, r) => sum + r.titles, 0);
    const totalCopies = holdingsByClassification.reduce((sum, r) => sum + r.totalCopies, 0);
    const availableCopies = holdingsByClassification.reduce((sum, r) => sum + r.availableCopies, 0);
    const issuedCopies = holdingsByClassification.reduce((sum, r) => sum + r.issuedCopies, 0);
    const heldCopies = holdingsByClassification.reduce((sum, r) => sum + (r.heldCopies ?? 0), 0);
    const lostDamagedCount = holdingsByClassification.reduce((sum, r) => sum + r.lostDamagedCount, 0);
    const totalValuation = holdingsByClassification.reduce((sum, r) => sum + r.totalValuation, 0);
    const avgPrice = totalCopies > 0 ? Math.round(totalValuation / totalCopies) : 0;
    const utilizationRate = totalCopies > 0 ? ((issuedCopies / totalCopies) * 100).toFixed(1) : '0.0';

    return {
      titles,
      totalCopies,
      availableCopies,
      issuedCopies,
      heldCopies,
      lostDamagedCount,
      totalValuation,
      avgPrice,
      utilizationRate,
    };
  }, [holdingsData, holdingsByClassification]);

  // Category distribution: prefer backend pre-aggregated data (exact DB totals, no streaming fluctuation)
  const categoryDistribution = useMemo(() => {
    if (categoryDistData && categoryDistData.length > 0) {
      return categoryDistData;
    }
    const nonRefBooks = books.filter((b) => b.status !== 'Retired' && !b.libraryUseOnly);
    const base = buildCategoryDistribution(nonRefBooks);
    return base.map((item) => {
      if (item.category === 'Journals and Magazines') {
        return { ...item, count: item.count + journals.length };
      }
      return item;
    });
  }, [categoryDistData, books, journals]);

  const categoryTotal = useMemo(
    () => categoryDistribution.reduce((sum, d) => sum + d.count, 0),
    [categoryDistribution],
  );

  // Department holdings: include academic departments and streams, exclude reference books
  const departmentHoldings = useMemo(() => {
    if (deptHoldingsData) {
      return deptHoldingsData;
    }

    const deptsFromBooks = Array.from(
      new Set(
        books
          .filter((b) => b.status !== 'Retired' && !b.libraryUseOnly && b.department)
          .map((b) => b.department!),
      ),
    ).sort();

    const streams = ['Science', 'Commerce', 'Arts', 'Journals and Magazines'];
    const allEntries = Array.from(new Set([...streams, ...deptsFromBooks]));

    return allEntries
      .map((d) => {
        const isStream = streams.includes(d);
        const matching = books.filter((b) => {
          if (b.status === 'Retired' || b.libraryUseOnly) return false;
          if (isStream) {
            return (
              b.category === d ||
              (b.department && b.department.toLowerCase().includes(d.toLowerCase())) ||
              (d === 'Science' &&
                ['Physics', 'Chemistry', 'Mathematics', 'Botany', 'Zoology'].includes(b.department ?? '')) ||
              (d === 'Arts' &&
                [
                  'History',
                  'Political Science',
                  'Odia',
                  'English',
                  'Philosophy',
                  'Sanskrit',
                  'Sociology',
                  'Education',
                ].includes(b.department ?? ''))
            );
          }
          return b.department?.toLowerCase() === d.toLowerCase();
        });
        const totalCopies = matching.reduce((sum, b) => sum + b.totalCopies, 0);
        const availableCopies = matching.reduce((sum, b) => sum + b.availableCopies, 0);
        const matchingBookIds = new Set(matching.map((b) => b.id));
        const matchingAccs = new Set(matching.map((b) => b.accessionNumber));
        const issuedCopies = loans.filter(
          (l) =>
            l.status === 'Active' &&
            (matchingBookIds.has(l.bookId) || matchingAccs.has(l.accessionNumber)),
        ).length;
        return {
          department: d,
          titles: matching.length,
          totalCopies,
          availableCopies,
          issuedCopies,
          heldCopies: Math.max(0, totalCopies - availableCopies - issuedCopies),
        };
      })
      .filter((r) => r.titles > 0);
  }, [deptHoldingsData, books, loans]);

  // Hide reference books from available books list
  const availableBooksList = useMemo(() => {
    if (availBooksPage.length > 0) return availBooksPage;
    return books.filter((b) => b.status !== 'Retired' && !b.libraryUseOnly && b.availableCopies > 0);
  }, [availBooksPage, books]);

  // Hide reference books from asset valuation, support department filtering
  const assetValuation = useMemo(() => {
    if (assetValuationData) {
      return assetValuationData.items;
    }

    const nonRefBooks = books.filter((b) => b.status !== 'Retired' && !b.libraryUseOnly);
    const filteredBooks = assetDeptFilter
      ? nonRefBooks.filter((b) => b.department?.toLowerCase() === assetDeptFilter.toLowerCase())
      : nonRefBooks;

    return BOOK_CATEGORIES.map((cat) => {
      const catBooks = filteredBooks.filter((b) => b.category === cat);
      const totalCopies = catBooks.reduce((sum, b) => sum + b.totalCopies, 0);
      const totalValue = catBooks.reduce((sum, b) => sum + (b.price ?? 0) * b.totalCopies, 0);
      const avgPrice = totalCopies > 0 ? Math.round(totalValue / totalCopies) : 0;
      return {
        category: cat,
        titles: catBooks.length,
        totalCopies,
        totalValue,
        avgPrice,
      };
    });
  }, [assetValuationData, books, assetDeptFilter]);

  const totalAssetValue = useMemo(
    () => (assetValuationData ? assetValuationData.totalAssetValue : assetValuation.reduce((sum, r) => sum + r.totalValue, 0)),
    [assetValuationData, assetValuation],
  );

  // Hide reference copies from lost / damaged / withdrawn, include Department column
  const lostDamagedWithdrawnCopies = useMemo(() => {
    const bookMap = new Map(books.map((b) => [b.accessionNumber, b]));
    const bookIdMap = new Map(books.map((b) => [b.id, b]));
    return copies
      .filter(
        (c) =>
          (c.status === 'Lost' || c.status === 'Damaged' || c.status === 'Withdrawn') &&
          !refBookIds.has(c.bookId) &&
          !refBookAccs.has(c.accessionNumber),
      )
      .map((c) => {
        const b = bookMap.get(c.accessionNumber) ?? bookIdMap.get(c.bookId);
        return {
          barcode: c.barcode,
          accessionNumber: c.accessionNumber,
          bookTitle: b?.title ?? 'Unknown Title',
          department: b?.department ?? '-',
          status: c.status,
          statusChangedDate: c.statusChangedDate ?? '-',
          reason: c.statusReason ?? '-',
        };
      });
  }, [copies, books, refBookIds, refBookAccs]);

  // --- ASSIGNMENT VIEW DATA ---
  // Hide loans on reference books if any
  const activeLoans = useMemo(
    () =>
      loans.filter(
        (l) =>
          l.status === 'Active' &&
          !refBookIds.has(l.bookId) &&
          !refBookAccs.has(l.accessionNumber),
      ),
    [loans, refBookIds, refBookAccs],
  );

  const overdueLoans = useMemo(
    () =>
      loans.filter(
        (l) =>
          l.status === 'Active' &&
          overdueDays(l.dueDate) > 0 &&
          !refBookIds.has(l.bookId) &&
          !refBookAccs.has(l.accessionNumber),
      ),
    [loans, refBookIds, refBookAccs],
  );

  const collectedFines = useMemo(() => {
    const memberMap = new Map(members.map((m) => [m.memberId, m]));
    const loanMap = new Map(loans.map((l) => [l.id, l]));
    return fines
      .filter((f) => f.status === 'Collected')
      .filter((f) => {
        const l = loanMap.get(f.loanId);
        if (l && (refBookIds.has(l.bookId) || refBookAccs.has(l.accessionNumber))) return false;
        return true;
      })
      .map((f) => {
        const mem = memberMap.get(f.memberId);
        const l = loanMap.get(f.loanId);
        return {
          ...f,
          memberName: mem?.name ?? f.memberName ?? f.memberId,
          department: mem?.department ?? '-',
          bookTitle: l?.bookTitle ?? f.bookTitle ?? '-',
        };
      });
  }, [fines, members, loans, refBookIds, refBookAccs]);

  const collectedTotal = useMemo(
    () => collectedFines.reduce((sum, f) => sum + f.amount, 0),
    [collectedFines],
  );

  const issueReturnSummary = useMemo(() => {
    const memberMap = new Map(members.map((m) => [m.memberId, m]));
    const nonRefLoans = loans.filter((l) => {
      if (refBookIds.has(l.bookId) || refBookAccs.has(l.accessionNumber)) return false;
      if (issueReturnDeptFilter) {
        const mem = memberMap.get(l.memberId);
        return mem && mem.department?.toLowerCase() === issueReturnDeptFilter.toLowerCase();
      }
      return true;
    });

    const issued = nonRefLoans.length;
    const returned = nonRefLoans.filter((l) => l.status === 'Returned').length;
    const renewed = nonRefLoans.filter((l) => l.renewalCount > 0).length;
    const active = nonRefLoans.filter((l) => l.status === 'Active').length;
    return { issued, returned, renewed, active };
  }, [loans, members, refBookIds, refBookAccs, issueReturnDeptFilter]);

  const dailyCirculationData = useMemo(() => {
    if (!dailyFromDate || !dailyToDate) return [];
    const start = dailyFromDate <= dailyToDate ? dailyFromDate : dailyToDate;
    const end = dailyFromDate <= dailyToDate ? dailyToDate : dailyFromDate;

    const startDate = parseISO(start);
    const endDate = parseISO(end);
    if (!isValid(startDate) || !isValid(endDate)) return [];

    const totalDays = differenceInCalendarDays(endDate, startDate);
    const maxDays = Math.min(Math.max(0, totalDays), 1825);

    const issueMap = new Map<string, number>();
    const returnMap = new Map<string, number>();
    const renewalMap = new Map<string, number>();
    const memberMap = new Map(members.map((m) => [m.memberId, m]));

    loans.forEach((loan) => {
      if (refBookIds.has(loan.bookId) || refBookAccs.has(loan.accessionNumber)) return;
      if (dailyDeptFilter) {
        const mem = memberMap.get(loan.memberId);
        if (!mem || mem.department?.toLowerCase() !== dailyDeptFilter.toLowerCase()) return;
      }

      const issueDay = loan.issueDate ? loan.issueDate.slice(0, 10) : '';
      if (issueDay >= start && issueDay <= end) {
        issueMap.set(issueDay, (issueMap.get(issueDay) ?? 0) + 1);
        if (loan.renewalCount > 0) {
          renewalMap.set(issueDay, (renewalMap.get(issueDay) ?? 0) + 1);
        }
      }
      if (loan.returnDate) {
        const returnDay = loan.returnDate.slice(0, 10);
        if (returnDay >= start && returnDay <= end) {
          returnMap.set(returnDay, (returnMap.get(returnDay) ?? 0) + 1);
        }
      }
    });

    const rows: {
      date: string;
      issued: number;
      returned: number;
      renewals: number;
      total: number;
    }[] = [];

    for (let i = 0; i <= maxDays; i += 1) {
      const dayISO = format(addDays(startDate, i), 'yyyy-MM-dd');
      const issued = issueMap.get(dayISO) ?? 0;
      const returned = returnMap.get(dayISO) ?? 0;
      const renewals = renewalMap.get(dayISO) ?? 0;
      rows.push({
        date: dayISO,
        issued,
        returned,
        renewals,
        total: issued + returned,
      });
    }

    rows.sort((a, b) => {
      return dailySortOrder === 'asc'
        ? a.date.localeCompare(b.date)
        : b.date.localeCompare(a.date);
    });

    return rows;
  }, [loans, members, dailyFromDate, dailyToDate, dailySortOrder, refBookIds, refBookAccs, dailyDeptFilter]);

  const dailyTotals = useMemo(() => {
    return dailyCirculationData.reduce(
      (acc, r) => ({
        issued: acc.issued + r.issued,
        returned: acc.returned + r.returned,
        renewals: acc.renewals + r.renewals,
        total: acc.total + r.total,
      }),
      { issued: 0, returned: 0, renewals: 0, total: 0 },
    );
  }, [dailyCirculationData]);

  const categoryUsage = useMemo(() => {
    const bookMap = new Map(books.map((b) => [b.id, b]));
    const bookAccMap = new Map(books.map((b) => [b.accessionNumber, b]));

    const counts: Record<'Science' | 'Commerce' | 'Arts' | 'Journals', number> = {
      Science: 0,
      Commerce: 0,
      Arts: 0,
      Journals: 0,
    };

    loans.forEach((loan) => {
      if (refBookIds.has(loan.bookId) || refBookAccs.has(loan.accessionNumber)) return;
      const book = bookMap.get(loan.bookId) ?? bookAccMap.get(loan.accessionNumber);
      if (book) {
        const cls = resolveBookClassification(book);
        if (cls === 'Science') counts.Science += 1;
        else if (cls === 'Commerce') counts.Commerce += 1;
        else if (cls === 'Arts') counts.Arts += 1;
        else if (
          cls === 'Journals & Magazines' ||
          book.category === 'Journals and Magazines' ||
          book.classification === 'Journals'
        ) {
          counts.Journals += 1;
        } else {
          counts.Science += 1;
        }
      } else {
        const mem = members.find((m) => m.memberId === loan.memberId);
        const dept = (mem?.department ?? '').toLowerCase();
        if (dept.includes('commerce')) counts.Commerce += 1;
        else if (dept.includes('art') || dept.includes('history') || dept.includes('polity')) counts.Arts += 1;
        else counts.Science += 1;
      }
    });

    return (['Science', 'Commerce', 'Arts', 'Journals'] as const).map((cat) => ({
      category: cat,
      department: cat,
      loans: counts[cat],
    }));
  }, [loans, books, members, refBookIds, refBookAccs]);

  const monthly12 = useMemo(() => {
    const nonRefLoans = loans.filter(
      (l) => !refBookIds.has(l.bookId) && !refBookAccs.has(l.accessionNumber),
    );
    return buildMonthlyCirculation(nonRefLoans, 12);
  }, [loans, refBookIds, refBookAccs]);

  // Hide reference books from usage statistics; prefer backend aggregated report when loaded
  const usageStats = useMemo(() => {
    if (backendUsageData) {
      return backendUsageData;
    }

    const from = usageFromDate || todayISO();
    const to = usageToDate || todayISO();
    const start = from <= to ? from : to;
    const end = from <= to ? to : from;

    const issueCounts = new Map<string, number>();
    let totalIssuesInWindow = 0;

    loans.forEach((loan) => {
      if (refBookIds.has(loan.bookId) || refBookAccs.has(loan.accessionNumber)) return;
      const issueDay = loan.issueDate ? loan.issueDate.slice(0, 10) : '';
      if (issueDay >= start && issueDay <= end) {
        totalIssuesInWindow += 1;
        issueCounts.set(loan.bookId, (issueCounts.get(loan.bookId) ?? 0) + 1);
      }
    });

    const activeBooks = books.filter((b) => b.status !== 'Retired' && !b.libraryUseOnly);

    const mappedBooks = activeBooks.map((b) => ({
      bookId: b.id,
      accessionNumber: b.accessionNumber,
      title: b.title,
      author: b.author,
      category: b.category,
      department: b.department ?? '-',
      shelfLocation: b.shelfLocation,
      totalCopies: b.totalCopies,
      availableCopies: b.availableCopies,
      issueCount: issueCounts.get(b.id) ?? 0,
    }));

    // Most-issued: descending by issueCount, ties broken by title
    const mostIssued = [...mappedBooks].sort((a, b) => b.issueCount - a.issueCount || a.title.localeCompare(b.title));

    // Least-issued: ascending by issueCount, ties broken by title
    const leastIssued = [...mappedBooks].sort((a, b) => a.issueCount - b.issueCount || a.title.localeCompare(b.title));

    const circulatingCount = mappedBooks.filter((b) => b.issueCount > 0).length;
    const zeroCirculationCount = mappedBooks.filter((b) => b.issueCount === 0).length;

    return {
      start,
      end,
      totalTitles: activeBooks.length,
      circulatingCount,
      zeroCirculationCount,
      totalIssuesInWindow,
      mostIssued,
      leastIssued,
    };
  }, [backendUsageData, books, loans, usageFromDate, usageToDate, refBookIds, refBookAccs]);

  function memberInfo(memberId: string) {
    const m = members.find((mem) => mem.memberId === memberId);
    return {
      name: m?.name ?? memberId,
      roll: m?.rollNumber ?? '-',
      department: m?.department ?? '-',
    };
  }

  function handleExportPdf() {
    switch (activeTab) {
      case 'Total Holdings':
        exportToPdf({
          title: `Library Holdings by Classification (Official Scheme)${holdingsDeptFilter ? ` — ${holdingsDeptFilter} Department` : ''}`,
          filename: 'holdings-by-classification',
          dateRange: 'All Records',
          columns: [
            'Classification',
            'Unique Titles',
            'Total Copies',
            'Available on Shelf',
            'Currently Issued',
            'Reserved / On Hold',
            'Lost / Damaged',
            'Total Valuation',
            'Avg Price',
            'Circulation %',
          ],
          rows: [
            ...holdingsByClassification.map((r) => [
              r.classification,
              r.titles,
              r.totalCopies,
              r.availableCopies,
              r.issuedCopies,
              r.heldCopies ?? 0,
              r.lostDamagedCount,
              formatCurrency(r.totalValuation),
              formatCurrency(r.avgPrice),
              `${r.utilizationRate}%`,
            ]),
            [
              'Total/Overall',
              classificationTotals.titles,
              classificationTotals.totalCopies,
              classificationTotals.availableCopies,
              classificationTotals.issuedCopies,
              classificationTotals.heldCopies ?? 0,
              classificationTotals.lostDamagedCount,
              formatCurrency(classificationTotals.totalValuation),
              formatCurrency(classificationTotals.avgPrice),
              `${classificationTotals.utilizationRate}%`,
            ],
          ],
        });
        break;
      case 'Books by Category':
        exportToPdf({
          title: 'Books by Category Distribution',
          filename: 'books-by-category',
          dateRange: 'All Records',
          columns: ['Category', 'Active Titles', 'Percentage'],
          rows: categoryDistribution.map((d) => [
            d.category,
            d.count,
            `${categoryTotal > 0 ? ((d.count / categoryTotal) * 100).toFixed(1) : '0.0'}%`,
          ]),
        });
        break;
      case 'Department Holdings':
        exportToPdf({
          title: 'Department Holdings Report',
          filename: 'department-holdings',
          dateRange: 'All Records',
          columns: ['Department', 'Titles', 'Total Copies', 'Available Copies', 'Issued Copies'],
          rows: departmentHoldings.map((r) => [
            r.department,
            r.titles,
            r.totalCopies,
            r.availableCopies,
            r.issuedCopies,
          ]),
        });
        break;
      case 'Available Books':
        exportToPdf({
          title: 'Available Books Catalogue',
          filename: 'available-books',
          dateRange: 'All Records',
          columns: ['Accession No.', 'Title', 'Author', 'Category', 'Department', 'Shelf Location', 'Available Copies'],
          rows: availableBooksList.map((b) => [
            b.accessionNumber,
            b.title,
            b.author,
            b.category,
            b.department ?? '-',
            b.shelfLocation,
            b.availableCopies,
          ]),
        });
        break;
      case 'Asset Valuation':
        exportToPdf({
          title: `Library Asset Valuation Report${assetDeptFilter ? ` (${assetDeptFilter} Department)` : ''}`,
          filename: 'asset-valuation',
          dateRange: 'All Records',
          columns: ['Category', 'Titles', 'Total Copies', 'Avg Price', 'Total Asset Value'],
          rows: assetValuation.map((r) => [
            r.category,
            r.titles,
            r.totalCopies,
            formatCurrency(r.avgPrice),
            formatCurrency(r.totalValue),
          ]),
        });
        break;
      case 'Lost / Damaged / Withdrawn':
        exportToPdf({
          title: `Lost, Damaged & Withdrawn Copies Report (${lostDamagedWithdrawnCopies.length} items)`,
          filename: 'lost-damaged-withdrawn-copies',
          dateRange: 'All Records',
          columns: [
            'Barcode',
            'Accession No.',
            'Book Title',
            'Department',
            'Status',
            'Status Changed Date',
            'Reason / Remarks',
          ],
          rows: lostDamagedWithdrawnCopies.map((c) => [
            c.barcode,
            c.accessionNumber,
            c.bookTitle,
            c.department,
            c.status,
            c.statusChangedDate !== '-' ? formatDate(c.statusChangedDate) : '-',
            c.reason,
          ]),
        });
        break;
      case 'E-Journals & Publications':
        exportToPdf({
          title: `E-Journals & Publications Directory (${journals.length} items)`,
          filename: 'e-journals-publications',
          dateRange: 'All Records',
          columns: ['Title', 'Author / Publisher', 'Classification', 'Status', 'Uploaded Date', 'Views', 'Downloads'],
          rows: journals.map((j) => [
            j.title,
            j.author,
            j.classification || 'Journals',
            j.publishStatus,
            j.uploadedAt ? formatDate(j.uploadedAt) : '-',
            j.viewCount ?? 0,
            j.downloadCount ?? 0,
          ]),
        });
        break;
      case 'Issue & Return Summary':
        exportToPdf({
          title: `Issue & Return Summary Report${issueReturnDeptFilter ? ` — ${issueReturnDeptFilter} Department` : ''}`,
          filename: 'issue-return-summary',
          dateRange: 'All Time',
          columns: ['Metric', 'Count'],
          rows: [
            ['Total Books Issued', issueReturnSummary.issued],
            ['Total Books Returned', issueReturnSummary.returned],
            ['Currently Active Loans', issueReturnSummary.active],
            ['Loans Renewed', issueReturnSummary.renewed],
          ],
        });
        break;
      case 'Daily Circulation':
        exportToPdf({
          title: `Daily Circulation Log (${formatDate(dailyFromDate)} — ${formatDate(dailyToDate)})${dailyDeptFilter ? ` · ${dailyDeptFilter} Department` : ''}`,
          filename: `daily-circulation-${dailyFromDate}-to-${dailyToDate}`,
          dateRange: `${formatDate(dailyFromDate)} — ${formatDate(dailyToDate)}`,
          columns: ['Date', 'Books Issued', 'Books Returned', 'Renewals', 'Total Transactions'],
          rows: dailyCirculationData.map((d) => [
            formatDate(d.date),
            d.issued,
            d.returned,
            d.renewals,
            d.total,
          ]),
        });
        break;
      case 'Usage Report':
        exportToPdf({
          title: `Library Collection Usage Report (${formatDate(usageStats.start)} — ${formatDate(usageStats.end)})`,
          filename: `usage-report-${usageFromDate}-to-${usageToDate}`,
          dateRange: `${formatDate(usageStats.start)} — ${formatDate(usageStats.end)}`,
          columns: ['Rank', 'Accession No.', 'Book Title', 'Author', 'Category', 'Department', 'Total Copies', 'Times Issued'],
          rows: usageStats.mostIssued.map((b, idx) => [
            `#${idx + 1}`,
            b.accessionNumber,
            b.title,
            b.author,
            b.category,
            b.department,
            b.totalCopies,
            b.issueCount,
          ]),
        });
        break;
      case 'Currently Assigned Books':
        exportToPdf({
          title: `Currently Assigned Books Report (${activeLoans.length} active loans)`,
          filename: 'assigned-books',
          dateRange: 'Active Loans',
          columns: ['Member Name', 'Roll No.', 'Department', 'Book Title', 'Accession No.', 'Issued Date', 'Due Date'],
          rows: activeLoans.map((l) => {
            const info = memberInfo(l.memberId);
            return [
              info.name,
              info.roll,
              info.department,
              l.bookTitle,
              l.accessionNumber,
              formatDate(l.issueDate),
              formatDate(l.dueDate),
            ];
          }),
        });
        break;
      case 'Overdue Books':
        exportToPdf({
          title: `Overdue Books & Fines Report (${overdueLoans.length} loans)`,
          filename: 'overdue-books',
          dateRange: 'Active Overdue Loans',
          columns: ['Member Name', 'Roll No.', 'Department', 'Book Title', 'Accession No.', 'Due Date', 'Days Overdue'],
          rows: overdueLoans.map((l) => {
            const info = memberInfo(l.memberId);
            return [
              info.name,
              info.roll,
              info.department,
              l.bookTitle,
              l.accessionNumber,
              formatDate(l.dueDate),
              `${overdueDays(l.dueDate)} days`,
            ];
          }),
        });
        break;
      case 'Category-wise Usage':
        exportToPdf({
          title: 'Category-wise Student Library Usage Report',
          filename: 'category-usage',
          dateRange: 'All Time',
          columns: ['Stream / Category', 'Books Borrowed'],
          rows: categoryUsage.map((d) => [d.category, d.loans]),
        });
        break;
      case 'Fine Collection':
        exportToPdf({
          title: `Fine Collection Report — Total ${formatCurrency(collectedTotal)}`,
          filename: 'fine-collection',
          dateRange: 'Collected Fines',
          columns: ['Member', 'Department', 'Book Title', 'Amount', 'Collected Date'],
          rows: collectedFines.map((f) => [
            f.memberName,
            f.department,
            f.bookTitle,
            formatCurrency(f.amount),
            formatDate(f.collectedDate),
          ]),
        });
        break;
      case 'Circulation Trends':
      default:
        exportToPdf({
          title: 'Monthly Circulation Trends (Last 12 Months)',
          filename: 'circulation-trends',
          dateRange: 'Last 12 Months',
          columns: ['Month', 'Books Issued', 'Books Returned', 'Renewals', 'Total Transactions'],
          rows: monthly12.map((m) => [m.month, m.issued, m.returned, m.renewals, m.issued + m.returned]),
        });
        break;
    }
  }

  function handlePrint() {
    window.print();
  }

  function handleExportExcel() {
    switch (activeTab) {
      case 'Total Holdings':
        exportToExcel(
          'holdings-by-classification',
          [
            { header: 'Classification', accessor: (r: (typeof holdingsByClassification)[number]) => r.classification },
            { header: 'Unique Titles', accessor: (r) => r.titles },
            { header: 'Total Physical Copies', accessor: (r) => r.totalCopies },
            { header: 'Available on Shelf', accessor: (r) => r.availableCopies },
            { header: 'Currently Issued', accessor: (r) => r.issuedCopies },
            { header: 'Reserved / On Hold', accessor: (r) => r.heldCopies ?? 0 },
            { header: 'Lost / Damaged / Withdrawn', accessor: (r) => r.lostDamagedCount },
            { header: 'Total Valuation (INR)', accessor: (r) => r.totalValuation },
            { header: 'Average Price (INR)', accessor: (r) => r.avgPrice },
            { header: 'Utilization Rate (%)', accessor: (r) => `${r.utilizationRate}%` },
            { header: 'Departments Covered', accessor: (r) => r.departments.join(', ') || '-' },
          ],
          holdingsByClassification,
        );
        break;
      case 'Books by Category':
        exportToExcel(
          'books-by-category',
          [
            { header: 'Category', accessor: (d: (typeof categoryDistribution)[number]) => d.category },
            { header: 'Active Titles', accessor: (d) => d.count },
            {
              header: 'Percentage',
              accessor: (d) => `${categoryTotal > 0 ? ((d.count / categoryTotal) * 100).toFixed(1) : '0.0'}%`,
            },
          ],
          categoryDistribution,
        );
        break;
      case 'Department Holdings':
        exportToExcel(
          'department-holdings',
          [
            { header: 'Department', accessor: (r: (typeof departmentHoldings)[number]) => r.department },
            { header: 'Titles', accessor: (r) => r.titles },
            { header: 'Total Copies', accessor: (r) => r.totalCopies },
            { header: 'Available Copies', accessor: (r) => r.availableCopies },
            { header: 'Issued Copies', accessor: (r) => r.issuedCopies },
          ],
          departmentHoldings,
        );
        break;
      case 'Available Books':
        exportToExcel(
          'available-books',
          [
            { header: 'Accession No.', accessor: (b) => b.accessionNumber },
            { header: 'Title', accessor: (b) => b.title },
            { header: 'Author', accessor: (b) => b.author },
            { header: 'Category', accessor: (b) => b.category },
            { header: 'Department', accessor: (b) => b.department ?? '-' },
            { header: 'Shelf', accessor: (b) => b.shelfLocation },
            { header: 'Available', accessor: (b) => b.availableCopies },
          ],
          availableBooksList,
        );
        break;
      case 'Asset Valuation':
        exportToExcel(
          'asset-valuation',
          [
            { header: 'Category', accessor: (r) => r.category },
            { header: 'Titles', accessor: (r) => r.titles },
            { header: 'Total Copies', accessor: (r) => r.totalCopies },
            { header: 'Average Price', accessor: (r) => r.avgPrice },
            { header: 'Total Value', accessor: (r) => r.totalValue },
          ],
          assetValuation,
        );
        break;
      case 'Lost / Damaged / Withdrawn':
        exportToExcel(
          'lost-damaged-withdrawn-copies',
          [
            { header: 'Barcode', accessor: (r: (typeof lostDamagedWithdrawnCopies)[number]) => r.barcode },
            { header: 'Accession No.', accessor: (r) => r.accessionNumber },
            { header: 'Book Title', accessor: (r) => r.bookTitle },
            { header: 'Department', accessor: (r) => r.department },
            { header: 'Status', accessor: (r) => r.status },
            {
              header: 'Status Changed Date',
              accessor: (r) => (r.statusChangedDate !== '-' ? formatDate(r.statusChangedDate) : '-'),
            },
            { header: 'Reason / Remarks', accessor: (r) => r.reason },
          ],
          lostDamagedWithdrawnCopies,
        );
        break;
      case 'E-Journals & Publications':
        exportToExcel(
          'e-journals-publications',
          [
            { header: 'Title', accessor: (j: (typeof journals)[number]) => j.title },
            { header: 'Author / Publisher', accessor: (j) => j.author },
            { header: 'Classification', accessor: (j) => j.classification || 'Journals' },
            { header: 'Status', accessor: (j) => j.publishStatus },
            { header: 'Uploaded Date', accessor: (j) => (j.uploadedAt ? formatDate(j.uploadedAt) : '-') },
            { header: 'Views', accessor: (j) => j.viewCount ?? 0 },
            { header: 'Downloads', accessor: (j) => j.downloadCount ?? 0 },
          ],
          journals,
        );
        break;
      case 'Issue & Return Summary':
        exportToExcel(
          'issue-return-summary',
          [
            { header: 'Metric', accessor: (r: { metric: string; count: number }) => r.metric },
            { header: 'Count', accessor: (r) => r.count },
          ],
          [
            { metric: 'Total Books Issued', count: issueReturnSummary.issued },
            { metric: 'Total Books Returned', count: issueReturnSummary.returned },
            { metric: 'Currently Active Loans', count: issueReturnSummary.active },
            { metric: 'Loans Renewed', count: issueReturnSummary.renewed },
          ],
        );
        break;
      case 'Daily Circulation':
        exportToExcel(
          `daily-circulation-${dailyFromDate}-to-${dailyToDate}`,
          [
            { header: 'Date', accessor: (r: (typeof dailyCirculationData)[number]) => formatDate(r.date) },
            { header: 'Date (YYYY-MM-DD)', accessor: (r) => r.date },
            { header: 'Books Issued', accessor: (r) => r.issued },
            { header: 'Books Returned', accessor: (r) => r.returned },
            { header: 'Renewals', accessor: (r) => r.renewals },
            { header: 'Total Transactions', accessor: (r) => r.total },
          ],
          dailyCirculationData,
        );
        break;
      case 'Usage Report':
        exportToExcel(
          `usage-report-${usageFromDate}-to-${usageToDate}`,
          [
            { header: 'Accession No.', accessor: (b: (typeof usageStats.mostIssued)[number]) => b.accessionNumber },
            { header: 'Book Title', accessor: (b) => b.title },
            { header: 'Author', accessor: (b) => b.author },
            { header: 'Category', accessor: (b) => b.category },
            { header: 'Department', accessor: (b) => b.department },
            { header: 'Shelf Location', accessor: (b) => b.shelfLocation },
            { header: 'Total Copies', accessor: (b) => b.totalCopies },
            { header: 'Available Copies', accessor: (b) => b.availableCopies },
            { header: 'Times Issued (In Period)', accessor: (b) => b.issueCount },
          ],
          usageStats.mostIssued,
        );
        break;
      case 'Currently Assigned Books':
        exportToExcel(
          'assigned-books',
          [
            { header: 'Member', accessor: (l) => memberInfo(l.memberId).name },
            { header: 'Roll No.', accessor: (l) => memberInfo(l.memberId).roll },
            { header: 'Department', accessor: (l) => memberInfo(l.memberId).department },
            { header: 'Book Title', accessor: (l) => l.bookTitle },
            { header: 'Accession No.', accessor: (l) => l.accessionNumber },
            { header: 'Issue Date', accessor: (l) => l.issueDate },
            { header: 'Due Date', accessor: (l) => l.dueDate },
          ],
          activeLoans,
        );
        break;
      case 'Overdue Books':
        exportToExcel(
          'overdue-books',
          [
            { header: 'Member', accessor: (l: (typeof overdueLoans)[number]) => memberInfo(l.memberId).name },
            { header: 'Roll No.', accessor: (l) => memberInfo(l.memberId).roll },
            { header: 'Department', accessor: (l) => memberInfo(l.memberId).department },
            { header: 'Book Title', accessor: (l) => l.bookTitle },
            { header: 'Accession No.', accessor: (l) => l.accessionNumber },
            { header: 'Due Date', accessor: (l) => l.dueDate },
            { header: 'Days Overdue', accessor: (l) => overdueDays(l.dueDate) },
          ],
          overdueLoans,
        );
        break;
      case 'Category-wise Usage':
        exportToExcel(
          'category-usage',
          [
            { header: 'Category', accessor: (d: (typeof categoryUsage)[number]) => d.category },
            { header: 'Books Borrowed', accessor: (d) => d.loans },
          ],
          categoryUsage,
        );
        break;
      case 'Fine Collection':
        exportToExcel(
          'fine-collection',
          [
            { header: 'Member', accessor: (f: (typeof collectedFines)[number]) => f.memberName },
            { header: 'Department', accessor: (f: (typeof collectedFines)[number]) => f.department },
            { header: 'Book Title', accessor: (f) => f.bookTitle },
            { header: 'Amount', accessor: (f) => f.amount },
            { header: 'Collected Date', accessor: (f) => f.collectedDate ?? '' },
          ],
          collectedFines,
        );
        break;
      default:
        exportToExcel(
          'circulation-summary',
          [
            { header: 'Month', accessor: (m: (typeof monthly12)[number]) => m.month },
            { header: 'Issued', accessor: (m) => m.issued },
            { header: 'Returned', accessor: (m) => m.returned },
            { header: 'Renewals', accessor: (m) => m.renewals },
          ],
          monthly12,
        );
    }
  }

  return (
    <div className="print-area">
      <div className="no-print">
        <PageHeader
          title="Reports"
          description="Compliance-ready reports for college administration."
          actions={
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleExportExcel}>
                <FileSpreadsheet className="size-4" /> Export Excel
              </Button>
              <Button variant="outline" onClick={handleExportPdf}>
                <FileDown className="size-4" /> Download PDF
              </Button>
              <Button variant="outline" onClick={handlePrint}>
                <Printer className="size-4" /> Print
              </Button>
            </div>
          }
        />
      </div>

      {/* TWO ROWS OF REPORT CATEGORIES */}
      <div className="no-print mb-6 space-y-3 rounded-xl border border-secondary-200 bg-white p-4 shadow-sm">
        {/* ROW 1: CATALOG VIEW */}
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="flex items-center gap-2 lg:w-44 shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-primary-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-primary-700">
              <BookOpen className="size-3.5" />
              Catalog View
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATALOG_TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors',
                  activeTab === tab
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'border border-secondary-200 bg-secondary-50/70 text-secondary-700 hover:bg-secondary-100 hover:text-ink',
                )}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-secondary-100" />

        {/* ROW 2: ASSIGNMENT VIEW */}
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="flex items-center gap-2 lg:w-44 shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-emerald-700">
              <Users className="size-3.5" />
              Assignment View
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ASSIGNMENT_TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors',
                  activeTab === tab
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'border border-secondary-200 bg-secondary-50/70 text-secondary-700 hover:bg-secondary-100 hover:text-ink',
                )}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Print-only letterhead */}
      <div className="hidden print:block print:mb-5">
        <div
          className="flex items-center gap-3 border-b-[3px] border-primary-700 bg-primary-50 px-3 py-2.5"
          style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
        >
          <img src={emblemUrl} alt="" className="h-14 w-auto shrink-0" />
          <div className="flex-1">
            <p className="text-lg font-bold text-primary-800">{COLLEGE.name}</p>
            <p className="text-xs text-secondary-600">{COLLEGE.location}</p>
          </div>
          <div className="text-right text-xs text-secondary-600">
            <p className="font-semibold uppercase tracking-wide text-primary-700">Official Report</p>
            <p>Generated: {format(new Date(), 'dd MMM yyyy, hh:mm a')}</p>
            {currentUser?.name && <p>By: {currentUser.name}</p>}
          </div>
        </div>
        <div className="h-[2px] bg-gold-500" />
        <h2 className="mt-3 border-l-4 border-gold-500 pl-2 text-base font-semibold text-primary-800">{activeTab}</h2>
        {activeTab === 'Daily Circulation' && (
          <p className="ml-2 pl-2 text-xs text-secondary-600">
            Date Range: {formatDate(dailyFromDate)} — {formatDate(dailyToDate)}
          </p>
        )}
        {activeTab === 'Usage Report' && (
          <p className="ml-2 pl-2 text-xs text-secondary-600">
            Date Range: {formatDate(usageStats.start)} — {formatDate(usageStats.end)}
          </p>
        )}
      </div>

      {/* --- CATALOG VIEW TAB CONTENTS --- */}
      {activeTab === 'Total Holdings' && (
        <div className="space-y-6">
          {/* Summary Stat Cards (reference copies excluded) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
            <div className="rounded-xl border border-secondary-100 bg-white p-3.5 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Unique Titles</p>
              <p className="mt-1 text-xl font-bold text-ink">{classificationTotals.titles}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-3.5 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Physical Copies</p>
              <p className="mt-1 text-xl font-bold text-primary-700">{classificationTotals.totalCopies}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-3.5 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Available on Shelf</p>
              <p className="mt-1 text-xl font-bold text-emerald-600">{classificationTotals.availableCopies}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-3.5 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Currently Issued</p>
              <p className="mt-1 text-xl font-bold text-blue-600">{classificationTotals.issuedCopies}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-3.5 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Reserved / On Hold</p>
              <p className="mt-1 text-xl font-bold text-amber-600">{classificationTotals.heldCopies ?? 0}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-3.5 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Total Asset Value</p>
              <p className="mt-1 text-xl font-bold text-ink">{formatCurrency(classificationTotals.totalValuation)}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-3.5 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Circulation Rate</p>
              <p className="mt-1 text-xl font-bold text-purple-600">{classificationTotals.utilizationRate}%</p>
            </div>
          </div>

          {/* Comprehensive Holdings by Classification Table (reference books hidden, filter enabled) */}
          <ChartCard
            title={`Library Holdings by Classification (Official Scheme)${holdingsDeptFilter ? ` — ${holdingsDeptFilter} Department` : ''}`}
            description="Comprehensive breakdown across streams: Science, Commerce, Arts, and Journals & Magazines."
          >
            <SimpleTable
              columns={[
                'Classification',
                'Unique Titles',
                'Total Copies',
                'Available on Shelf',
                'Currently Issued',
                'Reserved / On Hold',
                'Lost / Damaged',
                'Total Valuation',
                'Avg Price',
                'Circulation %',
              ]}
              rows={[
                ...holdingsByClassification.map((r) => [
                  r.classification,
                  r.titles,
                  r.totalCopies,
                  r.availableCopies,
                  r.issuedCopies,
                  r.heldCopies ?? 0,
                  r.lostDamagedCount,
                  formatCurrency(r.totalValuation),
                  formatCurrency(r.avgPrice),
                  `${r.utilizationRate}%`,
                ]),
                [
                  'Total/Overall',
                  classificationTotals.titles,
                  classificationTotals.totalCopies,
                  classificationTotals.availableCopies,
                  classificationTotals.issuedCopies,
                  classificationTotals.heldCopies ?? 0,
                  classificationTotals.lostDamagedCount,
                  formatCurrency(classificationTotals.totalValuation),
                  formatCurrency(classificationTotals.avgPrice),
                  `${classificationTotals.utilizationRate}%`,
                ],
              ]}
              showPagination={false}
              enableFilters={true}
              externalDepartment={{
                value: holdingsDeptFilter,
                onChange: setHoldingsDeptFilter,
                options: allCollegeDepartments,
              }}
            />
          </ChartCard>

          {/* Classification Title Explorer Drill-Down (reference books hidden) */}
          <ChartCard
            title="Title-Level Catalogue Explorer by Classification"
            description="Inspect individual books, shelf locations, and copies assigned to each classification (10 titles per page)."
            actions={
              <div className="no-print flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClassificationDrilldown('All');
                    setDrilldownPage(1);
                  }}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    selectedClassificationDrilldown === 'All'
                      ? 'bg-primary-600 text-white shadow-2xs'
                      : 'border border-secondary-200 bg-secondary-50 text-secondary-700 hover:bg-secondary-100',
                  )}
                >
                  All ({classificationTotals.titles})
                </button>
                {OFFICIAL_CLASSIFICATIONS.map((c) => {
                  const item = holdingsByClassification.find((r) => r.classification === c);
                  const count = item ? item.titles : 0;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setSelectedClassificationDrilldown(c);
                        setDrilldownPage(1);
                      }}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                        selectedClassificationDrilldown === c
                          ? 'bg-primary-600 text-white shadow-2xs'
                          : 'border border-secondary-200 bg-secondary-50 text-secondary-700 hover:bg-secondary-100',
                      )}
                    >
                      {c} ({count})
                    </button>
                  );
                })}
              </div>
            }
          >
            <SimpleTable
              columns={[
                'Accession No.',
                'Book Title',
                'Author',
                'Classification',
                'Department',
                'Shelf Location',
                'Available / Total',
                'Price',
              ]}
              rows={drilldownBooksPage.map((b) => [
                b.accessionNumber,
                b.title,
                b.author,
                resolveBookClassification(b),
                b.department ?? '-',
                b.shelfLocation,
                `${b.availableCopies} / ${b.totalCopies}`,
                b.price ? formatCurrency(b.price) : '-',
              ])}
              serverPagination={{
                page: drilldownPage,
                totalCount: drilldownTotalCount,
                pageSize: 10,
                onPageChange: setDrilldownPage,
                isLoading: isDrilldownLoading,
              }}
              onSearchChange={(q) => {
                setDrilldownSearch(q);
                setDrilldownPage(1);
              }}
              defaultSortColumn={drilldownSortCol}
              defaultSortOrder={drilldownSortOrder}
              onSortChange={(col, order) => {
                setDrilldownSortCol(col);
                setDrilldownSortOrder(order);
                setDrilldownPage(1);
              }}
            />
          </ChartCard>
        </div>
      )}

      {activeTab === 'Books by Category' && (
        <div className="space-y-6">
          <ChartCard
            title="Books Distribution by Category"
            description="Active titles across all four streams, by category."
          >
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-5 lg:gap-8">
              <div className="rounded-2xl bg-gradient-to-br from-secondary-50 to-white p-4 lg:col-span-2">
                <CategoryDistributionChart data={categoryDistribution} />
              </div>
              <div className="space-y-3 lg:col-span-3">
                {categoryDistribution.map((d) => {
                  const pct = categoryTotal > 0 ? (d.count / categoryTotal) * 100 : 0;
                  const color = CATEGORY_CHART_COLORS[d.category as keyof typeof CATEGORY_CHART_COLORS] ?? '#64748b';
                  return (
                    <div
                      key={d.category}
                      className="flex items-center gap-3 rounded-xl border border-secondary-100 bg-secondary-50/50 p-3"
                    >
                      <span
                        className="size-3 shrink-0 rounded-full"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-sm font-medium text-ink">
                          <span className="truncate">{d.category}</span>
                          <span className="shrink-0 text-secondary-500">{d.count} titles</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary-200">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: color }}
                          />
                        </div>
                      </div>
                      <span className="w-12 shrink-0 text-right text-xs font-semibold text-secondary-500">
                        {pct.toFixed(1)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </ChartCard>

          <ChartCard
            title="Category Holdings Summary"
            description="Detailed breakdown of titles and proportions by category."
          >
            <SimpleTable
              columns={['Category', 'Titles Count', 'Percentage of Total']}
              rows={categoryDistribution.map((d) => [
                d.category,
                d.count,
                `${categoryTotal > 0 ? ((d.count / categoryTotal) * 100).toFixed(1) : '0.0'}%`,
              ])}
              showPagination={false}
            />
          </ChartCard>
        </div>
      )}

      {activeTab === 'Department Holdings' && (
        <ChartCard title="Holdings by Stream & Department">
          <SimpleTable
            columns={['Stream / Department', 'Titles', 'Total Copies', 'Available Copies', 'Issued Copies', 'Reserved / Held']}
            rows={departmentHoldings.map((r) => [
              r.department,
              r.titles,
              r.totalCopies,
              r.availableCopies,
              r.issuedCopies,
              r.heldCopies ?? 0,
            ])}
          />
        </ChartCard>
      )}

      {activeTab === 'Available Books' && (
        <ChartCard title={`Available Books on Shelf (${availTotalCount} titles available)`}>
          <SimpleTable
            columns={['Accession No.', 'Title', 'Author', 'Category', 'Department', 'Shelf Location', 'Available Copies']}
            rows={availBooksPage.map((b) => [
              b.accessionNumber,
              b.title,
              b.author,
              b.category,
              b.department ?? '-',
              b.shelfLocation,
              b.availableCopies,
            ])}
            serverPagination={{
              page: availPage,
              totalCount: availTotalCount,
              pageSize: 10,
              onPageChange: setAvailPage,
              isLoading: isAvailLoading,
            }}
            onSearchChange={(q) => {
              setAvailSearch(q);
              setAvailPage(1);
            }}
            defaultSortColumn={availSortCol}
            defaultSortOrder={availSortOrder}
            onSortChange={(col, order) => {
              setAvailSortCol(col);
              setAvailSortOrder(order);
              setAvailPage(1);
            }}
            externalDepartment={{
              value: availDeptFilter,
              onChange: (dept) => {
                setAvailDeptFilter(dept);
                setAvailPage(1);
              },
              options: allCollegeDepartments,
            }}
          />
        </ChartCard>
      )}

      {activeTab === 'Asset Valuation' && (
        <ChartCard
          title={`Library Asset Valuation${assetDeptFilter ? ` (${assetDeptFilter} Department)` : ''} — Total ${formatCurrency(totalAssetValue)}`}
        >
          <SimpleTable
            columns={['Category', 'Titles', 'Total Copies', 'Avg Price', 'Total Asset Value']}
            rows={assetValuation.map((r) => [
              r.category,
              r.titles,
              r.totalCopies,
              formatCurrency(r.avgPrice),
              formatCurrency(r.totalValue),
            ])}
            showPagination={false}
            externalDepartment={{
              value: assetDeptFilter,
              onChange: setAssetDeptFilter,
              options: allCollegeDepartments,
            }}
          />
        </ChartCard>
      )}

      {activeTab === 'Lost / Damaged / Withdrawn' && (
        <ChartCard title={`Lost, Damaged & Withdrawn Copies (${lostDamagedWithdrawnCopies.length} items)`}>
          <SimpleTable
            columns={['Barcode', 'Accession No.', 'Book Title', 'Department', 'Status', 'Status Changed Date', 'Reason / Remarks']}
            rows={lostDamagedWithdrawnCopies.map((c) => [
              c.barcode,
              c.accessionNumber,
              c.bookTitle,
              c.department,
              c.status,
              c.statusChangedDate !== '-' ? formatDate(c.statusChangedDate) : '-',
              c.reason,
            ])}
          />
        </ChartCard>
      )}

      {activeTab === 'E-Journals & Publications' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-xl border border-secondary-200 bg-white p-4 shadow-2xs">
              <p className="text-xs font-semibold text-secondary-500 uppercase tracking-wide">Total E-Journals</p>
              <p className="mt-1 text-2xl font-bold text-ink">{journals.length}</p>
            </div>
            <div className="rounded-xl border border-secondary-200 bg-white p-4 shadow-2xs">
              <p className="text-xs font-semibold text-secondary-500 uppercase tracking-wide">Published</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {journals.filter((j) => j.publishStatus === 'Published').length}
              </p>
            </div>
            <div className="rounded-xl border border-secondary-200 bg-white p-4 shadow-2xs">
              <p className="text-xs font-semibold text-secondary-500 uppercase tracking-wide">Drafts</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">
                {journals.filter((j) => j.publishStatus === 'Draft').length}
              </p>
            </div>
            <div className="rounded-xl border border-secondary-200 bg-white p-4 shadow-2xs">
              <p className="text-xs font-semibold text-secondary-500 uppercase tracking-wide">Total Views</p>
              <p className="mt-1 text-2xl font-bold text-primary-600">
                {journals.reduce((sum, j) => sum + (j.viewCount ?? 0), 0)}
              </p>
            </div>
            <div className="rounded-xl border border-secondary-200 bg-white p-4 shadow-2xs">
              <p className="text-xs font-semibold text-secondary-500 uppercase tracking-wide">Total Downloads</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">
                {journals.reduce((sum, j) => sum + (j.downloadCount ?? 0), 0)}
              </p>
            </div>
          </div>

          <ChartCard
            title={`E-Journals & Publications Directory (${journals.length} items)`}
            description="Electronic journals, research papers, and periodicals repository."
          >
            <SimpleTable
              columns={[
                'Title',
                'Author / Publisher',
                'Classification',
                'Status',
                'Uploaded Date',
                'Views',
                'Downloads',
              ]}
              rows={journals.map((j) => [
                j.title,
                j.author,
                j.classification || 'Journals',
                j.publishStatus,
                j.uploadedAt ? formatDate(j.uploadedAt) : '-',
                j.viewCount ?? 0,
                j.downloadCount ?? 0,
              ])}
            />
          </ChartCard>
        </div>
      )}

      {/* --- ASSIGNMENT VIEW TAB CONTENTS --- */}
      {activeTab === 'Issue & Return Summary' && (
        <ChartCard
          title={`Issue & Return Summary (All Time)${issueReturnDeptFilter ? ` — ${issueReturnDeptFilter} Department` : ''}`}
        >
          <SimpleTable
            columns={['Metric', 'Count']}
            rows={[
              ['Total Books Issued', issueReturnSummary.issued],
              ['Total Books Returned', issueReturnSummary.returned],
              ['Currently Active Loans', issueReturnSummary.active],
              ['Loans Renewed', issueReturnSummary.renewed],
            ]}
            showPagination={false}
            externalDepartment={{
              value: issueReturnDeptFilter,
              onChange: setIssueReturnDeptFilter,
              options: allCollegeDepartments,
            }}
          />
        </ChartCard>
      )}

      {activeTab === 'Daily Circulation' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-secondary-200 bg-white p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2">
              <Calendar className="size-4 text-primary-600" />
              <span className="text-xs font-semibold text-ink">
                Active Date Range: <span className="font-bold text-primary-700">{formatDate(dailyFromDate)} — {formatDate(dailyToDate)}</span>
              </span>
              <span className="text-xs text-secondary-500">
                · Sorted: {dailySortOrder === 'desc' ? 'Newest First (Descending)' : 'Oldest First (Ascending)'}
              </span>
              {dailyDeptFilter && (
                <span className="text-xs font-semibold text-primary-600">
                  · Dept: {dailyDeptFilter}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-secondary-500 mr-1">Quick:</span>
              <button
                type="button"
                onClick={() => {
                  setDailyFromDate(addDaysISO(todayISO(), -7));
                  setDailyToDate(todayISO());
                }}
                className="rounded-md border border-secondary-200 bg-secondary-50 px-2.5 py-1 text-xs font-medium text-secondary-700 hover:bg-secondary-100 transition-colors"
              >
                Last 7 Days
              </button>
              <button
                type="button"
                onClick={() => {
                  setDailyFromDate(addDaysISO(todayISO(), -30));
                  setDailyToDate(todayISO());
                }}
                className="rounded-md border border-secondary-200 bg-secondary-50 px-2.5 py-1 text-xs font-medium text-secondary-700 hover:bg-secondary-100 transition-colors"
              >
                Last 30 Days
              </button>
              <button
                type="button"
                onClick={() => {
                  setDailyFromDate(addDaysISO(todayISO(), -90));
                  setDailyToDate(todayISO());
                }}
                className="rounded-md border border-secondary-200 bg-secondary-50 px-2.5 py-1 text-xs font-medium text-secondary-700 hover:bg-secondary-100 transition-colors"
              >
                Last 90 Days
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-secondary-100 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Books Issued</p>
              <p className="mt-1 text-xl font-bold text-ink">{dailyTotals.issued}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Books Returned</p>
              <p className="mt-1 text-xl font-bold text-ink">{dailyTotals.returned}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Renewals</p>
              <p className="mt-1 text-xl font-bold text-ink">{dailyTotals.renewals}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Total Transactions</p>
              <p className="mt-1 text-xl font-bold text-primary-700">{dailyTotals.total}</p>
            </div>
          </div>

          <ChartCard
            title={`Daily Circulation Log (${formatDate(dailyFromDate)} — ${formatDate(dailyToDate)})${dailyDeptFilter ? ` · ${dailyDeptFilter} Department` : ''} · ${dailySortOrder === 'desc' ? 'Newest to Oldest (Descending)' : 'Oldest to Newest (Ascending)'}`}
          >
            <SimpleTable
              columns={['Date', 'Books Issued', 'Books Returned', 'Renewals', 'Total Transactions']}
              rows={dailyCirculationData.map((d) => [
                formatDate(d.date),
                d.issued,
                d.returned,
                d.renewals,
                d.total,
              ])}
              dateConfig={{
                fromDate: dailyFromDate,
                toDate: dailyToDate,
                onApplyDateRange: (from, to) => {
                  setDailyFromDate(from);
                  setDailyToDate(to);
                },
                presets: [
                  { label: 'Last 7 Days', days: 7 },
                  { label: 'Last 30 Days', days: 30 },
                  { label: 'Last 90 Days', days: 90 },
                ],
              }}
              defaultSortColumn="Date"
              defaultSortOrder={dailySortOrder}
              onSortChange={(_col, order) => setDailySortOrder(order)}
              externalDepartment={{
                value: dailyDeptFilter,
                onChange: setDailyDeptFilter,
                options: allCollegeDepartments,
              }}
            />
          </ChartCard>
        </div>
      )}

      {activeTab === 'Usage Report' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-secondary-200 bg-white p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2">
              <Calendar className="size-4 text-primary-600" />
              <span className="text-xs font-semibold text-ink">
                Active Calendar Window: <span className="font-bold text-primary-700">{formatDate(usageStats.start)} — {formatDate(usageStats.end)}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-secondary-500 mr-1">Quick:</span>
              {USAGE_PRESET_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => {
                    setUsageFromDate(addDaysISO(todayISO(), -opt.days));
                    setUsageToDate(todayISO());
                  }}
                  className="rounded-md border border-secondary-200 bg-secondary-50 px-2.5 py-1 text-xs font-medium text-secondary-700 hover:bg-secondary-100 transition-colors"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-secondary-100 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Catalog Titles</p>
              <p className="mt-1 text-xl font-bold text-ink">{usageStats.totalTitles}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Total Issues in Window</p>
              <p className="mt-1 text-xl font-bold text-primary-700">{usageStats.totalIssuesInWindow}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Circulating Titles</p>
              <p className="mt-1 text-xl font-bold text-emerald-600">{usageStats.circulatingCount}</p>
            </div>
            <div className="rounded-xl border border-secondary-100 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-secondary-500">Zero Circulation</p>
              <p className="mt-1 text-xl font-bold text-amber-600">{usageStats.zeroCirculationCount}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <ChartCard
              title={`Most-Issued Titles (${formatDate(usageStats.start)} — ${formatDate(usageStats.end)})`}
              description="Top borrowed books ranked by issues during the selected date range."
            >
              <SimpleTable
                columns={['Rank', 'Accession No.', 'Book Title', 'Author', 'Category', 'Department', 'Total Copies', 'Times Issued']}
                rows={usageStats.mostIssued.map((b, idx) => [
                  `#${idx + 1}`,
                  b.accessionNumber,
                  b.title,
                  b.author,
                  b.category,
                  b.department,
                  b.totalCopies,
                  b.issueCount,
                ])}
                dateConfig={{
                  fromDate: usageFromDate,
                  toDate: usageToDate,
                  onApplyDateRange: (from, to) => {
                    setUsageFromDate(from);
                    setUsageToDate(to);
                  },
                  presets: USAGE_PRESET_OPTIONS.map((p) => ({ label: p.label, days: p.days })),
                }}
              />
            </ChartCard>

            <ChartCard
              title={`Least-Issued Titles (${formatDate(usageStats.start)} — ${formatDate(usageStats.end)})`}
              description="Books with lowest or zero circulation during the date range (useful for collection evaluation & weed-out decisions)."
            >
              <SimpleTable
                columns={['Accession No.', 'Book Title', 'Author', 'Category', 'Department', 'Shelf Location', 'Available Copies', 'Times Issued']}
                rows={usageStats.leastIssued.map((b) => [
                  b.accessionNumber,
                  b.title,
                  b.author,
                  b.category,
                  b.department,
                  b.shelfLocation,
                  b.availableCopies,
                  b.issueCount,
                ])}
                dateConfig={{
                  fromDate: usageFromDate,
                  toDate: usageToDate,
                  onApplyDateRange: (from, to) => {
                    setUsageFromDate(from);
                    setUsageToDate(to);
                  },
                  presets: USAGE_PRESET_OPTIONS.map((p) => ({ label: p.label, days: p.days })),
                }}
              />
            </ChartCard>
          </div>
        </div>
      )}

      {activeTab === 'Currently Assigned Books' && (
        <ChartCard title={`Currently Assigned Books (${activeLoans.length} active loans)`}>
          <SimpleTable
            columns={['Member Name', 'Roll No.', 'Department', 'Book Title', 'Accession No.', 'Issued Date', 'Due Date']}
            rows={activeLoans.map((l) => {
              const info = memberInfo(l.memberId);
              return [
                info.name,
                info.roll,
                info.department,
                l.bookTitle,
                l.accessionNumber,
                formatDate(l.issueDate),
                formatDate(l.dueDate),
              ];
            })}
          />
        </ChartCard>
      )}

      {activeTab === 'Overdue Books' && (
        <ChartCard title={`Overdue Books Report (${overdueLoans.length})`}>
          <SimpleTable
            columns={['Member Name', 'Roll No.', 'Department', 'Book Title', 'Accession No.', 'Due Date', 'Days Overdue']}
            rows={overdueLoans.map((l) => {
              const info = memberInfo(l.memberId);
              return [
                info.name,
                info.roll,
                info.department,
                l.bookTitle,
                l.accessionNumber,
                formatDate(l.dueDate),
                `${overdueDays(l.dueDate)} days`,
              ];
            })}
          />
        </ChartCard>
      )}

      {activeTab === 'Category-wise Usage' && (
        <div className="space-y-6">
          <ChartCard
            title="Category-wise Student Library Usage"
            description="Total books borrowed across Science, Commerce, Arts, and Journals."
          >
            <CategoryUsageChart data={categoryUsage} />
          </ChartCard>

          <ChartCard title="Category Usage Table">
            <SimpleTable
              columns={['Stream / Category', 'Books Borrowed']}
              rows={categoryUsage.map((d) => [d.category, d.loans])}
              showPagination={false}
            />
          </ChartCard>
        </div>
      )}

      {activeTab === 'Fine Collection' && (
        <ChartCard title={`Fine Collection Report — Total ${formatCurrency(collectedTotal)}`}>
          <SimpleTable
            columns={['Member', 'Department', 'Book Title', 'Amount', 'Collected Date']}
            rows={collectedFines.map((f) => [
              f.memberName,
              f.department,
              f.bookTitle,
              formatCurrency(f.amount),
              formatDate(f.collectedDate),
            ])}
          />
        </ChartCard>
      )}

      {activeTab === 'Circulation Trends' && (
        <div className="space-y-6">
          <ChartCard title="Circulation Trends (Last 12 Months)">
            <MonthlyCirculationChart data={monthly12} />
          </ChartCard>

          <ChartCard title="Monthly Circulation Summary">
            <SimpleTable
              columns={['Month', 'Books Issued', 'Books Returned', 'Renewals', 'Total Transactions']}
              rows={monthly12.map((m) => [m.month, m.issued, m.returned, m.renewals, m.issued + m.returned])}
            />
          </ChartCard>
        </div>
      )}
    </div>
  );
}

interface TableDateConfig {
  fromDate?: string;
  toDate?: string;
  onApplyDateRange?: (from: string, to: string) => void;
  presets?: { label: string; days: number }[];
}

interface ServerPaginationConfig {
  page: number;
  totalCount: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  isLoading?: boolean;
}

interface SimpleTableProps {
  columns: string[];
  rows: (string | number)[][];
  pageSize?: number;
  showPagination?: boolean;
  enableFilters?: boolean;
  dateConfig?: TableDateConfig;
  defaultSortColumn?: string;
  defaultSortOrder?: 'asc' | 'desc';
  onSortChange?: (column: string, order: 'asc' | 'desc') => void;
  externalDepartment?: {
    value: string;
    onChange: (dept: string) => void;
    options: string[];
  };
  serverPagination?: ServerPaginationConfig;
  onSearchChange?: (search: string) => void;
}

function extractDateISO(val: unknown): string | null {
  if (typeof val !== 'string' || !val.trim() || val === '-') return null;
  const str = val.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  const timestamp = Date.parse(str);
  if (!isNaN(timestamp)) {
    const d = new Date(timestamp);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  return null;
}

function compareCells(a: string | number, b: string | number, order: 'asc' | 'desc'): number {
  if (a === b) return 0;
  if (a === '-' || a === null || a === undefined) return 1;
  if (b === '-' || b === null || b === undefined) return -1;

  if (typeof a === 'number' && typeof b === 'number') {
    return order === 'asc' ? a - b : b - a;
  }

  const strA = String(a).trim();
  const strB = String(b).trim();

  // Strip ranking hashes like #1, currency like ₹450, commas, percentages
  const cleanA = strA.replace(/^[#]/, '').replace(/[₹$,%]/g, '').trim();
  const cleanB = strB.replace(/^[#]/, '').replace(/[₹$,%]/g, '').trim();
  const numA = Number(cleanA);
  const numB = Number(cleanB);
  if (!isNaN(numA) && !isNaN(numB) && cleanA !== '' && cleanB !== '') {
    return order === 'asc' ? numA - numB : numB - numA;
  }

  // Dates
  const dateA = extractDateISO(strA);
  const dateB = extractDateISO(strB);
  if (dateA && dateB) {
    return order === 'asc' ? dateA.localeCompare(dateB) : dateB.localeCompare(dateA);
  }

  // Strings
  const cmp = strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' });
  return order === 'asc' ? cmp : -cmp;
}

function SimpleTable({
  columns,
  rows,
  pageSize = 10,
  showPagination = true,
  enableFilters = true,
  dateConfig,
  defaultSortColumn,
  defaultSortOrder = 'asc',
  onSortChange,
  externalDepartment,
  serverPagination,
  onSearchChange,
}: SimpleTableProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Applied Filter states
  const [department, setDepartment] = useState(externalDepartment?.value ?? '');
  const [targetDateColName, setTargetDateColName] = useState('');
  const [fromDate, setFromDate] = useState(dateConfig?.fromDate ?? '');
  const [toDate, setToDate] = useState(dateConfig?.toDate ?? '');
  const [sortColumn, setSortColumn] = useState(defaultSortColumn ?? (columns[0] || ''));
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>(defaultSortOrder);

  // Column-specific filter values (mapping column name to filter string)
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});

  // Sync external dateConfig
  useEffect(() => {
    if (dateConfig?.fromDate !== undefined) setFromDate(dateConfig.fromDate);
  }, [dateConfig?.fromDate]);

  useEffect(() => {
    if (dateConfig?.toDate !== undefined) setToDate(dateConfig.toDate);
  }, [dateConfig?.toDate]);

  useEffect(() => {
    if (defaultSortColumn !== undefined) setSortColumn(defaultSortColumn);
  }, [defaultSortColumn]);

  useEffect(() => {
    if (defaultSortOrder !== undefined) setSortOrder(defaultSortOrder);
  }, [defaultSortOrder]);

  // Sync externalDepartment
  useEffect(() => {
    if (externalDepartment?.value !== undefined) {
      setDepartment(externalDepartment.value);
    }
  }, [externalDepartment?.value]);

  // Modal temporary states
  const [tempDepartment, setTempDepartment] = useState('');
  const [tempDateColName, setTempDateColName] = useState('');
  const [tempFromDate, setTempFromDate] = useState('');
  const [tempToDate, setTempToDate] = useState('');
  const [tempSortColumn, setTempSortColumn] = useState('');
  const [tempSortOrder, setTempSortOrder] = useState<'asc' | 'desc'>('asc');
  const [tempColumnFilters, setTempColumnFilters] = useState<Record<string, string>>({});

  // Detect column indices
  const deptColIdx = useMemo(() => columns.findIndex((c) => /department|stream/i.test(c)), [columns]);
  const dateColOptions = useMemo(() => columns.filter((c) => /date/i.test(c)), [columns]);

  useEffect(() => {
    if (!targetDateColName && dateColOptions.length > 0) {
      setTargetDateColName(dateColOptions[0]);
    }
  }, [dateColOptions, targetDateColName]);

  // Extract unique departments from row data and/or external options
  const uniqueDepts = useMemo(() => {
    const list: string[] = [];
    if (deptColIdx !== -1) {
      rows.forEach((r) => {
        const val = String(r[deptColIdx] ?? '').trim();
        if (val && val !== '-' && !list.includes(val)) list.push(val);
      });
    }
    if (externalDepartment?.options) {
      externalDepartment.options.forEach((opt) => {
        if (!list.includes(opt)) list.push(opt);
      });
    }
    return list.sort();
  }, [rows, deptColIdx, externalDepartment?.options]);

  // Build metadata for all other columns present in table (excluding Department and Date columns)
  const otherColumnMeta = useMemo(() => {
    return columns
      .map((col, idx) => {
        if (idx === deptColIdx) return null;
        if (/date/i.test(col)) return null;

        const distinctSet = new Set<string>();
        rows.forEach((r) => {
          const val = String(r[idx] ?? '').trim();
          if (val && val !== '-') distinctSet.add(val);
        });
        const distinct = Array.from(distinctSet).sort();

        return {
          column: col,
          colIdx: idx,
          isCategorical: distinct.length > 0 && distinct.length <= 40,
          options: distinct,
        };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);
  }, [columns, rows, deptColIdx]);

  function handleOpenFilterModal() {
    setTempDepartment(department);
    setTempColumnFilters({ ...columnFilters });
    setTempDateColName(targetDateColName || (dateColOptions[0] ?? ''));
    setTempFromDate(fromDate);
    setTempToDate(toDate);
    setTempSortColumn(sortColumn || (columns[0] ?? ''));
    setTempSortOrder(sortOrder);
    setIsFilterModalOpen(true);
  }

  function handleResetTempFilters() {
    setTempDepartment('');
    setTempColumnFilters({});
    setTempFromDate(dateConfig ? (dateConfig.fromDate ?? '') : '');
    setTempToDate(dateConfig ? (dateConfig.toDate ?? '') : '');
    setTempSortColumn(defaultSortColumn ?? (columns[0] || ''));
    setTempSortOrder(defaultSortOrder);
  }

  function handleApplyFilters() {
    setDepartment(tempDepartment);
    if (externalDepartment?.onChange && externalDepartment.value !== tempDepartment) {
      externalDepartment.onChange(tempDepartment);
    }
    setColumnFilters(tempColumnFilters);
    setTargetDateColName(tempDateColName);
    setFromDate(tempFromDate);
    setToDate(tempToDate);
    setSortColumn(tempSortColumn);
    setSortOrder(tempSortOrder);

    if (dateConfig?.onApplyDateRange) {
      dateConfig.onApplyDateRange(tempFromDate, tempToDate);
    }
    if (onSortChange && tempSortColumn) {
      onSortChange(tempSortColumn, tempSortOrder);
    }

    if (serverPagination) {
      serverPagination.onPageChange(1);
    } else {
      setCurrentPage(1);
    }
    setIsFilterModalOpen(false);
  }

  function handleResetAllFilters() {
    setSearchQuery('');
    setDepartment('');
    if (externalDepartment?.onChange) {
      externalDepartment.onChange('');
    }
    setColumnFilters({});
    setFromDate(dateConfig ? (dateConfig.fromDate ?? '') : '');
    setToDate(dateConfig ? (dateConfig.toDate ?? '') : '');
    setSortColumn(defaultSortColumn ?? (columns[0] || ''));
    setSortOrder(defaultSortOrder);

    if (dateConfig?.onApplyDateRange && dateConfig.fromDate && dateConfig.toDate) {
      dateConfig.onApplyDateRange(dateConfig.fromDate, dateConfig.toDate);
    }
    if (onSortChange && defaultSortColumn) {
      onSortChange(defaultSortColumn, defaultSortOrder);
    }
    if (serverPagination) {
      if (onSearchChange) onSearchChange('');
      serverPagination.onPageChange(1);
    } else {
      setCurrentPage(1);
    }
  }

  // Active filter count
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim()) count++;
    if (department) count++;
    count += Object.values(columnFilters).filter(Boolean).length;
    if (!dateConfig && (fromDate || toDate)) count++;
    if (sortColumn && sortColumn !== (defaultSortColumn ?? columns[0])) count++;
    if (sortOrder !== defaultSortOrder) count++;
    return count;
  }, [
    searchQuery,
    department,
    columnFilters,
    fromDate,
    toDate,
    dateConfig,
    sortColumn,
    sortOrder,
    defaultSortColumn,
    defaultSortOrder,
    columns,
  ]);

  const activeDateColIdx = useMemo(() => {
    if (!targetDateColName) return dateColOptions.length > 0 ? columns.indexOf(dateColOptions[0]) : -1;
    return columns.indexOf(targetDateColName);
  }, [columns, targetDateColName, dateColOptions]);

  // Filter rows
  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      // 1. Quick search across all cells
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches = row.some((cell) => String(cell ?? '').toLowerCase().includes(q));
        if (!matches) return false;
      }

      // 2. Department filter (when table row has a Department column)
      if (department && deptColIdx !== -1) {
        const rowDept = String(row[deptColIdx] ?? '').toLowerCase();
        if (!rowDept.includes(department.toLowerCase()) && rowDept !== department.toLowerCase()) {
          return false;
        }
      }

      // 3. Dynamic column-specific filters
      for (const [colName, filterVal] of Object.entries(columnFilters)) {
        if (!filterVal || !filterVal.trim()) continue;
        const colIdx = columns.indexOf(colName);
        if (colIdx === -1) continue;

        const cellStr = String(row[colIdx] ?? '').trim().toLowerCase();
        const targetVal = filterVal.trim().toLowerCase();

        const meta = otherColumnMeta.find((m) => m.column === colName);
        if (meta?.isCategorical) {
          if (cellStr !== targetVal) return false;
        } else {
          if (!cellStr.includes(targetVal)) return false;
        }
      }

      // 4. Row-level date filtering
      if (!dateConfig?.onApplyDateRange && (fromDate || toDate) && activeDateColIdx !== -1) {
        const cellDateISO = extractDateISO(row[activeDateColIdx]);
        if (cellDateISO) {
          if (fromDate && cellDateISO < fromDate) return false;
          if (toDate && cellDateISO > toDate) return false;
        }
      }

      return true;
    });
  }, [
    rows,
    searchQuery,
    department,
    deptColIdx,
    columnFilters,
    columns,
    otherColumnMeta,
    dateConfig,
    fromDate,
    toDate,
    activeDateColIdx,
  ]);

  // Sort rows
  const sortedRows = useMemo(() => {
    if (!sortColumn) return filteredRows;
    const colIdx = columns.indexOf(sortColumn);
    if (colIdx === -1) return filteredRows;

    return [...filteredRows].sort((rowA, rowB) => {
      return compareCells(rowA[colIdx], rowB[colIdx], sortOrder);
    });
  }, [filteredRows, sortColumn, sortOrder, columns]);

  function handleHeaderClick(col: string) {
    if (sortColumn === col) {
      const nextOrder = sortOrder === 'asc' ? 'desc' : 'asc';
      setSortOrder(nextOrder);
      if (onSortChange) onSortChange(col, nextOrder);
    } else {
      setSortColumn(col);
      setSortOrder('asc');
      if (onSortChange) onSortChange(col, 'asc');
    }
    if (serverPagination) {
      serverPagination.onPageChange(1);
    }
  }

  useEffect(() => {
    setCurrentPage(1);
  }, [rows, searchQuery, department, columnFilters, fromDate, toDate, sortColumn, sortOrder]);

  if (rows.length === 0 && !serverPagination) {
    return <p className="text-sm text-secondary-500">No data available for this report.</p>;
  }

  const isServerPaged = Boolean(serverPagination);
  const effectivePageSize = serverPagination?.pageSize ?? pageSize;
  const totalCount = isServerPaged ? serverPagination!.totalCount : sortedRows.length;
  const isPaginated = showPagination && (isServerPaged ? totalCount > effectivePageSize : sortedRows.length > effectivePageSize);
  const totalPages = Math.max(1, Math.ceil(totalCount / effectivePageSize));
  const safePage = isServerPaged
    ? Math.min(Math.max(1, serverPagination!.page), totalPages)
    : Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * effectivePageSize;
  const displayRows = isServerPaged
    ? rows
    : isPaginated
      ? sortedRows.slice(startIdx, startIdx + effectivePageSize)
      : sortedRows;
  const fromRow = totalCount === 0 ? 0 : startIdx + 1;
  const toRow = Math.min(totalCount, startIdx + effectivePageSize);

  function handleGoToPage(target: number) {
    if (isServerPaged) {
      serverPagination!.onPageChange(target);
    } else {
      setCurrentPage(target);
    }
  }

  const [jumpPageInput, setJumpPageInput] = useState(String(safePage));

  useEffect(() => {
    setJumpPageInput(String(safePage));
  }, [safePage]);

  function handleJumpSubmit() {
    const parsed = parseInt(jumpPageInput, 10);
    if (!isNaN(parsed)) {
      const valid = Math.min(Math.max(1, parsed), totalPages);
      handleGoToPage(valid);
      setJumpPageInput(String(valid));
    } else {
      setJumpPageInput(String(safePage));
    }
  }

  const showDateFilterSection = Boolean(dateConfig || dateColOptions.length > 0);
  const activePresets = dateConfig?.presets ?? [
    { label: 'Last 7 Days', days: 7 },
    { label: 'Last 30 Days', days: 30 },
    { label: 'Last 90 Days', days: 90 },
    { label: 'Last 1 Year', days: 365 },
  ];

  return (
    <div className="space-y-3">
      {/* Table Toolbar: Search, Active Filters and Filter & Sort Trigger */}
      {enableFilters && (
        <div className="no-print space-y-2.5 border-b border-secondary-100 pb-2.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            {/* Quick search input */}
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-secondary-400" />
              <input
                type="text"
                placeholder="Search in table..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (isServerPaged) {
                    if (onSearchChange) onSearchChange(e.target.value);
                    serverPagination!.onPageChange(1);
                  } else {
                    setCurrentPage(1);
                  }
                }}
                className="w-full rounded-lg border border-secondary-200 bg-white py-1.5 pl-8 pr-7 text-xs text-ink placeholder:text-secondary-400 shadow-2xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    if (isServerPaged) {
                      if (onSearchChange) onSearchChange('');
                      serverPagination!.onPageChange(1);
                    } else {
                      setCurrentPage(1);
                    }
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-secondary-400 hover:text-ink"
                  aria-label="Clear search"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            {/* Filter & Sort Trigger button */}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenFilterModal}
                className="gap-1.5 text-xs font-medium shadow-2xs"
              >
                <SlidersHorizontal className="size-3.5 text-primary-600" />
                Filter & Sort
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-primary-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            </div>
          </div>

          {/* Active filter chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {activeFilterCount > 0 ? (
              <>
                <span className="font-semibold text-secondary-600">Active Filters:</span>
                {searchQuery && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-secondary-100 px-2 py-0.5 font-medium text-secondary-800">
                    Search: "{searchQuery}"
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-secondary-400 hover:text-rose-600"
                      aria-label="Remove search"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                {department && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-primary-50 px-2 py-0.5 font-medium text-primary-700">
                    Dept: {department}
                    <button
                      type="button"
                      onClick={() => {
                        setDepartment('');
                        if (externalDepartment?.onChange) externalDepartment.onChange('');
                      }}
                      className="text-primary-400 hover:text-rose-600"
                      aria-label="Remove department filter"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                {Object.entries(columnFilters).map(([col, val]) => (
                  <span
                    key={col}
                    className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 font-medium text-purple-700"
                  >
                    {col}: {val}
                    <button
                      type="button"
                      onClick={() => {
                        setColumnFilters((prev) => {
                          const copy = { ...prev };
                          delete copy[col];
                          return copy;
                        });
                      }}
                      className="text-purple-400 hover:text-rose-600"
                      aria-label={`Remove ${col} filter`}
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                {(fromDate || toDate) && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-medium text-blue-700">
                    Date: {fromDate ? formatDate(fromDate) : 'Start'} – {toDate ? formatDate(toDate) : 'End'}
                    <button
                      type="button"
                      onClick={() => {
                        setFromDate('');
                        setToDate('');
                        if (dateConfig?.onApplyDateRange) dateConfig.onApplyDateRange('', '');
                      }}
                      className="text-blue-400 hover:text-rose-600"
                      aria-label="Remove date filter"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                {sortColumn && (sortColumn !== (defaultSortColumn ?? columns[0]) || sortOrder !== defaultSortOrder) && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-secondary-100 px-2 py-0.5 font-medium text-secondary-700">
                    Sorted: {sortColumn} ({sortOrder === 'asc' ? 'Asc' : 'Desc'})
                    <button
                      type="button"
                      onClick={() => {
                        setSortColumn(defaultSortColumn ?? (columns[0] || ''));
                        setSortOrder(defaultSortOrder);
                        if (onSortChange && defaultSortColumn) onSortChange(defaultSortColumn, defaultSortOrder);
                      }}
                      className="text-secondary-400 hover:text-rose-600"
                      aria-label="Reset sort"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className="ml-1 text-xs font-semibold text-rose-600 hover:text-rose-700 underline"
                >
                  Clear all
                </button>
              </>
            ) : (
              <span className="text-secondary-500">
                Showing all <span className="font-semibold text-ink">{sortedRows.length}</span> records
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main Table or Empty State */}
      {sortedRows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-secondary-200 p-8 text-center">
          <p className="text-sm font-semibold text-secondary-700">No records match the current filters.</p>
          <p className="mt-1 text-xs text-secondary-500">
            Try adjusting your search query, department, date range, or field filters.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetAllFilters}
            className="mt-3 text-xs"
          >
            Reset All Filters
          </Button>
        </div>
      ) : (
        <>
          {/* Interactive, paginated table — screen only */}
          <div className="no-print relative overflow-x-auto" role="region" aria-label="Report data" tabIndex={0}>
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#465e85] bg-[#465e85] text-xs uppercase text-white">
                  {columns.map((col) => (
                    <th
                      key={col}
                      onClick={() => handleHeaderClick(col)}
                      className="group cursor-pointer select-none px-3 py-2 font-semibold hover:bg-white/10 transition-colors"
                      title={`Click to sort by ${col}`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {col}
                        {sortColumn === col ? (
                          <span className="text-white">
                            {sortOrder === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
                          </span>
                        ) : (
                          <ArrowUpDown className="size-3 text-white/50 opacity-0 group-hover:opacity-100 transition-opacity" />
                        )}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={cn(isServerPaged && serverPagination?.isLoading && 'opacity-60 transition-opacity')}>
                {displayRows.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length} className="px-3 py-8 text-center text-xs text-secondary-500">
                      {isServerPaged && serverPagination?.isLoading ? 'Loading data...' : 'No matching records found.'}
                    </td>
                  </tr>
                ) : (
                  displayRows.map((row, i) => (
                    <tr
                      key={i}
                      className={`border-b border-secondary-50 last:border-0 hover:bg-[#465e85]/10 ${i % 2 === 1 ? 'bg-[#465e85]/5' : ''}`}
                    >
                      {row.map((cell, j) => (
                        <td key={j} className="px-3 py-2 text-secondary-700">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Print preview table — capped to 100 rows so DOM rendering stays instant */}
          <table className="hidden w-full text-left text-xs print:table">
            <thead>
              <tr className="border-b-2 border-ink">
                {columns.map((col) => (
                  <th key={col} className="px-2 py-1.5 font-semibold uppercase">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayRows.slice(0, 100).map((row, i) => (
                <tr key={i} className="break-inside-avoid border-b border-secondary-200">
                  {row.map((cell, j) => (
                    <td key={j} className="px-2 py-1">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* Pagination Controls */}
      {isPaginated && (
        <div className="no-print flex flex-col gap-3 border-t border-[#465e85]/15 bg-[#465e85]/5 px-3 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-secondary-500">
            Showing <span className="font-medium text-ink">{fromRow}</span>–
            <span className="font-medium text-ink">{toRow}</span> of{' '}
            <span className="font-medium text-ink">{totalCount}</span> rows
            {!isServerPaged && sortedRows.length !== rows.length && (
              <span className="text-secondary-400"> (filtered from {rows.length})</span>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleGoToPage(1)}
                disabled={safePage <= 1}
                aria-label="First page"
              >
                <ChevronsLeft className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleGoToPage(Math.max(1, safePage - 1))}
                disabled={safePage <= 1}
                aria-label="Previous page"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="px-2 text-xs text-secondary-600">
                Page <span className="font-semibold text-ink">{safePage}</span> of{' '}
                <span className="font-semibold text-ink">{totalPages}</span>
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleGoToPage(Math.min(totalPages, safePage + 1))}
                disabled={safePage >= totalPages}
                aria-label="Next page"
              >
                <ChevronRight className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleGoToPage(totalPages)}
                disabled={safePage >= totalPages}
                aria-label="Last page"
              >
                <ChevronsRight className="size-4" />
              </Button>
            </div>

            <span className="hidden h-4 w-px bg-secondary-200 sm:inline-block" aria-hidden="true" />

            <div className="flex items-center gap-1.5 text-xs text-secondary-600">
              <label htmlFor="simpletable-go-to-page" className="text-secondary-600">
                Go to:
              </label>
              <input
                id="simpletable-go-to-page"
                type="number"
                min={1}
                max={totalPages}
                value={jumpPageInput}
                onChange={(e) => setJumpPageInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleJumpSubmit();
                  }
                }}
                onBlur={handleJumpSubmit}
                className="w-14 rounded-md border border-secondary-200 bg-white px-2 py-1 text-center text-xs font-medium text-ink shadow-2xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/20 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                aria-label="Go to page number"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={handleJumpSubmit}
                className="px-2 py-1 text-xs font-medium"
              >
                Go
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Filter & Sort Popup Modal */}
      {enableFilters && (
        <Modal
          isOpen={isFilterModalOpen}
          onClose={() => setIsFilterModalOpen(false)}
          title="Filter & Sort Data"
          size="lg"
          footer={
            <div className="flex w-full items-center justify-between">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetTempFilters}
                className="text-secondary-600 hover:text-rose-600"
              >
                <RotateCcw className="mr-1 size-3.5" />
                Reset All
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsFilterModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleApplyFilters}
                >
                  Apply Filters
                </Button>
              </div>
            </div>
          }
        >
          <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
            {/* 1. Sorting Section */}
            <div className="space-y-2.5 rounded-xl border border-secondary-200 bg-secondary-50/60 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-secondary-700">
                <ArrowUpDown className="size-4 text-primary-600" />
                Sorting
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-secondary-600">Sort By Column</label>
                  <select
                    value={tempSortColumn}
                    onChange={(e) => setTempSortColumn(e.target.value)}
                    className="w-full rounded-lg border border-secondary-300 bg-white px-3 py-1.5 text-xs text-ink focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/20"
                  >
                    {columns.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-secondary-600">Order Direction</label>
                  <div className="inline-flex w-full rounded-lg border border-secondary-200 bg-secondary-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => setTempSortOrder('asc')}
                      className={cn(
                        'flex-1 rounded-md py-1 text-xs font-medium transition-colors text-center',
                        tempSortOrder === 'asc'
                          ? 'bg-white font-semibold text-primary-700 shadow-2xs'
                          : 'text-secondary-600 hover:text-ink',
                      )}
                    >
                      Ascending (A–Z / 0–9)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTempSortOrder('desc')}
                      className={cn(
                        'flex-1 rounded-md py-1 text-xs font-medium transition-colors text-center',
                        tempSortOrder === 'desc'
                          ? 'bg-white font-semibold text-primary-700 shadow-2xs'
                          : 'text-secondary-600 hover:text-ink',
                      )}
                    >
                      Descending (Z–A / 9–0)
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Department-Wise Data Section */}
            {(uniqueDepts.length > 0 || deptColIdx !== -1 || externalDepartment) && (
              <div className="space-y-2 rounded-xl border border-secondary-200 bg-secondary-50/60 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-secondary-700">
                  <Users className="size-4 text-primary-600" />
                  Department / Stream (Department-Wise Data)
                </div>
                <div>
                  <select
                    value={tempDepartment}
                    onChange={(e) => setTempDepartment(e.target.value)}
                    className="w-full rounded-lg border border-secondary-300 bg-white px-3 py-2 text-xs text-ink focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/20"
                  >
                    <option value="">All Departments ({uniqueDepts.length || 'Overall'})</option>
                    {uniqueDepts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* 3. Calendar Date Range (if applicable) */}
            {showDateFilterSection && (
              <div className="space-y-3 rounded-xl border border-secondary-200 bg-secondary-50/60 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-secondary-700">
                    <Calendar className="size-4 text-primary-600" />
                    Calendar Date Range
                  </span>
                  {dateColOptions.length > 1 && !dateConfig?.onApplyDateRange && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-secondary-600">Field:</span>
                      <select
                        value={tempDateColName}
                        onChange={(e) => setTempDateColName(e.target.value)}
                        className="rounded-md border border-secondary-300 bg-white px-2 py-1 text-xs text-ink"
                      >
                        {dateColOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-secondary-500">Presets:</span>
                  {activePresets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setTempFromDate(addDaysISO(todayISO(), -preset.days));
                        setTempToDate(todayISO());
                      }}
                      className="rounded-md border border-secondary-200 bg-white px-2.5 py-1 text-xs font-medium text-secondary-700 hover:bg-secondary-100 transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setTempFromDate('');
                      setTempToDate('');
                    }}
                    className="rounded-md border border-secondary-200 bg-white px-2.5 py-1 text-xs font-medium text-secondary-500 hover:text-rose-600 transition-colors"
                  >
                    Clear Dates
                  </button>
                </div>

                {/* Date Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-secondary-600">From Date</label>
                    <input
                      type="date"
                      value={tempFromDate}
                      onChange={(e) => setTempFromDate(e.target.value)}
                      className="w-full rounded-lg border border-secondary-300 bg-white px-3 py-1.5 text-xs font-medium text-ink shadow-2xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-secondary-600">To Date</label>
                    <input
                      type="date"
                      value={tempToDate}
                      onChange={(e) => setTempToDate(e.target.value)}
                      className="w-full rounded-lg border border-secondary-300 bg-white px-3 py-1.5 text-xs font-medium text-ink shadow-2xs focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/20"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 4. Other Fields Present in Table */}
            {otherColumnMeta.length > 0 && (
              <div className="space-y-3 rounded-xl border border-secondary-200 bg-secondary-50/60 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-secondary-700">
                  <SlidersHorizontal className="size-4 text-primary-600" />
                  Other Table Fields
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {otherColumnMeta.map((meta) => (
                    <div key={meta.column}>
                      <label className="mb-1 block text-xs font-semibold text-secondary-700">{meta.column}</label>
                      {meta.isCategorical ? (
                        <select
                          value={tempColumnFilters[meta.column] ?? ''}
                          onChange={(e) =>
                            setTempColumnFilters((prev) => ({
                              ...prev,
                              [meta.column]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-secondary-300 bg-white px-3 py-2 text-xs text-ink focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/20"
                        >
                          <option value="">All {meta.column} ({meta.options.length})</option>
                          {meta.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          placeholder={`Filter by ${meta.column}...`}
                          value={tempColumnFilters[meta.column] ?? ''}
                          onChange={(e) =>
                            setTempColumnFilters((prev) => ({
                              ...prev,
                              [meta.column]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-secondary-300 bg-white px-3 py-2 text-xs text-ink focus:border-primary-500 focus:outline-hidden focus:ring-2 focus:ring-primary-500/20"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}