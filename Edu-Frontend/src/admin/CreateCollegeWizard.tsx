import { useState } from 'react';
import './create-college.css';

export interface CreateCollegeWizardProps {
  apiBase: string;
  headers: Record<string, string>;
  existingTenants: { name: string; slug: string }[];
  masterSlug: string;
  onClose: () => void;
  onCreated: (name: string) => Promise<void> | void;
}

type LevelKey = 'off' | 'view' | 'manage' | 'full';

const MODULES = [
  { k: 'menu-sections', n: 'Menu bar', d: 'Edit the navigation menu', grp: 'Website', sens: false },
  { k: 'pages', n: 'Content pages', d: 'Edit the text, images and blocks of each page', grp: 'Website', sens: false },
  { k: 'departments', n: 'Departments', d: 'Department list and details', grp: 'Website', sens: false },
  { k: 'notices', n: 'Notices', d: 'Notice board and announcements', grp: 'Website', sens: false },
  { k: 'gallery', n: 'Gallery', d: 'Photo gallery', grp: 'Website', sens: false },
  { k: 'documents', n: 'Documents', d: 'Downloads (NAAC, NIRF, RTI, circulars)', grp: 'Website', sens: false },
  { k: 'contact-messages', n: 'Contact messages', d: 'Messages sent from the contact form', grp: 'Website', sens: false },
  { k: 'hostels', n: 'Hostels & fees', d: 'Hostels, room types, mess menu and fees', grp: 'Campus', sens: false },
  { k: 'erp', n: 'College ERP portal', d: 'Students, staff, fees, exams (holds personal data)', grp: 'Platform', sens: true },
  { k: 'library', n: 'Library LMS', d: 'Catalogue, members, circulation (holds member data)', grp: 'Platform', sens: true },
];

const SECTIONS = [
  ['Home', 'pages'], ['About Us', 'pages'], ['Administration', 'pages'], ['Academics', 'pages'], ['Admission', 'pages'],
  ['Examination', 'pages'], ['NAAC', 'pages'], ['IQAC', 'pages'], ['R&D', 'pages'], ['Library', 'library'],
  ['Alumni Cell', 'pages'], ['NIRF', 'pages'], ['OPAC', 'library'], ['Hostel', 'hostels'], ['RTI', 'pages'],
  ['Facilities', 'pages'], ['Centralized Facilities', 'pages'], ['Sports Council', 'pages'], ['Samarth Portal', 'erp'], ['Notices', 'notices'],
].map(([n, m]) => ({ n, m }));

const LEVELS: [LevelKey, string][] = [['off', 'Off'], ['view', 'View only'], ['manage', 'Add & edit'], ['full', 'Full (incl. delete)']];
const LV_ACTS: Record<LevelKey, [number, number, number, number]> = {
  off: [0, 0, 0, 0],
  view: [1, 0, 0, 0],
  manage: [1, 1, 1, 0],
  full: [1, 1, 1, 1],
};
const ACTS = ['read', 'create', 'edit', 'delete'] as const;
const ACT_LABEL = ['Read', 'Create', 'Edit', 'Delete'];

const PRESETS: Record<string, { n: string; lv: Record<string, LevelKey>; sec: (s: { n: string; m: string }) => boolean }> = {
  site: {
    n: 'Website only',
    lv: { 'menu-sections': 'manage', pages: 'manage', departments: 'manage', notices: 'manage', gallery: 'manage', documents: 'manage', 'contact-messages': 'view' },
    sec: (s) => s.m === 'pages' || s.m === 'notices',
  },
  campus: {
    n: 'Website + hostel',
    lv: { 'menu-sections': 'manage', pages: 'manage', departments: 'manage', notices: 'manage', gallery: 'manage', documents: 'manage', 'contact-messages': 'view', hostels: 'manage' },
    sec: (s) => ['pages', 'notices', 'hostels'].includes(s.m),
  },
  full: {
    n: 'Full platform',
    lv: Object.fromEntries(MODULES.map((m) => [m.k, m.sens ? 'manage' : 'full'])) as Record<string, LevelKey>,
    sec: () => true,
  },
  none: { n: 'Clear all', lv: {}, sec: () => false },
};

const PLANS: [string, string][] = [['', 'No plan (use the features as set)'], ['basic', 'Basic'], ['standard', 'Standard'], ['premium', 'Premium']];
const TYPES = ['', 'Engineering', 'Arts & Science', 'Commerce & Management', 'Medical / Pharmacy', 'Law', 'Education (B.Ed)', 'Polytechnic / Diploma', 'Other'];
const PROGRAMMES = ['B.Tech', 'B.Sc', 'B.A.', 'B.Com', 'BBA', 'BCA', 'B.Ed', 'M.Tech', 'M.Sc', 'M.A.', 'M.Com', 'MBA', 'MCA', 'Diploma', 'Ph.D'];
const DEPTS = ['Computer Science', 'Mechanical', 'Civil', 'Electrical', 'Electronics', 'Mathematics', 'Physics', 'Chemistry', 'English', 'Commerce', 'Management', 'Economics'];
const APPROVALS = ['UGC', 'AICTE', 'NAAC accredited', 'NBA accredited', 'NIRF participant', 'NCTE', 'State government approved'];
const LANGS = ['English', 'Hindi', 'Odia', 'Bengali', 'Telugu', 'Tamil', 'Marathi', 'Kannada', 'Malayalam', 'Gujarati'];
const FILETYPES: [string, string][] = [['images', 'Images (jpg, png, webp)'], ['pdf', 'PDF'], ['docs', 'Word documents'], ['sheets', 'Spreadsheets'], ['video', 'Video']];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const STEPS = ['Basics', 'Branding & website', 'Academics', 'Database & content', 'Features', 'Website menu', 'Access & security', 'Limits & review'];

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const URL_RE = /^https?:\/\/\S+\.\S+/i;
const IP_RE = /^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/;

