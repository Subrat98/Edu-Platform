import { useState, useEffect } from 'react';
import { cn } from '@/utils/cn';

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api')
  .replace(/\/api\/?$/, '')
  .replace(/\/+$/, '');

export const BOOK_COVER_PLACEHOLDER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160" fill="none">
      <rect width="120" height="160" rx="8" fill="#F1F5F9"/>
      <rect x="6" y="6" width="108" height="148" rx="5" stroke="#CBD5E1" stroke-width="1.5" stroke-dasharray="4 4"/>
      <path d="M44 54C44 51.7909 45.7909 50 48 50H74C75.1046 50 76 50.8954 76 52V98C76 99.1046 75.1046 100 74 100H48C45.7909 100 44 98.2091 44 96V54Z" fill="#E2E8F0" stroke="#64748B" stroke-width="2"/>
      <path d="M50 50V100" stroke="#64748B" stroke-width="2"/>
      <line x1="56" y1="62" x2="70" y2="62" stroke="#64748B" stroke-width="2" stroke-linecap="round"/>
      <line x1="56" y1="70" x2="66" y2="70" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>
      <text x="60" y="122" text-anchor="middle" fill="#64748B" font-family="sans-serif" font-size="10" font-weight="600">NO COVER</text>
    </svg>`,
  );

export function resolveCoverUrl(coverImage?: string | null): string {
  const trimmed = coverImage?.trim();
  if (!trimmed) return BOOK_COVER_PLACEHOLDER;
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return `${API_ORIGIN}${trimmed}`;
  return `${API_ORIGIN}/${trimmed}`;
}

interface BookCoverProps {
  coverImage?: string | null;
  title: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_STYLES = {
  sm: 'h-12 w-9 rounded',
  md: 'h-24 w-18 rounded-md',
  lg: 'h-40 w-28 rounded-lg',
};

export function BookCover({ coverImage, title, size = 'sm', className }: BookCoverProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [coverImage]);

  const isPlaceholder = !coverImage?.trim() || hasError;
  const src = isPlaceholder ? BOOK_COVER_PLACEHOLDER : resolveCoverUrl(coverImage);

  return (
    <img
      src={src}
      alt={isPlaceholder ? `${title} placeholder cover` : `${title} cover`}
      data-placeholder={isPlaceholder ? 'true' : 'false'}
      onError={() => setHasError(true)}
      className={cn(
        'shrink-0 border border-secondary-200 bg-secondary-50 object-cover shadow-2xs',
        SIZE_STYLES[size],
        className,
      )}
    />
  );
}

