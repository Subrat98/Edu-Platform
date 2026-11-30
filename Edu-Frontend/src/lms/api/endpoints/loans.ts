import { listAll, request, type Query } from '@/api/client';
import type { Loan } from '@/types';

export function listLoans(query?: Query): Promise<Loan[]> {
  return listAll<Loan>('loans/', query);
}

export function getLoan(id: string): Promise<Loan> {
  return request<Loan>(`loans/${id}/`);
}

export function issueBook(memberId: string, accessionNumber: string, copyBarcode?: string): Promise<Loan> {
  return request<Loan>('loans/issue/', {
    method: 'POST',
    body: { memberId, accessionNumber, copyBarcode: copyBarcode || undefined },
  });
}

export interface ReturnResult {
  loan: Loan;
  fineAmount: number;
}

export function returnLoan(loanId: string): Promise<ReturnResult> {
  return request<ReturnResult>(`loans/${loanId}/return/`, { method: 'POST' });
}

export function renewLoan(loanId: string): Promise<Loan> {
  return request<Loan>(`loans/${loanId}/renew/`, { method: 'POST' });
}

export interface UpdateLoanInput {
  dueDate?: string;
  copyBarcode?: string;
  accessionNumber?: string;
}

export function updateLoan(loanId: string, updates: UpdateLoanInput): Promise<Loan> {
  return request<Loan>(`loans/${loanId}/edit/`, {
    method: 'PATCH',
    body: updates,
  });
}
