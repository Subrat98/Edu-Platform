import { request } from '@/api/client';
import type { CategoryDistributionPoint, DepartmentUsagePoint, MonthlyCirculationPoint } from '@/utils/circulationStats';
import type { OverdueBucket } from '@/utils/overdueStats';

export interface DashboardTotals {
  totalBookTitles: number;
  totalBookCopies: number;
  activeMembers: number;
  activeLoans: number;
  overdueLoans: number;
  pendingFinesTotal: number;
  pendingRequests: number;
}

export function getDashboardTotals(): Promise<DashboardTotals> {
  return request<DashboardTotals>('reports/dashboard-totals/');
}

export async function getCategoryDistribution(): Promise<CategoryDistributionPoint[]> {
  const rows = await request<{ category: string; count: number }[]>('reports/category-distribution/');
  return rows.map((r) => ({ category: r.category, count: r.count }));
}

export async function getDepartmentUsage(): Promise<DepartmentUsagePoint[]> {
  const rows = await request<{ department: string; count: number }[]>('reports/department-usage/');
  return rows.map((r) => ({ department: r.department, loans: r.count }));
}

// The backend has no per-renewal history table, so monthly `renewals` can't
// be reconstructed server-side — always 0 when sourced from this endpoint.
export async function getMonthlyCirculation(months = 6): Promise<MonthlyCirculationPoint[]> {
  const rows = await request<{ month: string; issued: number; returned: number }[]>('reports/monthly-circulation/', {
    query: { months },
  });
  return rows.map((r) => ({ month: r.month, issued: r.issued, returned: r.returned, renewals: 0 }));
}

const RANGE_LABEL: Record<string, string> = {
  '1-7': '1-7 days',
  '8-14': '8-14 days',
  '15-30': '15-30 days',
  '31+': '31+ days',
};

export async function getOverdueSummary(): Promise<OverdueBucket[]> {
  const rows = await request<{ range: string; count: number }[]>('reports/overdue-summary/');
  return rows.map((r) => ({ bucket: RANGE_LABEL[r.range] ?? r.range, count: r.count }));
}

export interface ActivityFeedEvent {
  type: 'LOAN_ISSUED' | 'LOAN_RETURNED' | 'FINE_COLLECTED' | 'MEMBER_JOINED' | 'BOOK_ADDED';
  message: string;
  date: string;
}

export function getActivityFeed(limit = 8): Promise<ActivityFeedEvent[]> {
  return request<ActivityFeedEvent[]>('reports/activity-feed/', { query: { limit } });
}

export interface ClassificationHoldings {
  classification: string;
  titles: number;
  totalCopies: number;
  availableCopies: number;
  issuedCopies: number;
  heldCopies?: number;
  lostDamagedCount: number;
  totalValuation: number;
  avgPrice: number;
  utilizationRate: string;
}

export interface HoldingsSummaryResponse {
  overall: {
    titles: number;
    totalCopies: number;
    availableCopies: number;
    issuedCopies: number;
    heldCopies?: number;
    lostDamagedCount: number;
    totalValuation: number;
    avgPrice: number;
    utilizationRate: string;
  };
  byClassification: ClassificationHoldings[];
}

export function getHoldingsSummary(department?: string): Promise<HoldingsSummaryResponse> {
  return request<HoldingsSummaryResponse>('reports/holdings-summary/', {
    query: { department: department || undefined },
  });
}

export interface DepartmentHoldingsItem {
  department: string;
  titles: number;
  totalCopies: number;
  availableCopies: number;
  issuedCopies: number;
  heldCopies?: number;
}

export function getDepartmentHoldings(): Promise<DepartmentHoldingsItem[]> {
  return request<DepartmentHoldingsItem[]>('reports/department-holdings/');
}

export interface AssetValuationItem {
  category: string;
  titles: number;
  totalCopies: number;
  avgPrice: number;
  totalValue: number;
}

export interface AssetValuationResponse {
  totalAssetValue: number;
  items: AssetValuationItem[];
}

export function getAssetValuation(department?: string): Promise<AssetValuationResponse> {
  return request<AssetValuationResponse>('reports/asset-valuation/', {
    query: { department: department || undefined },
  });
}

import type { Book } from '@/types';
import type { Paginated } from '@/api/client';

export function getReportsBooksPage(params: {
  view?: 'available' | 'all';
  classification?: string;
  department?: string;
  search?: string;
  sort?: string;
  order?: 'asc' | 'desc';
  page: number;
  pageSize?: number;
}): Promise<Paginated<Book>> {
  return request<Paginated<Book>>('reports/books/', {
    query: {
      view: params.view ?? 'available',
      classification: params.classification || undefined,
      department: params.department || undefined,
      search: params.search || undefined,
      sort: params.sort || undefined,
      order: params.order || undefined,
      page: params.page,
      pageSize: params.pageSize ?? 10,
    },
  });
}

export interface UsageReportItem {
  bookId: string;
  accessionNumber: string;
  title: string;
  author: string;
  category: string;
  department: string;
  shelfLocation: string;
  totalCopies: number;
  availableCopies: number;
  issueCount: number;
}

export interface UsageReportResponse {
  start: string;
  end: string;
  totalTitles: number;
  circulatingCount: number;
  zeroCirculationCount: number;
  totalIssuesInWindow: number;
  mostIssued: UsageReportItem[];
  leastIssued: UsageReportItem[];
}

export function getUsageReport(params?: {
  start?: string;
  end?: string;
  department?: string;
}): Promise<UsageReportResponse> {
  return request<UsageReportResponse>('reports/usage-report/', {
    query: {
      start: params?.start || undefined,
      end: params?.end || undefined,
      department: params?.department || undefined,
    },
  });
}

