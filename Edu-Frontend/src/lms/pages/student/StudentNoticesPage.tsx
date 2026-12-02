import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { EmptyState } from '@/components/common/EmptyState';
import { NoticeDetailsModal } from '@/components/notices/NoticeDetailsModal';
import { useNoticesStore } from '@/store/noticesStore';
import { formatDate } from '@/utils/date';
import { NOTICE_CATEGORIES, type Notice, type NoticeCategory } from '@/types';
import { cn } from '@/utils/cn';

export function StudentNoticesPage() {
  const portalNotices = useNoticesStore((s) => s.liveNotices);
  const fetchLiveNotices = useNoticesStore((s) => s.fetchLiveNotices);
  const [categoryFilter, setCategoryFilter] = useState<'All' | NoticeCategory>('All');
  const [selectedNotice, setSelectedNotice] = useState<Notice | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    void fetchLiveNotices();
  }, [fetchLiveNotices]);

  const visibleNotices = useMemo(
    () => portalNotices.filter((n) => categoryFilter === 'All' || n.category === categoryFilter),
    [portalNotices, categoryFilter],
  );

  return (
    <div>
      <PageHeader title="Notices" description="Announcements from the library and college office." />

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          onClick={() => setCategoryFilter('All')}
          className={cn(
            'rounded-full px-3 py-1.5 text-xs font-medium',
            categoryFilter === 'All' ? 'bg-primary-500 text-white' : 'bg-white text-secondary-600 hover:bg-secondary-100',
          )}
        >
          All
        </button>
        {NOTICE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoryFilter(cat)}
            className={cn(
              'rounded-full px-3 py-1.5 text-xs font-medium',
              categoryFilter === cat ? 'bg-primary-500 text-white' : 'bg-white text-secondary-600 hover:bg-secondary-100',
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      {visibleNotices.length === 0 ? (
        <EmptyState title="No notices found" description="Check back later for announcements." />
      ) : (
        <div className="space-y-3">
          {visibleNotices.map((notice) => (
            <div
              key={notice.id}
              onClick={() => {
                setSelectedNotice(notice);
                setIsModalOpen(true);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedNotice(notice);
                  setIsModalOpen(true);
                }
              }}
              className="cursor-pointer rounded-xl border border-secondary-100 bg-white p-4 shadow-sm transition hover:border-primary-300 hover:shadow"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium text-ink hover:text-primary-600">{notice.title}</h3>
                  {notice.isDefault && (
                    <Badge tone="accent" withDot={false}>
                      Default
                    </Badge>
                  )}
                </div>
                <Badge tone="neutral">{notice.category}</Badge>
              </div>
              <p className="line-clamp-2 text-sm text-secondary-600">{notice.content}</p>
              <p className="mt-2 text-xs text-secondary-500">
                {notice.isDefault ? 'Standing Notice' : `Published ${formatDate(notice.publishDate)}`}
              </p>
            </div>
          ))}
        </div>
      )}

      <NoticeDetailsModal
        notice={selectedNotice}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </div>
  );
}
