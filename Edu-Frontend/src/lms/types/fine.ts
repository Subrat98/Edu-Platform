export type FineStatus = 'Pending' | 'Collected' | 'Waived' | 'accruing' | 'Accruing';

export interface Fine {
  id: string;
  loanId: string;
  memberId: string;
  memberName: string;
  bookTitle: string;
  overdueDays: number;
  amount: number;
  reason?: string;
  status: FineStatus;
  isAccruing?: boolean;
  createdDate: string;
  collectedDate?: string;
}