const slugify = (t: string) =>
  t.toLowerCase().replace(/['\u2019]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63);

function initialState(masterSlug: string) {
  return {
    name: '', slug: '', user: '', pass: '', email: '', domain: '',
    code: '', type: '', address: '', city: '', state: '', phone: '', offEmail: '', website: '', affiliation: '', cpName: '', cpPhone: '', cpEmail: '',
    logoName: '', logoData: '', favName: '', tagline: '', color: '#6F0D11', lang: 'English', hours: '', fb: '', ig: '', yt: '', x: '', li: '', map: '', copyright: '',
    seoTitle: '', seoDesc: '', ga: '', cookie: false, cookieLink: '',
    yearPattern: 'Semester', startMonth: 'July', seats: '', affUni: '', naacGrade: '', nirfCode: '', customProg: '', customDept: '',
    engine: 'postgresql', template: masterSlug || 'our-college', copyFrom: '', env: 'live', backup: 'daily', retain: '30', tplSave: false, tplName: '',
    staffRole: 'Editor', fContact: true, fSearch: true, fStudent: false, loanDays: '14', fine: '', maxBooks: '', idPrefix: '', idYear: true, idDigits: '4', senderName: '', replyTo: '',
    forcePw: true, emailCreds: false, ips: '', session: '720', uploadMb: '10', approval: false, suspMsg: '', banner: '',
    plan: '', trialDays: '', expiry: '', maxUsers: '', storage: '', maxPages: '', maxNotices: '', maxGallery: '', notes: '',
    token: Math.random().toString(36).slice(2, 10),
    dnsChecked: false,
  };
}

export default function CreateCollegeWizard({
  apiBase,
  headers,
  existingTenants,
  masterSlug,
  onClose,
  onCreated,
}: CreateCollegeWizardProps) {
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState<Set<number>>(new Set());
  const [slugTouched, setSlugTouched] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [phase, setPhase] = useState<'edit' | 'run'>('edit');
  const [prog, setProg] = useState(0);
  const [apiError, setApiError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const [S, setS] = useState(() => initialState(masterSlug));
  const [lv, setLv] = useState<Record<string, LevelKey>>({ ...PRESETS.site.lv });
  const [custom, setCustom] = useState<Record<string, [number, number, number, number]>>({});
  const [openAdv, setOpenAdv] = useState<Set<string>>(new Set());
  const [sections, setSections] = useState<Set<string>>(new Set(SECTIONS.filter(PRESETS.site.sec).map((s) => s.n)));
  const [programmes, setProgrammes] = useState<Set<string>>(new Set());
  const [depts, setDepts] = useState<Set<string>>(new Set());
  const [approvals, setApprovals] = useState<Set<string>>(new Set());
  const [langs, setLangs] = useState<Set<string>>(new Set(['English']));
  const [fileTypes, setFileTypes] = useState<Set<string>>(new Set(['images', 'pdf', 'docs']));

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? '' : prev)), 2800);
  }

  function acts(k: string): [number, number, number, number] {
    return custom[k] || LV_ACTS[lv[k] || 'off'];
  }
  function levelOf(k: string): LevelKey | 'custom' {
    const a = acts(k).join('');
    for (const [key, v] of Object.entries(LV_ACTS)) {
      if (v.join('') === a) return key as LevelKey;
    }
    return 'custom';
  }
  function modOn(k: string) {
    return acts(k)[0] === 1;
  }
  function sectionOk(s: { n: string; m: string }) {
    return modOn(s.m);
  }
  function enforceSections(nextLv: Record<string, LevelKey>, nextCustom: Record<string, [number, number, number, number]>) {
    setSections((prev) => {
      const next = new Set(prev);
      for (const s of SECTIONS) {
        const a = nextCustom[s.m] || LV_ACTS[nextLv[s.m] || 'off'];
        if (next.has(s.n) && a[0] !== 1) next.delete(s.n);
      }
      return next;
    });
  }
  function setLevel(k: string, val: LevelKey) {
    const nextCustom = { ...custom };
    delete nextCustom[k];
    const nextLv = { ...lv, [k]: val };
    setCustom(nextCustom);
    setLv(nextLv);
    enforceSections(nextLv, nextCustom);
  }
  function applyPreset(pKey: string) {
    const P = PRESETS[pKey];
    setLv({ ...P.lv });
    setCustom({});
    setSections(new Set(SECTIONS.filter(P.sec).map((s) => s.n)));
    showToast(`Preset applied: ${P.n}`);
  }

  function errors(st: number): Record<string, string> {
    const e: Record<string, string> = {};
    const bad = (k: string, m: string) => { e[k] = m; };
    const reserved = new Set([...existingTenants.map((t) => t.slug), 'platform', 'admin', 'api', 'www']);
    if (st === 0) {
      if (!S.name.trim()) bad('name', 'College name is required.');
      if (!S.slug) bad('slug', 'College ID is required.');
      else if (!SLUG_RE.test(S.slug)) bad('slug', 'Lowercase letters, numbers and hyphens only.');
      else if (reserved.has(S.slug)) bad('slug', 'This ID is already used or reserved.');
      if (S.code && S.code.length > 10) bad('code', 'Max 10 characters.');
      if (!S.user.trim()) bad('user', 'Admin username is required.');
      if (S.pass.length < 8) bad('pass', 'At least 8 characters.');
      if (S.email && !EMAIL_RE.test(S.email)) bad('email', 'Enter a valid email.');
      if (S.offEmail && !EMAIL_RE.test(S.offEmail)) bad('offEmail', 'Enter a valid email.');
      if (S.cpEmail && !EMAIL_RE.test(S.cpEmail)) bad('cpEmail', 'Enter a valid email.');
      if (S.phone && !/^\+?[\d\s-]{7,16}$/.test(S.phone)) bad('phone', 'Enter a valid phone number.');
      if (S.cpPhone && !/^\+?[\d\s-]{7,16}$/.test(S.cpPhone)) bad('cpPhone', 'Enter a valid phone number.');
      if (S.website && !URL_RE.test(S.website)) bad('website', 'Start with https://');
    }
    if (st === 1) {
      if (!/^#[0-9a-f]{6}$/i.test(S.color)) bad('color', 'Use a colour like #6F0D11.');
      if (S.domain && !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(S.domain)) bad('domain', 'Enter a domain like www.college.edu.');
      for (const k of ['fb', 'ig', 'yt', 'x', 'li', 'map'] as const) {
        if (S[k] && !URL_RE.test(S[k])) bad(k, 'Start with https://');
      }
      if (S.ga && !/^(G-|UA-)[A-Z0-9-]+$/i.test(S.ga)) bad('ga', 'Looks like G-XXXXXXXXXX.');
      if (S.cookie && S.cookieLink && !URL_RE.test(S.cookieLink)) bad('cookieLink', 'Start with https://');
      if (S.seoDesc.length > 170) bad('seoDesc', 'Keep under 170 characters.');
    }
    if (st === 2 && S.seats !== '' && +S.seats < 1) bad('seats', 'Must be 1 or more.');
    if (st === 3) {
      if (S.tplSave && !S.tplName.trim()) bad('tplName', 'Give the template a name.');
      if (S.retain === '' || +S.retain < 1) bad('retain', 'Enter days to keep backups.');
    }
    if (st === 4) {
      if (!MODULES.some((m) => modOn(m.k))) bad('mods', 'Turn on at least one feature.');
      if (modOn('library') && +S.loanDays < 1) bad('loanDays', 'Must be 1 or more.');
      if (modOn('erp') && (+S.idDigits < 1 || +S.idDigits > 10)) bad('idDigits', 'Between 1 and 10.');
      if (S.replyTo && !EMAIL_RE.test(S.replyTo)) bad('replyTo', 'Enter a valid email.');
    }
    if (st === 5 && sections.size === 0) bad('sec', 'Pick at least one menu section (Home is recommended).');
    if (st === 6) {
      const bads = S.ips.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).filter((x) => !IP_RE.test(x) || x.split('/')[0].split('.').some((n) => +n > 255));
      if (bads.length) bad('ips', `Not a valid IP or range: ${bads.slice(0, 3).join(', ')}`);
      if (+S.session < 5 || +S.session > 1440) bad('session', 'Between 5 and 1440 minutes.');
      if (+S.uploadMb < 1 || +S.uploadMb > 100) bad('uploadMb', 'Between 1 and 100 MB.');
      if (S.emailCreds && !S.email) bad('emailCreds', 'Add the admin email in Basics to send credentials.');
    }
    if (st === 7) {
      for (const k of ['maxUsers', 'storage', 'maxPages', 'maxNotices', 'maxGallery'] as const) {
        if (S[k] !== '' && +S[k] < 1) bad(k, 'Must be 1 or more.');
      }
      if (S.trialDays !== '' && +S.trialDays < 1) bad('trialDays', 'Must be 1 or more.');
      if (S.expiry && new Date(S.expiry) <= new Date(new Date().toDateString())) bad('expiry', 'Pick a future date.');
    }
    return e;
  }

  const stepErr = tried.has(step) ? errors(step) : {};
  const idExample = () => (S.idPrefix || '') + (S.idYear ? new Date().getFullYear() : '') + '1'.padStart(+S.idDigits || 4, '0');

  function buildPayload(includePassword = false) {
    const resources = MODULES.filter((m) => modOn(m.k)).map((m) => m.k);
    const actions: Record<string, Record<string, boolean>> = {};
    resources.forEach((k) => {
      const a = acts(k);
      actions[k] = Object.fromEntries(ACTS.map((nm, i) => [nm, Boolean(a[i])]));
    });
    const num = (v: string) => (v === '' ? null : +v);
    const config = {
      profile: {
        code: S.code, type: S.type, address: S.address, city: S.city, state: S.state,
        phone: S.phone, official_email: S.offEmail, website: S.website, affiliation: S.affiliation,
        contact_person: { name: S.cpName, phone: S.cpPhone, email: S.cpEmail },
      },
      branding: { logo: S.logoName || null, favicon: S.favName || null, primary_color: S.color, tagline: S.tagline, default_language: S.lang, languages: [...langs] },
      website: {
        working_hours: S.hours, social: { facebook: S.fb, instagram: S.ig, youtube: S.yt, x: S.x, linkedin: S.li },
        map_url: S.map, copyright: S.copyright,
        seo: { title: S.seoTitle, description: S.seoDesc, analytics_id: S.ga },
        cookie_notice: { enabled: S.cookie, policy_url: S.cookieLink },
        flags: { contact_form: S.fContact, public_search: S.fSearch, student_login: S.fStudent },
      },
      academics: {
        programmes: [...programmes], departments: [...depts], year_pattern: S.yearPattern, year_starts: S.startMonth,
        total_seats: num(S.seats), affiliating_university: S.affUni, approvals: [...approvals], naac_grade: S.naacGrade, nirf_code: S.nirfCode,
      },
      infrastructure: {
        db_engine: S.engine, template_slug: S.template, copy_settings_from: S.copyFrom || null, environment: S.env,
        backup: { frequency: S.backup, retention_days: num(S.retain) }, save_as_template: S.tplSave ? S.tplName : null,
      },
      default_staff_role: S.staffRole,
      library_defaults: modOn('library') ? { loan_days: num(S.loanDays), fine_per_day: num(S.fine), max_books: num(S.maxBooks) } : null,
      student_id_format: modOn('erp') ? { prefix: S.idPrefix, include_year: S.idYear, digits: num(S.idDigits), example: idExample() } : null,
      notifications: { sender_name: S.senderName, reply_to: S.replyTo },
      security: {
        force_password_change: S.forcePw, email_credentials: S.emailCreds,
        ip_allowlist: S.ips.split(/[,\n]/).map((x) => x.trim()).filter(Boolean),
        session_minutes: num(S.session), upload_max_mb: num(S.uploadMb), upload_types: [...fileTypes], require_publish_approval: S.approval,
      },
      messages: { suspended_text: S.suspMsg, visitor_banner: S.banner },
      plan: S.plan || null, expires_on: S.expiry || null,
      limits: { max_users: num(S.maxUsers), max_storage_mb: num(S.storage), max_pages: num(S.maxPages), max_notices: num(S.maxNotices), max_gallery_images: num(S.maxGallery), trial_days: num(S.trialDays) },
      internal_notes: S.notes,
    };

    const allowedSections = SECTIONS.filter((s) => sections.has(s.n)).map((s) => s.n);
    return {
      name: S.name.trim(),
      slug: S.slug,
      domain: S.domain || null,
      admin_username: S.user.trim(),
      admin_password: includePassword ? S.pass : '********',
      admin_email: S.email || '',
      template_slug: S.template || masterSlug || 'our-college',
      permissions: {
        resources,
        actions,
        sections: allowedSections,
        config,
      },
    };
  }

  async function handleCreate() {
    const nextTried = new Set(tried);
    nextTried.add(step);
    for (let i = 0; i < STEPS.length; i++) {
      if (Object.keys(errors(i)).length > 0) {
        nextTried.add(i);
        setTried(nextTried);
        setStep(i);
        showToast(`Step ${i + 1} needs attention: ${STEPS[i]}`);
        return;
      }
    }
    setTried(nextTried);
    setApiError('');
    setPhase('run');
    setProg(1);

    const timer = setInterval(() => {
      setProg((p) => (p < 3 ? p + 1 : p));
    }, 700);

    try {
      const r = await fetch(`${apiBase}/platform/tenants/`, {
        method: 'POST',
        headers,
        body: JSON.stringify(buildPayload(true)),
      });
      const text = await r.text();
      let d: any = {};
      try {
        d = text ? JSON.parse(text) : {};
      } catch {
        throw new Error(`Server error (${r.status}): ${r.statusText || 'Invalid response'}`);
      }
      if (!r.ok) throw new Error(d.detail || JSON.stringify(d));
      clearInterval(timer);
      setProg(4);
      await onCreated(d.name || S.name);
    } catch (err: any) {
      clearInterval(timer);
      setPhase('edit');
      setApiError(err.message || 'Failed to create college');
      showToast(err.message || 'Failed to create college');
    }
  }

  const updateField = (k: keyof typeof S, val: any) => {
    setS((prev) => {
      const next = { ...prev, [k]: val };
      if (k === 'name' && !slugTouched) next.slug = slugify(String(val));
      if (k === 'slug') next.slug = String(val).toLowerCase().replace(/\s+/g, '-');
      return next;
    });
    if (k === 'slug') setSlugTouched(true);
    if (k === 'domain') setS((prev) => ({ ...prev, dnsChecked: false }));
  };

  const toggleSet = (setter: React.Dispatch<React.SetStateAction<Set<string>>>, val: string, extra?: () => void) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return next;
    });
    extra?.();
  };

  const inp = (k: keyof typeof S, label: string, opts: { type?: string; ph?: string; hint?: string; min?: number; max?: number } = {}) => {
    const er = stepErr[k];
    return (
      <label className={`cc-f ${er ? 'has-err' : ''}`}>
        {label}
        <input
          type={opts.type || 'text'}
          value={String(S[k] ?? '')}
          placeholder={opts.ph || ''}
          className={er ? 'bad' : ''}
          min={opts.min}
          max={opts.max}
          autoComplete={opts.type === 'password' ? 'new-password' : 'off'}
          onChange={(e) => updateField(k, e.target.value)}
        />
        {opts.hint && <small>{opts.hint}</small>}
        {er && <div className="cc-err">{er}</div>}
      </label>
    );
  };

  const area = (k: keyof typeof S, label: string, opts: { ph?: string; hint?: string } = {}) => {
    const er = stepErr[k];
    return (
      <label className={`cc-f ${er ? 'has-err' : ''}`}>
        {label}
        <textarea value={String(S[k] ?? '')} placeholder={opts.ph || ''} onChange={(e) => updateField(k, e.target.value)} />
        {opts.hint && <small>{opts.hint}</small>}
        {er && <div className="cc-err">{er}</div>}
      </label>
    );
  };

  const selField = (k: keyof typeof S, label: string, opts: (string | [string, string])[], hint?: string) => (
    <label className="cc-f">
      {label}
      <select
        value={String(S[k] ?? '')}
        onChange={(e) => {
          const val = e.target.value;
          updateField(k, val);
          if (k === 'copyFrom' && val) {
            if (val === masterSlug || val === 'our-college') applyPreset('full');
            else applyPreset('site');
          }
        }}
      >
        {opts.map((o) => {
          const [v, l] = Array.isArray(o) ? o : [o, o || 'Select...'];
          return <option key={v} value={v}>{l}</option>;
        })}
      </select>
      {hint && <small>{hint}</small>}
    </label>
  );

  const togField = (k: keyof typeof S, title: string, hint = '', err = '') => (
    <label className="cc-tg">
      <input type="checkbox" checked={Boolean(S[k])} onChange={(e) => updateField(k, e.target.checked)} />
      <span>
        <b>{title}</b>
        {hint && <small>{hint}</small>}
        {err && <div className="cc-err">{err}</div>}
      </span>
    </label>
  );

  const templateOptions: [string, string][] = existingTenants.length
    ? existingTenants.map((t) => [t.slug, `${t.name} (${t.slug})`])
    : [[masterSlug || 'our-college', `Our College (${masterSlug || 'our-college'})`]];

  const p = buildPayload(false);

  return (
    <div className="cc-backdrop">
      <div className="cc-wrap">
        <div className="cc-top">
          <div>
            <span className="cc-eyebrow">SUPER ADMIN · NEW TENANT</span>
            <h1>Create College</h1>
          </div>
          <div className="cc-top-right">
            <span className="cc-pill g">You decide what this college is allowed to have. Its admin then decides which staff can do what, inside those limits.</span>
            <button type="button" className="cc-btn" onClick={onClose}>← Back to Super Admin</button>
          </div>
        </div>

        {apiError && <div className="cc-note" style={{ borderLeft: '4px solid #B42318' }}>{apiError}</div>}

        <div className="cc-grid">
          <nav className="cc-card cc-steps">
            {STEPS.map((t, i) => {
              const bad = tried.has(i) && Object.keys(errors(i)).length > 0;
              const isDone = tried.has(i) && !bad && i !== step;
              const cls = `${phase === 'edit' && i === step ? 'on' : ''}${isDone ? ' done' : ''}`;
              return (
                <button
                  type="button"
                  key={t}
                  className={`cc-step ${cls}`}
                  disabled={phase !== 'edit'}
                  onClick={() => {
                    setTried((prev) => new Set(prev).add(step));
                    setStep(i);
                  }}
                >
                  <i>{isDone ? '✓' : bad ? '!' : i + 1}</i>
                  {t}
                </button>
              );
            })}
          </nav>

          <main className="cc-card cc-panel">
            {phase === 'run' ? (
              <div>
                <h2>{prog >= 4 ? 'College is ready' : `Creating ${S.name}...`}</h2>
                <p className="cc-sub">{prog >= 4 ? 'The admin can sign in now.' : 'Provisioning tenant database, running migrations, and copying master content.'}</p>
                <ul className="cc-prog">
                  {['Create database', 'Run migrations', 'Copy starting content', 'Activate college'].map((t, i) => (
                    <li key={t} className={i < prog ? 'ok' : i === prog ? 'run' : ''}>
                      <i>{i < prog ? '✓' : ''}</i>
                      {t}
                    </li>
                  ))}
                </ul>
                {prog >= 4 && (
                  <>
                    <div className="cc-info">
                      Sign-in address: <b>{S.domain ? S.domain : `/${S.slug}/`}</b> &nbsp;|&nbsp; username: <b>{S.user}</b>
                      {S.forcePw ? ' (must change password at first login)' : ''}
                    </div>
                    <h3 className="cc-grp">Next steps</h3>
                    <ul className="cc-ck">
                      {[
                        [S.emailCreds, 'Login details emailed to the admin', 'Send the username and sign-in address to the admin'],
                        [Boolean(S.logoName), 'Logo uploaded', 'Upload the logo in the college settings'],
                        [S.backup !== 'off', `First backup scheduled (${S.backup})`, 'Switch on backups'],
                        [!S.domain, 'Using platform address', `Verify the custom domain: ${S.domain}`],
                        [sections.size > 0, 'Menu sections set', 'Choose menu sections'],
                      ].map(([ok, d, t], idx) => (
                        <li key={idx}>
                          <span className={ok ? 'd' : 't'}>{ok ? '✓' : '○'}</span>
                          {String(ok ? d : t)}
                        </li>
                      ))}
                    </ul>
                    <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                      <button type="button" className="cc-btn solid" onClick={onClose}>Done — View Colleges</button>
                      <button
                        type="button"
                        className="cc-btn"
                        onClick={() => {
                          setS(initialState(masterSlug));
                          setTried(new Set());
                          setSlugTouched(false);
                          setStep(0);
                          setPhase('edit');
                          setProg(0);
                        }}
                      >
                        Create another college
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                {step === 0 && (
                  <>
                    <h2>Basics</h2>
                    <p className="cc-sub">Who the college is, who runs it, and how to reach them.</p>
                    <h3 className="cc-grp">College</h3>
                    <div className="cc-two">
                      {inp('name', 'College name *', { ph: "e.g. St. Xavier's College" })}
                      {inp('slug', 'College ID (slug) *', { ph: 'e.g. st-xaviers', hint: 'Used in the address and as the database name. Cannot be changed later.' })}
                    </div>
                    <div className="cc-three">
                      {inp('code', 'Short code', { ph: 'e.g. SXC' })}
                      {selField('type', 'College type', TYPES)}
                      {inp('website', 'Website', { ph: 'https://www.college.edu' })}
                    </div>
                    {inp('affiliation', 'Affiliation line (shown in the header)', { ph: 'e.g. Affiliated to ... University' })}
                    {inp('address', 'Address', { ph: 'Street, area' })}
                    <div className="cc-three">
                      {inp('city', 'City')}
                      {inp('state', 'State')}
                      {inp('phone', 'Phone', { ph: '+91 ...' })}
                    </div>
                    {inp('offEmail', 'Official email', { type: 'email', ph: 'info@college.edu' })}

                    <h3 className="cc-grp">College admin login</h3>
                    <div className="cc-two">
                      {inp('user', 'Admin username *', { ph: 'e.g. xavier_admin' })}
                      {inp('pass', 'Admin password *', { type: 'password', ph: 'At least 8 characters' })}
                    </div>
                    {inp('email', 'Admin email', { type: 'email', ph: 'admin@college.edu', hint: 'Needed if you want to email the login details.' })}

                    <h3 className="cc-grp">Contact person (for your records)</h3>
                    <p className="cc-sub" style={{ marginTop: -4 }}>The person who agreed to use the platform. Not shown on the college website.</p>
                    <div className="cc-three">
                      {inp('cpName', 'Name')}
                      {inp('cpPhone', 'Phone')}
                      {inp('cpEmail', 'Email', { type: 'email' })}
                    </div>
                  </>
                )}

                {step === 1 && (
                  <>
                    <h2>Branding &amp; website</h2>
                    <p className="cc-sub">How the college looks and what appears in the header and footer.</p>
                    <h3 className="cc-grp">Identity</h3>
                    <div className="cc-two">
                      <label className="cc-f">
                        Logo
                        <div className="cc-up">
                          <div className="cc-thumb" style={S.logoData ? { backgroundImage: `url(${S.logoData})` } : undefined} />
                          <input
                            type="file"
                            accept="image/*"
                            style={{ margin: 0 }}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const reader = new FileReader();
                              reader.onload = () => setS((prev) => ({ ...prev, logoName: f.name, logoData: String(reader.result || '') }));
                              reader.readAsDataURL(f);
                            }}
                          />
                        </div>
                        <small>PNG or SVG with a clear background works best.</small>
                      </label>
                      <label className="cc-f">
                        Favicon
                        <div className="cc-up">
                          <input
                            type="file"
                            accept="image/*"
                            style={{ margin: 0 }}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) updateField('favName', f.name);
                            }}
                          />
                        </div>
                        <small>{S.favName || 'Small square icon for the browser tab.'}</small>
                      </label>
                    </div>
                    <div className="cc-two">
                      <label className={`cc-f ${stepErr.color ? 'has-err' : ''}`}>
                        Primary colour
                        <div className="cc-up">
                          <input
                            type="color"
                            value={/^#[0-9a-f]{6}$/i.test(S.color) ? S.color : '#6F0D11'}
                            style={{ width: 56, height: 40, padding: 2, margin: 0 }}
                            onChange={(e) => updateField('color', e.target.value)}
                          />
                          <input type="text" value={S.color} style={{ margin: 0 }} onChange={(e) => updateField('color', e.target.value)} />
                        </div>
                        <small>Default is your maroon #6F0D11.</small>
                        {stepErr.color && <div className="cc-err">{stepErr.color}</div>}
                      </label>
                      {inp('tagline', 'Tagline', { ph: 'Short line under the college name' })}
                    </div>
                    {selField('lang', 'Default language', LANGS)}
                    <b style={{ color: 'var(--m)', fontSize: 13 }}>Languages the site can offer</b>
                    <div className="cc-chipset">
                      {LANGS.map((o) => (
                        <button type="button" key={o} className={`cc-chip ${langs.has(o) ? 'on' : ''}`} onClick={() => toggleSet(setLangs, o)}>
                          {o}
                        </button>
                      ))}
                    </div>

                    <h3 className="cc-grp">Header &amp; footer</h3>
                    <div className="cc-two">
                      {inp('hours', 'Working hours', { ph: 'e.g. Mon-Sat, 9:00 AM - 5:00 PM' })}
                      {inp('map', 'Map link', { ph: 'https://maps.google.com/...' })}
                    </div>
                    <div className="cc-three">
                      {inp('fb', 'Facebook', { ph: 'https://' })}
                      {inp('ig', 'Instagram', { ph: 'https://' })}
                      {inp('yt', 'YouTube', { ph: 'https://' })}
                    </div>
                    <div className="cc-two">
                      {inp('x', 'X (Twitter)', { ph: 'https://' })}
                      {inp('li', 'LinkedIn', { ph: 'https://' })}
                    </div>
                    {inp('copyright', 'Copyright line', { ph: 'e.g. College name. All rights reserved.' })}

                    <h3 className="cc-grp">Search &amp; privacy</h3>
                    {inp('seoTitle', 'Site title (search engines)', { ph: 'College name - City' })}
                    {area('seoDesc', 'Site description', { ph: 'One or two sentences about the college', hint: `${S.seoDesc.length}/170 characters` })}
                    {inp('ga', 'Google Analytics ID', { ph: 'G-XXXXXXXXXX' })}
                    {togField('cookie', 'Show cookie & privacy notice', 'Visitors see a banner on first visit.')}
                    {S.cookie && inp('cookieLink', 'Privacy policy link', { ph: 'https://' })}

                    <h3 className="cc-grp">Custom domain</h3>
                    {inp('domain', 'Domain', { ph: 'www.college.edu', hint: 'Leave empty to use the college ID on the platform address.' })}
                    {S.domain && !errors(1).domain && (
                      <div className="cc-info">
                        Ask the college to add these DNS records, then press Check.
                        <table className="cc-dns">
                          <thead><tr><th>Type</th><th>Name</th><th>Value</th></tr></thead>
                          <tbody>
                            <tr><td>CNAME</td><td>{S.domain.split('.').length > 2 ? S.domain.split('.')[0] : '@'}</td><td><code>{S.slug || 'college'}.your-platform.example</code></td></tr>
                            <tr><td>TXT</td><td>_verify</td><td><code>verify-{S.token}</code></td></tr>
                          </tbody>
                        </table>
                        <button type="button" className="cc-btn sm" onClick={() => updateField('dnsChecked', true)}>Check DNS</button>
                        <span style={{ marginLeft: 8, color: 'var(--muted)' }}>
                          {S.dnsChecked ? 'Not found yet. DNS can take up to 24 hours. You can create the college now and verify later.' : 'Not checked'}
                        </span>
                      </div>
                    )}
                  </>
                )}

                {step === 2 && (
                  <>
                    <h2>Academics</h2>
                    <p className="cc-sub">Programmes, departments and recognitions. These fill the Academics, Admission, NAAC and NIRF pages with the right headings.</p>
                    <h3 className="cc-grp">Programmes &amp; departments</h3>
                    <b style={{ color: 'var(--m)', fontSize: 13 }}>Programmes offered</b>
                    <div className="cc-chipset">
                      {[...PROGRAMMES, ...[...programmes].filter((x) => !PROGRAMMES.includes(x))].map((o) => (
                        <button type="button" key={o} className={`cc-chip ${programmes.has(o) ? 'on' : ''}`} onClick={() => toggleSet(setProgrammes, o)}>{o}</button>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 8, margin: '-4px 0 14px' }}>
                      <input type="text" placeholder="Add another..." value={S.customProg} style={{ margin: 0 }} onChange={(e) => updateField('customProg', e.target.value)} />
                      <button type="button" className="cc-btn sm" onClick={() => { if (S.customProg.trim()) { setProgrammes((p0) => new Set(p0).add(S.customProg.trim())); updateField('customProg', ''); } }}>Add</button>
                    </div>

                    <b style={{ color: 'var(--m)', fontSize: 13 }}>Departments to create now</b>
                    <div className="cc-chipset">
                      {[...DEPTS, ...[...depts].filter((x) => !DEPTS.includes(x))].map((o) => (
                        <button type="button" key={o} className={`cc-chip ${depts.has(o) ? 'on' : ''}`} onClick={() => toggleSet(setDepts, o)}>{o}</button>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 8, margin: '-4px 0 14px' }}>
                      <input type="text" placeholder="Add another..." value={S.customDept} style={{ margin: 0 }} onChange={(e) => updateField('customDept', e.target.value)} />
                      <button type="button" className="cc-btn sm" onClick={() => { if (S.customDept.trim()) { setDepts((p0) => new Set(p0).add(S.customDept.trim())); updateField('customDept', ''); } }}>Add</button>
                    </div>

                    <div className="cc-three">
                      {selField('yearPattern', 'Academic pattern', ['Semester', 'Annual', 'Trimester'])}
                      {selField('startMonth', 'Academic year starts', MONTHS)}
                      {inp('seats', 'Total intake (optional)', { type: 'number', min: 1, ph: 'Seats' })}
                    </div>

                    <h3 className="cc-grp">Approvals &amp; recognitions</h3>
                    {inp('affUni', 'Affiliating university', { ph: 'Name of the university' })}
                    <b style={{ color: 'var(--m)', fontSize: 13 }}>Approvals held</b>
                    <div className="cc-chipset">
                      {APPROVALS.map((o) => (
                        <button type="button" key={o} className={`cc-chip ${approvals.has(o) ? 'on' : ''}`} onClick={() => toggleSet(setApprovals, o)}>{o}</button>
                      ))}
                    </div>
                    <div className="cc-two">
                      {approvals.has('NAAC accredited') && inp('naacGrade', 'NAAC grade', { ph: 'As on the certificate' })}
                      {approvals.has('NIRF participant') && inp('nirfCode', 'NIRF institute code', { ph: 'e.g. IR-...' })}
                    </div>
                  </>
                )}

                {step === 3 && (
                  <>
                    <h2>Database &amp; starting content</h2>
                    <p className="cc-sub">Where this college's data lives, what it starts with, and how it is protected.</p>
                    <h3 className="cc-grp">Database engine</h3>
                    <div className="cc-opts">
                      <div className={`cc-opt ${S.engine === 'sqlite' ? 'sel' : ''}`} onClick={() => updateField('engine', 'sqlite')}>
                        <span className="cc-pill">Lightweight</span>
                        <b>SQLite</b>
                        <span className="cc-opt-desc">One file per college. Best for small standalone sites.</span>
                      </div>
                      <div className={`cc-opt ${S.engine === 'postgresql' ? 'sel' : ''}`} onClick={() => updateField('engine', 'postgresql')}>
                        <span className="cc-pill w">Active engine</span>
                        <b>PostgreSQL</b>
                        <span className="cc-opt-desc">Own isolated database on PostgreSQL server. Recommended for multi-college ERP &amp; CMS.</span>
                      </div>
                    </div>
                    <div className="cc-info">Each college gets its <b>own separate database</b>.</div>

                    <h3 className="cc-grp">Starting content</h3>
                    <div className="cc-two">
                      {selField('template', 'Copy pages and content from', templateOptions, 'Menu, pages, departments, notices, gallery, documents and hostels are copied once.')}
                      {selField('copyFrom', 'Copy features & menu choices from', [['', 'Do not copy'], ...templateOptions], "Fills steps 5 and 6 with that college's settings. You can still change them.")}
                    </div>

                    <h3 className="cc-grp">Environment &amp; backups</h3>
                    <div className="cc-three">
                      {selField('env', 'Environment', [['demo', 'Demo (can be deleted)'], ['trial', 'Trial'], ['live', 'Live']], 'Lets you clear demos later without touching live colleges.')}
                      {selField('backup', 'Backup', [['daily', 'Daily'], ['weekly', 'Weekly'], ['off', 'Off']])}
                      {inp('retain', 'Keep backups (days)', { type: 'number', min: 1 })}
                    </div>
                    {S.engine === 'sqlite' && S.backup === 'off' && <div className="cc-note">SQLite colleges store everything in one file. Switching backups off is risky.</div>}
                    {togField('tplSave', 'Save these settings as a template', 'Reuse the features, menu and limits for future colleges.')}
                    {S.tplSave && inp('tplName', 'Template name', { ph: 'e.g. Autonomous college package' })}
                  </>
                )}

                {step === 4 && (
                  <>
                    <h2>Features this college can use</h2>
                    <p className="cc-sub">This is the <b>ceiling</b>. The college admin can give staff less than this, never more.</p>
                    {stepErr.mods && <div className="cc-note">{stepErr.mods}</div>}
                    <div className="cc-presets">
                      <span>Start from</span>
                      {(['site', 'campus', 'full', 'none'] as const).map((pk) => (
                        <button type="button" key={pk} className="cc-btn sm" onClick={() => applyPreset(pk)}>{PRESETS[pk].n}</button>
                      ))}
                    </div>
                    {(['Website', 'Campus', 'Platform'] as const).map((g) => (
                      <div key={g}>
                        <div style={{ margin: '14px 0 2px' }}><span className="cc-eyebrow">{g.toUpperCase()}</span></div>
                        {MODULES.filter((m) => m.grp === g).map((m) => {
                          const cur = levelOf(m.k);
                          const isOpen = openAdv.has(m.k);
                          const curActs = acts(m.k);
                          return (
                            <div className="cc-mod" key={m.k}>
                              <div>
                                <b>{m.n}</b> {m.sens && <span className="cc-pill w">personal data</span>}
                                <small>{m.d}</small>
                              </div>
                              <div className="cc-seg">
                                {LEVELS.map(([v, l]) => (
                                  <button type="button" key={v} className={`${cur === v ? 'on' : ''} ${v === 'off' ? 'off' : ''}`} onClick={() => setLevel(m.k, v)}>
                                    {l}
                                  </button>
                                ))}
                                {cur === 'custom' && <button type="button" className="on">Custom</button>}
                              </div>
                              <div style={{ gridColumn: '1 / -1', marginTop: -6 }}>
                                <button
                                  type="button"
                                  className="cc-link"
                                  onClick={() => setOpenAdv((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(m.k)) next.delete(m.k); else next.add(m.k);
                                    return next;
                                  })}
                                >
                                  {isOpen ? 'Hide' : 'Fine-tune'} individual actions
                                </button>
                              </div>
                              {isOpen && (
                                <div className="cc-adv">
                                  {ACTS.map((_a, i) => (
                                    <label key={i}>
                                      <input
                                        type="checkbox"
                                        checked={Boolean(curActs[i])}
                                        onChange={(e) => {
                                          const nextA = [...curActs] as [number, number, number, number];
                                          nextA[i] = e.target.checked ? 1 : 0;
                                          if (i > 0 && e.target.checked) nextA[0] = 1;
                                          if (i === 0 && !e.target.checked) nextA.fill(0);
                                          const nextCustom = { ...custom, [m.k]: nextA };
                                          setCustom(nextCustom);
                                          enforceSections(lv, nextCustom);
                                        }}
                                      />
                                      {ACT_LABEL[i]}
                                    </label>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                    <div className="cc-info" style={{ marginTop: 14 }}><b>Tip:</b> keep <b>Delete</b> off for new colleges and switch personal-data modules on only when needed.</div>

                    <h3 className="cc-grp">Staff defaults</h3>
                    {selField('staffRole', 'Default role for new staff', ['Viewer', 'Editor', 'Manager'], 'The college admin can change this per person, within the limits above.')}

                    <h3 className="cc-grp">Website switches</h3>
                    {togField('fContact', 'Contact form', 'Visitors can send messages (needs Contact messages on).')}
                    {togField('fSearch', 'Public site search')}
                    {togField('fStudent', 'Student login link on the website', 'Shows a login button that goes to the ERP portal (needs ERP on).')}

                    {modOn('library') && (
                      <>
                        <h3 className="cc-grp">Library defaults</h3>
                        <div className="cc-three">
                          {inp('loanDays', 'Loan period (days)', { type: 'number', min: 1 })}
                          {inp('fine', 'Fine per day', { type: 'number', min: 0, ph: '0' })}
                          {inp('maxBooks', 'Max books per member', { type: 'number', min: 1, ph: 'Unlimited' })}
                        </div>
                      </>
                    )}
                    {modOn('erp') && (
                      <>
                        <h3 className="cc-grp">Student ID format</h3>
                        <div className="cc-three">
                          {inp('idPrefix', 'Prefix', { ph: 'e.g. SXC' })}
                          {inp('idDigits', 'Number digits', { type: 'number', min: 1, max: 10 })}
                          <div>{togField('idYear', 'Include year')}</div>
                        </div>
                        <div className="cc-info">Example: <b>{idExample()}</b></div>
                      </>
                    )}

                    <h3 className="cc-grp">Notification sender</h3>
                    <div className="cc-two">
                      {inp('senderName', 'Sender name', { ph: "e.g. St. Xavier's College" })}
                      {inp('replyTo', 'Reply-to email', { type: 'email', ph: 'office@college.edu' })}
                    </div>
                  </>
                )}

                {step === 5 && (
                  <>
                    <h2>Website menu sections</h2>
                    <p className="cc-sub">Which top-level sections appear on this college's website. A section is locked if the feature it needs is off.</p>
                    {stepErr.sec && <div className="cc-note">{stepErr.sec}</div>}
                    <div className="cc-presets">
                      <button type="button" className="cc-btn sm" onClick={() => setSections(new Set(SECTIONS.filter(sectionOk).map((s) => s.n)))}>Select all available</button>
                      <button type="button" className="cc-btn sm" onClick={() => setSections(new Set(SECTIONS.filter((s) => s.n === 'Home' && sectionOk(s)).map((s) => s.n)))}>Home only</button>
                      <span style={{ marginLeft: 'auto', fontWeight: 500, color: 'var(--muted)' }}>{sections.size} of {SECTIONS.length} selected</span>
                    </div>
                    <div className="cc-secs">
                      {SECTIONS.map((s) => {
                        const ok = sectionOk(s);
                        const isSel = sections.has(s.n);
                        const need = MODULES.find((m) => m.k === s.m)?.n || s.m;
                        return (
                          <label key={s.n} className={`cc-sec ${isSel ? 'sel' : ''} ${ok ? '' : 'lock'}`}>
                            <input
                              type="checkbox"
                              checked={isSel}
                              disabled={!ok}
                              onChange={() => toggleSet(setSections, s.n)}
                            />
                            <span>
                              {s.n}
                              {!ok && <small>Needs: {need}</small>}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </>
                )}

                {step === 6 && (
                  <>
                    <h2>Access &amp; security</h2>
                    <p className="cc-sub">How the admin signs in, what can be uploaded, and what visitors see when the college is paused.</p>
                    <h3 className="cc-grp">Admin account</h3>
                    {togField('forcePw', 'Ask the admin to change the password at first login', 'Recommended, since you set the first password.')}
                    {togField('emailCreds', 'Email the login details to the admin', 'Sends the username and sign-in address (not the password) to the admin email.', stepErr.emailCreds)}

                    <h3 className="cc-grp">Sign-in protection</h3>
                    {area('ips', 'Allowed IP addresses for admin login (optional)', { ph: 'One per line or comma-separated, e.g. 203.0.113.5 or 203.0.113.0/24', hint: 'Empty = allowed from anywhere. A wrong list can lock the admin out.' })}
                    {inp('session', 'Session timeout (minutes)', { type: 'number', min: 5, max: 1440, hint: '720 = 12 hours (your current login length).' })}

                    <h3 className="cc-grp">Uploads</h3>
                    {inp('uploadMb', 'Largest upload (MB)', { type: 'number', min: 1, max: 100 })}
                    <b style={{ color: 'var(--m)', fontSize: 13 }}>Allowed file types</b>
                    <div className="cc-chipset">
                      {FILETYPES.map(([k, label]) => (
                        <button type="button" key={k} className={`cc-chip ${fileTypes.has(k) ? 'on' : ''}`} onClick={() => toggleSet(setFileTypes, k)}>{label}</button>
                      ))}
                    </div>

                    <h3 className="cc-grp">Publishing</h3>
                    {togField('approval', 'Require your approval before edits go live', 'Good for new or trial colleges. Staff edits wait until you approve them.')}

                    <h3 className="cc-grp">Messages to visitors</h3>
                    {area('banner', 'Notice banner on the college website (optional)', { ph: 'e.g. Admissions open for 2027' })}
                    {area('suspMsg', 'Text shown when the college is paused or expired', { ph: 'e.g. This website is temporarily unavailable. Please contact the college office.' })}
                  </>
                )}

                {step === 7 && (
                  <>
                    <h2>Limits &amp; review</h2>
                    <p className="cc-sub">Optional limits, internal notes, then a final check.</p>
                    <h3 className="cc-grp">Plan &amp; validity</h3>
                    <div className="cc-three">
                      {selField('plan', 'Plan', PLANS, 'Billing is not connected yet.')}
                      {inp('trialDays', 'Free trial (days)', { type: 'number', min: 1, ph: 'e.g. 30' })}
                      {inp('expiry', 'Access ends on', { type: 'date', hint: 'Becomes read-only after this date. Empty = no end.' })}
                    </div>
                    <h3 className="cc-grp">Usage limits</h3>
                    <div className="cc-three">
                      {inp('maxUsers', 'Max staff users', { type: 'number', min: 1, ph: 'Unlimited' })}
                      {inp('storage', 'Max storage (MB)', { type: 'number', min: 1, ph: 'Unlimited' })}
                      {inp('maxPages', 'Max content pages', { type: 'number', min: 1, ph: 'Unlimited' })}
                    </div>
                    <div className="cc-two">
                      {inp('maxNotices', 'Max notices', { type: 'number', min: 1, ph: 'Unlimited' })}
                      {inp('maxGallery', 'Max gallery images', { type: 'number', min: 1, ph: 'Unlimited' })}
                    </div>
                    <h3 className="cc-grp">Internal notes</h3>
                    {area('notes', 'Notes (only you can see these)', { ph: 'e.g. Agreed 30-day trial. Wants PostgreSQL later.' })}

                    <h3 className="cc-grp">Review</h3>
                    <div className="cc-rev">
                      <div className="cc-card"><h3>College</h3>{p.name || '-'} · <code>{p.slug || '-'}</code><br />{S.city}{S.city && S.state ? ', ' : ''}{S.state}<br />Admin: {p.admin_username || '-'}</div>
                      <div className="cc-card"><h3>Infrastructure</h3>{S.engine === 'sqlite' ? 'SQLite' : 'PostgreSQL'} · {S.env}<br />Backup: {S.backup}, keep {S.retain} days</div>
                      <div className="cc-card"><h3>Academics</h3>{programmes.size} programmes · {depts.size} departments<br />{[...approvals].join(', ') || 'No approvals listed'}</div>
                      <div className="cc-card"><h3>Access</h3>{p.permissions.resources.length} features · {p.permissions.sections.length} menu sections<br />{S.approval ? 'Edits need your approval' : 'Edits go live directly'}</div>
                    </div>
                    <button type="button" className="cc-link" onClick={() => setShowJson((j) => !j)}>{showJson ? 'Hide' : 'Show'} request sent to the server</button>
                    {showJson && <pre className="cc-pre">{JSON.stringify(p, null, 2)}</pre>}
                  </>
                )}

                <div className="cc-nav">
                  <button type="button" className="cc-btn" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Back</button>
                  {step < STEPS.length - 1 ? (
                    <button
                      type="button"
                      className="cc-btn solid"
                      onClick={() => {
                        setTried((prev) => new Set(prev).add(step));
                        if (Object.keys(errors(step)).length > 0) {
                          showToast('Please fix the highlighted fields');
                          return;
                        }
                        setStep((s) => s + 1);
                      }}
                    >
                      Continue
                    </button>
                  ) : (
                    <button type="button" className="cc-btn solid" onClick={handleCreate}>Create College</button>
                  )}
                </div>
              </>
            )}
          </main>

          <aside className="cc-card cc-sum">
            <h3>Summary</h3>
            <dl>
              <dt>College</dt>
              <dd>{S.name || 'Not named yet'}{S.code ? ` (${S.code})` : ''}</dd>
              <dt>Address</dt>
              <dd>{S.slug ? `/${S.slug}/` : '-'}{S.domain ? <><br />{S.domain}</> : null}</dd>
              <dt>Database · Environment</dt>
              <dd>{S.engine === 'sqlite' ? 'SQLite' : 'PostgreSQL'} · {S.env}</dd>
              <dt>Academics</dt>
              <dd>{programmes.size} programmes · {depts.size} departments</dd>
              <dt>Features ({p.permissions.resources.length})</dt>
              <dd>
                <div className="cc-chips">
                  {MODULES.filter((m) => modOn(m.k)).map((m) => <span key={m.k} className="cc-pill g">{m.n}</span>)}
                  {!MODULES.some((m) => modOn(m.k)) && <span style={{ color: 'var(--muted)', fontWeight: 400 }}>None</span>}
                </div>
              </dd>
              <dt>Can delete</dt>
              <dd>{MODULES.filter((m) => acts(m.k)[3]).map((m) => m.n).join(', ') || 'Nothing'}</dd>
              <dt>Menu sections</dt>
              <dd>{sections.size} of {SECTIONS.length}</dd>
              <dt>Security</dt>
              <dd>{S.forcePw ? 'Password change at first login' : 'No forced change'}{S.approval ? ' · publish approval' : ''}</dd>
              <dt>Ends</dt>
              <dd>{S.expiry || 'No end date'}</dd>
              <dt>Limits</dt>
              <dd>{S.maxUsers || 'Unlimited'} users · {S.storage ? `${S.storage} MB` : 'unlimited storage'}</dd>
            </dl>
          </aside>
        </div>
      </div>

      {toastMsg && (
        <div style={{ position: 'fixed', bottom: 18, left: '50%', transform: 'translateX(-50%)', background: 'var(--m,#6F0D11)', color: '#fff', padding: '10px 16px', borderRadius: 10, fontWeight: 500, zIndex: 70 }}>
          {toastMsg}
        </div>
      )}
    </div>
  );
}
