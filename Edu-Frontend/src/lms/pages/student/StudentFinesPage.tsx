import { useEffect, useMemo } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { Badge } from '@/components/common/Badge';
import { EmptyState } from '@/components/common/EmptyState';
import { Wallet } from 'lucide-react';
import { useCurrentMember } from '@/hooks/useCurrentMember';
import { useFinesStore } from '@/store/finesStore';
import { formatCurrency } from '@/utils/currency';
import { formatDate } from '@/utils/date';

export function StudentFinesPage() {
  const member = useCurrentMember();
  const fines = useFinesStore((s) => s.fines);
  const storeGrandTotal = useFinesStore((s) => s.grandTotal);
  const storeAccruingTotal = useFinesStore((s) => s.accruingTotal);
  const fetchMyFines = useFinesStore((s) => s.fetchMyFines);

  useEffect(() => {
    void fetchMyFines();
  }, [fetchMyFines]);

  const myFines = useMemo(
    () => (member ? fines.filter((f) => f.memberId === member.memberId) : []),
    [fines, member],
  );

  const accruingTotal = useMemo(() => {
    if (storeAccruingTotal > 0) return storeAccruingTotal;
    return myFines
      .filter((f) => f.status === 'accruing' || f.status === 'Accruing' || f.isAccruing)
      .reduce((sum, f) => sum + Number(f.amount), 0);
  }, [myFines, storeAccruingTotal]);

  const grandTotal = useMemo(() => {
    if (storeGrandTotal > 0) return storeGrandTotal;
    const pendingSum = myFines
      .filter((f) => f.status === 'Pending')
      .reduce((sum, f) => sum + Number(f.amount), 0);
    return pendingSum + accruingTotal;
  }, [myFines, storeGrandTotal, accruingTotal]);

  if (!member) return <EmptyState title="Member record not found" />;

  return (
    <div>
      <PageHeader title="My Fines" description="Fine history and outstanding balance." />

      <div className="mb-6 max-w-xs">
        <StatCard
          title="Outstanding Fine"
          value={formatCurrency(grandTotal)}
          icon={Wallet}
          accent={grandTotal > 0 ? 'danger' : 'success'}
          variant="soft"
        />
        {accruingTotal > 0 && (
          <p className="mt-1 text-xs text-secondary-500">
            Includes {formatCurrency(accruingTotal)} accruing on active overdue books.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-secondary-100 bg-white shadow-sm">
        {myFines.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No fines on record" description="Keep returning books on time to stay fine-free." />
          </div>
        ) : (
          <ul className="divide-y divide-secondary-50">
            {myFines.map((fine) => {
              const isLiveAccruing =
                fine.status === 'accruing' || fine.status === 'Accruing' || Boolean(fine.isAccruing);
              return (
                <li key={fine.id} className="flex items-center justify-between p-4 text-sm">
                  <div>
                    <p className="font-medium text-ink">{fine.bookTitle}</p>
                    <p className="text-xs text-secondary-500">
                      {fine.overdueDays} day(s) overdue · {formatDate(fine.createdDate)}
                    </p>
                    {fine.reason && <p className="text-xs text-secondary-500">Reason: {fine.reason}</p>}
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-ink">{formatCurrency(fine.amount)}</p>
                    <Badge
                      tone={
                        isLiveAccruing
                          ? 'danger'
                          : fine.status === 'Pending'
                            ? 'warning'
                            : fine.status === 'Collected'
                              ? 'success'
                              : 'neutral'
                      }
                    >
                      {isLiveAccruing ? 'accruing' : fine.status}
                    </Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {grandTotal > 0 && (
        <p className="mt-3 text-xs text-secondary-500">
          Please pay outstanding fines at the library desk. Online payment is not available in this demo.
        </p>
      )}
    </div>
  );
}
