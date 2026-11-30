import { useEffect, useState } from 'react';
import { Megaphone, ChevronRight, Pause, Play } from 'lucide-react';
import { useNoticesStore } from '@/store/noticesStore';
import { PUBLIC_NOTICES } from '@/data/publicNotices';
import type { Notice, NoticeCategory } from '@/types';
import { cn } from '@/utils/cn';

// High-contrast, bright solid category badges with bold text for clear readability
const CATEGORY_STYLES: Record<NoticeCategory, string> = {
  Admissions: 'bg-blue-600 text-white font-bold border border-blue-400',
  Examinations: 'bg-amber-400 text-slate-950 font-extrabold border border-amber-300',
  Events: 'bg-purple-600 text-white font-bold border border-purple-400',
  Circulars: 'bg-rose-600 text-white font-bold border border-rose-400',
  'Library Notices': 'bg-emerald-600 text-white font-bold border border-emerald-400',
};

function formatTickerDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return iso;
  }
}

export function NoticeTicker() {
  const [isPaused, setIsPaused] = useState(false);
  const liveNotices = useNoticesStore((s) => s.liveNotices);

  useEffect(() => {
    // Proactively fetch live notices if available from backend
    useNoticesStore.getState().fetchLiveNotices();
  }, []);

  const baseNotices: Notice[] = liveNotices.length > 0 ? liveNotices : PUBLIC_NOTICES;

  if (baseNotices.length === 0) {
    return null;
  }

  // Ensure enough items to completely fill any ultra-wide screen across the full row
  const repeatCount = Math.max(2, Math.ceil(12 / baseNotices.length));
  const fullSet: Notice[] = [];
  for (let i = 0; i < repeatCount; i++) {
    fullSet.push(...baseNotices);
  }
  // Two identical halves of fullSet for seamless infinite -50% marquee loop
  const tickerItems = [...fullSet, ...fullSet];

  return (
    <div
      role="region"
      aria-label="Latest Announcements Ticker"
      className={cn(
        'relative z-30 flex w-full h-9 sm:h-11 items-center bg-[#0d1f36] border-b border-gold-500/80 text-white select-none overflow-hidden shadow-md',
        isPaused && 'ticker-paused',
      )}
    >
      {/* High-visibility badge on left */}
      <div className="z-20 flex h-full shrink-0 items-center gap-1 sm:gap-2 bg-gradient-to-r from-amber-400 to-amber-500 px-2 sm:px-4 font-black text-slate-950 shadow-md border-r border-amber-600">
        <span className="relative flex size-1.5 sm:size-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-600 opacity-80" />
          <span className="relative inline-flex size-1.5 sm:size-2.5 rounded-full bg-red-600" />
        </span>
        <Megaphone className="size-3 sm:size-4 text-slate-950 stroke-[2.5]" aria-hidden />
        <span className="tracking-wider text-xs font-black uppercase text-slate-950 hidden sm:inline">
          Announcements
        </span>
        <span className="tracking-tight text-[10px] font-black uppercase text-slate-950 sm:hidden">
          Notices
        </span>
      </div>

      {/* Marquee track taking the full row */}
      <div className="relative flex-1 overflow-hidden h-full flex items-center bg-[#0d1f36]">
        <div className="animate-notice-ticker flex items-center whitespace-nowrap">
          {tickerItems.map((notice, idx) => {
            const badgeStyle = CATEGORY_STYLES[notice.category] ?? 'bg-slate-700 text-white border border-slate-500';
            return (
              <a
                key={`${notice.id}-${idx}`}
                href="#notices"
                className="group inline-flex items-center gap-2 sm:gap-3 px-3 sm:px-5 text-white transition-colors hover:text-amber-300 focus-visible:outline-2 focus-visible:outline-amber-400 focus-visible:outline-offset-[-2px] shrink-0"
                title={`${notice.category}: ${notice.title}`}
              >
                {/* Category badge */}
                <span
                  className={cn(
                    'inline-block rounded px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[11px] uppercase tracking-wider shadow-sm font-bold',
                    badgeStyle,
                  )}
                >
                  {notice.category}
                </span>

                {/* Publish date */}
                <span className="text-[10px] sm:text-xs font-bold text-amber-300 font-mono bg-black/40 px-1 sm:px-1.5 py-0.5 rounded border border-amber-400/30">
                  {formatTickerDate(notice.publishDate)}
                </span>

                {/* Full notice title with crisp white bold letters (no truncate) */}
                <span className="text-xs sm:text-sm font-semibold text-white group-hover:text-amber-300 group-hover:underline group-hover:underline-offset-4 tracking-normal">
                  {notice.title}
                </span>

                {/* Divider */}
                <span className="text-amber-400 font-bold text-xs sm:text-sm select-none pl-1.5 sm:pl-2" aria-hidden>
                  ✦
                </span>
              </a>
            );
          })}
        </div>
      </div>

      {/* Right controls */}
      <div className="z-20 flex h-full shrink-0 items-center gap-1.5 sm:gap-2 bg-[#0d1f36] pl-1.5 pr-2 sm:pr-3.5 border-l border-primary-700">
        <button
          type="button"
          onClick={() => setIsPaused((p) => !p)}
          aria-label={isPaused ? 'Resume notice ticker' : 'Pause notice ticker'}
          className="rounded-md p-1 sm:p-1.5 text-white hover:text-amber-300 bg-white/10 hover:bg-white/20 transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
          title={isPaused ? 'Resume ticker' : 'Pause ticker'}
        >
          {isPaused ? <Play className="size-3 sm:size-3.5 fill-current" /> : <Pause className="size-3 sm:size-3.5 fill-current" />}
        </button>

        <a
          href="#notices"
          className="hidden sm:inline-flex items-center gap-1 rounded bg-amber-400 hover:bg-amber-300 px-2.5 py-1 text-xs font-extrabold text-slate-950 uppercase tracking-wide transition-colors shadow-sm"
        >
          <span>All Notices</span>
          <ChevronRight className="size-3 stroke-[3]" />
        </a>
      </div>
    </div>
  );
}
