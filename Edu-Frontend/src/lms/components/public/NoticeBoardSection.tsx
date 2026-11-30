import { useState } from 'react';
import { Bell, BookOpenCheck, ClipboardList, GraduationCap, Megaphone, PartyPopper } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { NOTICE_CATEGORIES, type Notice, type NoticeCategory } from '@/types';
import { PUBLIC_NOTICES } from '@/data/publicNotices';
import { useNoticesStore } from '@/store/noticesStore';
import { Badge } from '@/components/common/Badge';
import { cn } from '@/utils/cn';

const CATEGORY_META: Record<NoticeCategory, { icon: LucideIcon; tone: 'primary' | 'warning' | 'accent' | 'success' | 'neutral' }> = {
  Admissions: { icon: GraduationCap, tone: 'primary' },
  Examinations: { icon: ClipboardList, tone: 'warning' },
  Events: { icon: PartyPopper, tone: 'accent' },
  Circulars: { icon: Megaphone, tone: 'neutral' },
  'Library Notices': { icon: BookOpenCheck, tone: 'success' },
};

type Filter = 'All' | NoticeCategory;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function NoticeBoardSection() {
  const [filter, setFilter] = useState<Filter>('All');
  const liveNotices = useNoticesStore((s) => s.liveNotices);
  const sourceNotices = liveNotices.length > 0 ? liveNotices : PUBLIC_NOTICES;

  const notices: Notice[] = [...sourceNotices]
    .filter((n) => filter === 'All' || n.category === filter)
    .sort((a, b) => b.publishDate.localeCompare(a.publishDate));

  return (
    <section id="notices" aria-labelledby="notices-heading" className="bg-white py-16 lg:py-24">
      <div className="mx-auto w-full max-w-[1780px] px-4 sm:px-6 md:px-10 lg:px-12 xl:px-16">
        <div className="mx-auto max-w-4xl text-center">
          <h2 id="notices-heading" className="font-display text-2xl font-bold text-ink sm:text-3xl lg:text-4xl">
            Notice Board
          </h2>
          <span aria-hidden className="mx-auto mt-3 block h-1 w-16 rounded-full bg-primary-500" />
          <p className="mt-4 text-secondary-600 sm:text-base">
            Admission updates, examination routines and other announcements from the college office.
          </p>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          {(['All', ...NOTICE_CATEGORIES] as Filter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary-500 focus-visible:outline-offset-2',
                filter === tab ? 'bg-primary-500 text-white' : 'bg-secondary-100 text-secondary-600 hover:bg-secondary-200',
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {notices.length === 0 && <p className="col-span-full py-8 text-center text-sm text-secondary-500">No notices in this category right now.</p>}
          {notices.map((notice) => {
            const meta = CATEGORY_META[notice.category];
            const Icon = meta.icon;
            return (
              <div key={notice.id} className="flex items-start gap-4 rounded-xl border border-secondary-100 bg-white p-5 shadow-sm">
                <span className="mt-0.5 flex size-10 flex-none items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={meta.tone}>{notice.category}</Badge>
                    <span className="text-xs text-secondary-400">{formatDate(notice.publishDate)}</span>
                  </div>
                  <p className="mt-2 font-semibold text-ink">{notice.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-secondary-600">{notice.content}</p>
                </div>
              </div>
            );
          })}
        </div>

        {liveNotices.length === 0 && (
          <p className="mt-8 flex items-center justify-center gap-2 text-center text-xs text-secondary-400">
            <Bell className="size-3.5" aria-hidden />
            Notices shown here are illustrative for this demo build.
          </p>
        )}
      </div>
    </section>
  );
}
