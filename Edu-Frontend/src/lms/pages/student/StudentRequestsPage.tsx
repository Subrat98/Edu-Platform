import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useCurrentMember } from '@/hooks/useCurrentMember';
import { useRequestsStore } from '@/store/requestsStore';
import { useClickOutside } from '@/hooks/useClickOutside';
import { formatDate } from '@/utils/date';
import { ROUTES } from '@/routes/routePaths';
import { cn } from '@/utils/cn';
import type { BookRequest } from '@/types';

const STATUS_TONE: Record<BookRequest['status'], 'success' | 'warning' | 'neutral' | 'danger'> = {
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'danger',
  Issued: 'success',
  Cancelled: 'neutral',
  Expired: 'neutral',
};

const STATUS_NOTE: Partial<Record<BookRequest['status'], (r: BookRequest) => string>> = {
  Pending: () => 'Waiting for the librarian to review your request.',
  Approved: (r) => `Ready for pickup at the desk${r.expiryDate ? ` — collect by ${formatDate(r.expiryDate)}` : ''}. (Reserved copy on hold at desk — not yet checked out on loan)`,
  Rejected: (r) => r.rejectReason ?? 'This request was not approved.',
  Issued: () => 'Issued to you — see My Books.',
  Expired: () => 'The hold expired before you collected it.',
  Cancelled: () => 'You cancelled this request.',
};

/** A student's own book requests — from "Pending" through pickup or rejection. */
export function StudentRequestsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightParam = searchParams.get('highlight');
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(highlightParam);
  const highlightedRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    setActiveHighlightId(highlightParam);
  }, [highlightParam]);

  useClickOutside(
    highlightedRef,
    () => {
      if (activeHighlightId) {
        setActiveHighlightId(null);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('highlight');
            return next;
          },
          { replace: true },
        );
      }
    },
    Boolean(activeHighlightId),
  );

  const member = useCurrentMember();
  const allRequests = useRequestsStore((s) => s.requests);
  const cancel = useRequestsStore((s) => s.cancel);

  const myRequests = useMemo(
    () =>
      member
        ? [...allRequests].filter((r) => r.memberId === member.memberId).sort((a, b) => {
            const timeA = a.requestedAt || `${a.requestedDate}T00:00:00`;
            const timeB = b.requestedAt || `${b.requestedDate}T00:00:00`;
            return timeB.localeCompare(timeA);
          })
        : [],
    [allRequests, member],
  );

  useEffect(() => {
    if (activeHighlightId && highlightedRef.current) {
      highlightedRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeHighlightId, myRequests]);

  async function handleCancel(id: string) {
    const result = await cancel(id);
    if (result.success) {
      toast.success('Request cancelled.');
    } else {
      toast.error(result.error);
    }
  }

  if (!member) return <EmptyState title="Member record not found" />;

  return (
    <div>
      <PageHeader
        title="My Requests"
        description="Books you've applied to borrow. Once a librarian approves a request, a copy is held for you to collect at the desk."
      />

      {myRequests.length === 0 ? (
        <EmptyState
          title="No requests yet"
          description="Find an available title in the catalogue and select Request."
          action={{ label: 'Browse Catalogue', onClick: () => navigate(ROUTES.studentCatalogue) }}
        />
      ) : (
        <ul className="divide-y divide-secondary-50 rounded-xl border border-secondary-100 bg-white shadow-sm">
          {myRequests.map((r) => {
            const isHighlighted = Boolean(
              activeHighlightId && (r.id === activeHighlightId || r.bookId === activeHighlightId),
            );
            return (
              <li
                key={r.id}
                ref={isHighlighted ? highlightedRef : undefined}
                className={cn(
                  'flex flex-col gap-2 p-4 transition-all duration-500 sm:flex-row sm:items-center sm:justify-between',
                  isHighlighted && 'rounded-lg bg-primary-50/80 ring-2 ring-primary-500 shadow-sm',
                )}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-ink">{r.bookTitle}</p>
                    {isHighlighted && <Badge tone="primary">Requested Book</Badge>}
                  </div>
                  <p className="text-xs text-secondary-500">
                    Requested {formatDate(r.requestedDate)}{r.requestedTime ? ` at ${r.requestedTime}` : ''} · {STATUS_NOTE[r.status]?.(r)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>
                  {r.status === 'Pending' && (
                    <Button size="sm" variant="outline" onClick={() => void handleCancel(r.id)}>
                      Cancel
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
