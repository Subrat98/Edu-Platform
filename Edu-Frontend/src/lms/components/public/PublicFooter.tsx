import { emblemUrl } from '@/assets/images/images';
import { COLLEGE } from '@/constants/college';
import { CONTACT } from '@/constants/contact';
import { useSettingsStore } from '@/store/settingsStore';

const QUICK_LINKS = [
  { href: '#about', label: 'About' },
  { href: '#courses', label: 'Courses' },
  { href: '#admissions', label: 'Admissions' },
  { href: '#notices', label: 'Notices' },
  { href: '#contact', label: 'Contact' },
];

export function PublicFooter() {
  const settings = useSettingsStore((s) => s.settings);
  const collegeName = settings.collegeName || COLLEGE.name;
  const address = settings.collegeAddress || COLLEGE.location;
  const phone = settings.collegePhone || CONTACT.phone;
  const email = settings.collegeEmail || CONTACT.email;
  const officeHours = settings.officeHours || CONTACT.officeHours;

  return (
    <footer className="bg-primary-900 text-white">
      <div className="mx-auto w-full max-w-[1780px] px-4 sm:px-6 md:px-10 lg:px-12 xl:px-16 py-14">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2.5">
              <img src={emblemUrl} width={66} height={80} alt="" className="h-9 w-auto" />
              <span className="font-display text-base font-bold">{collegeName}</span>
            </div>
            <p className="mt-3 text-sm text-white/70">{address}</p>
            <p className="mt-2 text-xs text-white/50">{COLLEGE.tagline}</p>
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-white/60">Quick Links</p>
            <ul className="mt-3 space-y-2 text-sm text-white/80">
              {QUICK_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="hover:text-white focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-white/60">Library Services</p>
            <ul className="mt-3 space-y-2 text-sm text-white/80">
              <li>Digital Book Catalogue</li>
              <li>Book Borrowing & Returns</li>
              <li>Journals & Magazines</li>
              <li>Student Reading Room</li>
            </ul>
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-white/60">Contact</p>
            <ul className="mt-3 space-y-2 text-sm text-white/80">
              <li>{phone}</li>
              <li>{email}</li>
              <li>{officeHours}</li>
            </ul>
          </div>
        </div>

        <div className="mt-8 border-t border-white/10 pt-6 text-center text-xs text-white/60">
          <p>
            &copy; {new Date().getFullYear()} {COLLEGE.name}. All rights reserved.
          </p>
          <p className="mt-1">Library Management System — demo build · Background pictures are illustrative artwork.</p>
        </div>
      </div>
    </footer>
  );
}
