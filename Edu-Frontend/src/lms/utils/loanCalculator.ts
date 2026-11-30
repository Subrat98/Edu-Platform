import { addDaysISO } from './date';
import type { Loan, LibrarySettings } from '@/types';

export function calculateDueDate(issueDateISO: string, settings: Pick<LibrarySettings, 'loanPeriodDays'>): string {
  return addDaysISO(issueDateISO, settings.loanPeriodDays);
}

export function canIssueMoreBooks(
  activeLoansForMember: Loan[],
  settings: Pick<LibrarySettings, 'maxConcurrentLoans'>,
): boolean {
  return activeLoansForMember.length < settings.maxConcurrentLoans;
}

