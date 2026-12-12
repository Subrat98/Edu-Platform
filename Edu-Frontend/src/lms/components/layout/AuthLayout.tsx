import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
// import { Home } from 'lucide-react';
import { emblemUrl, getImage, type ImageSlug } from '@/assets/images/images';
import { COLLEGE } from '@/constants/college';
import { getActiveTenantSlug } from '../../../utils/tenant';
import { toOdiaScript } from '../../../utils/odia';

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

/** Campus scenes that cross-fade behind the sign-in card, in this order. Each one holds for `SLIDE_SECONDS`. */
const SLIDES: ImageSlug[] = ['hero-gate', 'campus-lawn', 'classroom-lecture', 'library', 'annual-function', 'classroom-learn'];
const SLIDE_SECONDS = 6;

/**
 * Slow, looping slideshow of college imagery. Pure CSS (see `.auth-slide` in index.css): each slide gets the same
 * animation offset by its position, so they overlap into a cross-fade. Only the first image is fetched up front;
 * the rest are given their `src` once it has painted, so the sign-in form is never waiting on six pictures.
 */
function CampusSlideshow() {
  const [firstLoaded, setFirstLoaded] = useState(false);
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden bg-primary-900">
      {SLIDES.map((slug, i) => {
        const image = getImage(slug);
        const show = i === 0 || firstLoaded;
        return (
          <img
            key={slug}
            src={show ? image.src : undefined}
            srcSet={show ? image.srcSet : undefined}
            sizes="100vw"
            width={image.width}
            height={image.height}
            alt=""
            decoding="async"
            fetchPriority={i === 0 ? 'high' : 'low'}
            onLoad={i === 0 ? () => setFirstLoaded(true) : undefined}
            className="auth-slide absolute inset-0 h-full w-full object-cover"
            style={{ animationDuration: `${SLIDES.length * SLIDE_SECONDS}s`, animationDelay: `${i * SLIDE_SECONDS}s` }}
          />
        );
      })}
      {/* Navy wash keeps the college colours and the white text legible on any frame. */}
      <div className="absolute inset-0 bg-primary-900/93 lg:hidden" />
      <div className="absolute inset-0 hidden bg-gradient-to-r from-primary-900/95 via-primary-900/85 via-45% to-primary-900/50 lg:block" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-primary-900/90 to-transparent" />
    </div>
  );
}

export function AuthLayout() {
  const site = COLLEGE;
  const [tenantName, setTenantName] = useState<string>('');
  const [tenantBranding, setTenantBranding] = useState<{ logoUrl?: string; nameOdia?: string }>({});

  useEffect(() => {
    const slug = getActiveTenantSlug();
    const headers = { 'X-Tenant-Slug': slug };
    Promise.all([
      fetch(`${API}/tenant-config/`, { headers }).then((r) => (r.ok ? r.json() : null)),
      fetch(`${API}/pages/site-branding/`, { headers }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([cfgData, brandData]) => {
        if (cfgData?.name) setTenantName(cfgData.name);
        if (brandData?.content) {
          try {
            setTenantBranding(JSON.parse(brandData.content));
          } catch {
            /* ignore */
          }
        }
      })
      .catch(() => {});
  }, []);

  let custom: { logoUrl?: string; name?: string; nameOdia?: string; location?: string; tagline?: string; bgImages?: string[]; bgImageUrl?: string; footerText?: string } = {};
  try {
    const raw = localStorage.getItem('lms_login_branding');
    if (raw) custom = JSON.parse(raw);
  } catch { /* ignore */ }
  const customSlides = custom.bgImages?.length ? custom.bgImages : (custom.bgImageUrl ? [custom.bgImageUrl] : []);
  const activeSlug = getActiveTenantSlug();
  const slugFallbackName = activeSlug === 'our-college'
    ? site.name
    : activeSlug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const logoSrc = tenantBranding.logoUrl || custom.logoUrl || emblemUrl;
  const displayName = tenantName || slugFallbackName;
  const isDefaultCollege = displayName.trim().toLowerCase() === 'our college';
  const displayOdia = tenantBranding.nameOdia || (custom.nameOdia !== undefined ? custom.nameOdia : (isDefaultCollege ? site.nameOdia : toOdiaScript(displayName)));
  const displayTagline = custom.tagline || site.tagline;
  const displayFooter = custom.footerText || `Library Management System — ${displayName}`;
  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-primary-900">
      {customSlides.length > 0 ? (
        <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden bg-primary-900">
          {customSlides.map((src, i) => (
            <img
              key={src + i}
              src={src}
              alt=""
              className={customSlides.length > 1 ? 'auth-slide absolute inset-0 h-full w-full object-cover' : 'absolute inset-0 h-full w-full object-cover'}
              style={customSlides.length > 1 ? { animationDuration: `${customSlides.length * SLIDE_SECONDS}s`, animationDelay: `${i * SLIDE_SECONDS}s` } : undefined}
            />
          ))}
          <div className="absolute inset-0 bg-primary-900/80" />
        </div>
      ) : (
        <CampusSlideshow />
      )}

      {/* Home button redirecting to the landing page */}
      {/* <div className="absolute top-4 left-4 z-20 sm:top-6 sm:left-6 lg:top-8 lg:left-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 px-3.5 py-2 text-sm font-semibold text-white backdrop-blur-md border border-white/20 transition-all hover:border-white/40 shadow-sm focus-visible:outline-2 focus-visible:outline-white"
        >
          <Home className="size-4" />
          <span>Home</span>
        </Link>
      </div> */}
      <div className="relative mx-auto grid min-h-screen w-full max-w-6xl content-center items-center gap-8 px-4 py-10 lg:grid-cols-2 lg:gap-16 lg:px-8">
        <div className="text-center text-white lg:text-left">
          <div className="mx-auto mb-4 inline-flex rounded-2xl bg-white p-2 shadow-lg lg:mx-0">
            <img src={logoSrc} width={56} height={56} alt="" className="h-12 w-12 object-contain lg:h-14 lg:w-14" />
          </div>
          <h1 className="font-display text-2xl font-bold leading-tight sm:text-3xl lg:text-5xl">{displayName}</h1>
          {displayOdia && (
            <p lang="or" className="mt-1.5 text-sm text-white sm:text-base lg:text-lg">
              {displayOdia}
            </p>
          )}
          <span aria-hidden className="mx-auto mt-5 block h-1 w-16 rounded-full bg-gold-500 lg:mx-0" />
          <p className="mt-5 hidden max-w-md text-lg leading-relaxed text-white lg:block">{displayTagline}</p>
          <p className="mt-4 inline-block rounded-full border border-white/30 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white backdrop-blur-sm lg:mt-6">
            Library Management System
          </p>
        </div>

        <div className="mx-auto w-full max-w-md lg:mx-0 lg:justify-self-end">
          <div className="rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-white/20 sm:p-8">
            <Outlet />
          </div>
        </div>

        <p className="text-center text-xs text-white/80 lg:col-span-2">
          {displayFooter}
        </p>
      </div>
    </div>
  );
}
