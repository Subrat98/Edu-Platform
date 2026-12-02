import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { emblemUrl } from '@/assets/images/images';
import { COLLEGE } from '@/constants/college';
import { useLmsEntry } from '@/access/useLmsEntry';
import { ButtonLink } from '@/components/common/ButtonLink';
import { cn } from '@/utils/cn';
import { NoticeTicker } from './NoticeTicker';

const NAV_LINKS = [
  { href: '#home', label: 'Home' },
  { href: '#about', label: 'About' },
  { href: '#courses', label: 'Courses' },
  { href: '#admissions', label: 'Admissions' },
  { href: '#notices', label: 'Notices' },
  { href: '#contact', label: 'Contact' },
];

const LINK_CLASSES =
  'rounded-md px-1 py-1.5 text-sm font-medium text-secondary-600 transition-colors hover:text-primary-600 focus-visible:outline-2 focus-visible:outline-primary-500 focus-visible:outline-offset-2';

export function PublicNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const entry = useLmsEntry();

  return (
    <header className="sticky top-0 z-40 border-b border-secondary-100 bg-white/95 backdrop-blur-sm">
      <NoticeTicker />
      <nav aria-label="Primary" className="mx-auto flex w-full max-w-[1780px] items-center justify-between gap-3 sm:gap-4 px-3 sm:px-6 md:px-10 lg:px-12 xl:px-16 py-2.5 sm:py-3.5">
        <a href="#home" className="flex items-center gap-2 sm:gap-2.5 min-w-0 focus-visible:outline-2 focus-visible:outline-primary-500 focus-visible:outline-offset-2">
          <img src={emblemUrl} width={66} height={80} alt="" className="h-7 sm:h-9 w-auto shrink-0" />
          <span className="font-display text-xs sm:text-base md:text-lg font-bold leading-tight text-primary-600 truncate">{COLLEGE.name}</span>
        </a>

        <div className="hidden items-center gap-6 lg:flex">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className={LINK_CLASSES}>
              {link.label}
            </a>
          ))}
        </div>

        <div className="hidden lg:block">
          <ButtonLink to={entry.href} size="sm">
            {entry.label}
          </ButtonLink>
        </div>

        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="public-mobile-menu"
          aria-label="Toggle navigation menu"
          onClick={() => setMenuOpen((v) => !v)}
          className="inline-flex items-center justify-center rounded-md p-2 text-secondary-600 hover:bg-secondary-100 focus-visible:outline-2 focus-visible:outline-primary-500 focus-visible:outline-offset-2 lg:hidden"
        >
          {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </nav>

      <div
        id="public-mobile-menu"
        className={cn('border-t border-secondary-100 bg-white lg:hidden', menuOpen ? 'block' : 'hidden')}
      >
        <div className="flex flex-col gap-1 px-4 py-3">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className={cn(LINK_CLASSES, 'py-2')} onClick={() => setMenuOpen(false)}>
              {link.label}
            </a>
          ))}
          <ButtonLink to={entry.href} onClick={() => setMenuOpen(false)} size="sm" className="mt-2 w-full">
            {entry.label}
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
