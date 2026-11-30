import { Modal } from '@/components/common/Modal';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Calendar, Clock } from 'lucide-react';
import type { Notice } from '@/types';
import { formatDate } from '@/utils/date';

interface NoticeDetailsModalProps {
  notice: Notice | null;
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORY_TONE = {
  Admissions: 'accent',
  Examinations: 'primary',
  Events: 'warning',
  Circulars: 'neutral',
  'Library Notices': 'success',
} as const;

export function NoticeDetailsModal({ notice, isOpen, onClose }: NoticeDetailsModalProps) {
  if (!notice) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Notice Details"
      size="lg"
      footer={
        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={CATEGORY_TONE[notice.category] ?? 'neutral'} withDot={false}>
            {notice.category}
          </Badge>
          {notice.isDefault && (
            <Badge tone="accent" withDot={false}>
              Standing Notice
            </Badge>
          )}
          {notice.targetAudience && (
            <Badge tone={notice.targetAudience === 'Staff' ? 'accent' : 'neutral'} withDot={false}>
              {notice.targetAudience === 'Staff' ? 'Staff Only' : 'All Students & Staff'}
            </Badge>
          )}
          <span className="flex items-center gap-1 text-xs text-secondary-500">
            <Calendar className="size-3.5" />
            Published {formatDate(notice.publishDate)}
          </span>
          {notice.expiryDate && (
            <span className="flex items-center gap-1 text-xs text-secondary-500">
              <Clock className="size-3.5" />
              Valid until {formatDate(notice.expiryDate)}
            </span>
          )}
        </div>

        <div>
          <h3 className="text-lg font-bold text-ink sm:text-xl">{notice.title}</h3>
        </div>

        <div className="rounded-xl border border-secondary-100 bg-secondary-50/60 p-4">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-secondary-800">
            {notice.content}
          </p>
        </div>
      </div>
    </Modal>
  );
}

