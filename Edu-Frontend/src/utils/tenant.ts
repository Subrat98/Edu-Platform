const RESERVED_ROOT_SEGMENTS = new Set([
  '',
  'about',
  'administration',
  'academics',
  'admission',
  'examination',
  'extension-activities',
  'more',
  'naac',
  'iqac',
  'research',
  'library',
  'alumni',
  'cells-centers',
  'privacy',
  'terms',
  'sitemap',
  'hostel',
  'notices',
  'contact',
  'search',
  'admin',
  'super-admin',
  'portal',
  'lms',
]);

export function getPathTenantSlug(): string | null {
  if (typeof window === 'undefined') return null;
  const first = window.location.pathname.split('/').filter(Boolean)[0]?.toLowerCase() || '';
  if (first && !RESERVED_ROOT_SEGMENTS.has(first)) {
    return first;
  }
  return null;
}

export function tenantPath(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  const slug = getPathTenantSlug();
  return slug ? `/${slug}${clean}` : clean;
}

export function getActiveTenantSlug(): string {
  if (typeof window !== 'undefined') {
    const pathSlug = getPathTenantSlug();
    if (pathSlug) {
      sessionStorage.setItem('preview_tenant_slug', pathSlug);
      return pathSlug;
    }
    const params = new URLSearchParams(window.location.search);
    const qTenant = params.get('tenant')?.trim().toLowerCase();
    if (qTenant) {
      sessionStorage.setItem('preview_tenant_slug', qTenant);
      return qTenant;
    }
    const preview = sessionStorage.getItem('preview_tenant_slug');
    if (preview) return preview;
    const saved = localStorage.getItem('college_tenant_slug');
    if (saved) return saved;
  }
  return 'our-college';
}
