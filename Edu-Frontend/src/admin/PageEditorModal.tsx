import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2, X } from 'lucide-react';
import type { BlockType, DesignedPageData, PageBlock } from '../types/pageBlocks';
import { parsePageContent, plainTextToBlocks } from '../types/pageBlocks';
import { AboutView } from '../pages/About';
import ImageCropModal, { type AspectPreset } from './ImageCropModal';
import '../styles/page-editor.css';

interface MenuSectionItem {
  id?: number;
  slug?: string;
  label: string;
  title?: string;
  link?: string;
  sort_order?: number;
  is_active?: boolean;
}

interface PageEditorModalProps {
  form: Record<string, any>;
  allPages: Record<string, any>[];
  menuSections: MenuSectionItem[];
  tenantSlug: string;
  apiBase: string;
  token: string;
  busy: boolean;
  onChangeForm: (patch: Record<string, any>) => void;
  onSelectPage: (row: Record<string, any>) => void;
  onSave: (publishOverride?: boolean) => void;
  onRefresh?: () => Promise<void>;
  onClose: () => void;
}

const uid = () => `blk-${Math.random().toString(36).slice(2, 8)}`;

const TYPES: { type: BlockType; label: string }[] = [
  { type: 'hero', label: 'Hero banner' },
  { type: 'heading', label: 'Heading' },
  { type: 'text', label: 'Text' },
  { type: 'image', label: 'Image' },
  { type: 'list', label: 'List' },
  { type: 'cards', label: 'Cards' },
  { type: 'stats', label: 'Stats' },
  { type: 'quote', label: 'Quote' },
  { type: 'timeline', label: 'Steps / timeline' },
  { type: 'button', label: 'Button' },
  { type: 'documents', label: 'Documents' },
];

const TEMPLATES: { id: string; name: string; desc: string; build: (t: string) => PageBlock[] }[] = [
  {
    id: 'department-overview',
    name: 'Department / Hero Overview',
    desc: 'Hero banner, intro text, cards, and action button',
    build: (title) => [
      { id: uid(), type: 'hero', title: title || 'Overview', subtitle: 'Excellence in higher education, research, and student development.', image: '', buttonText: 'View Notices', link: '/notices' },
      { id: uid(), type: 'heading', title: 'About' },
      { id: uid(), type: 'text', text: 'Describe the vision, faculty, programmes, and facilities in detail here.' },
      { id: uid(), type: 'cards', title: 'Key Highlights', cards: [{ title: 'Academic Programmes', text: 'UG, PG, and research opportunities.' }, { title: 'Student Support', text: 'Mentoring, library, and career guidance.' }] },
    ],
  },
  {
    id: 'info-notice',
    name: 'Info & Action Button',
    desc: 'Clean informational page with guidelines and action button',
    build: (title) => [
      { id: uid(), type: 'heading', title: title || 'Guidelines & Information' },
      { id: uid(), type: 'text', text: 'Official instructions, circulars, and helpful information for students and staff.' },
      { id: uid(), type: 'list', title: 'Procedure & Checklist', items: ['Step 1: Review eligibility criteria', 'Step 2: Keep required documents ready', 'Step 3: Submit before the deadline'] },
      { id: uid(), type: 'button', buttonText: 'Contact Office', link: '/contact' },
    ],
  },
  { id: 'blank', name: 'Blank Canvas', desc: 'Start empty and add only the blocks you need', build: () => [] },
];

function blockSummary(b: PageBlock): string {
  return b.title || b.buttonText || (b.text || '').slice(0, 60) || (b.cards ? `${b.cards.length} cards` : '') || (b.stats ? `${b.stats.length} stats` : '') || (b.items ? `${b.items.length} items` : '') || (b.timeline ? `${b.timeline.length} steps` : '') || b.documentsCategory || '(empty)';
}

export default function PageEditorModal({
  form,
  allPages,
  menuSections,
  tenantSlug,
  apiBase,
  token,
  busy,
  onChangeForm,
  onSelectPage,
  onSave,
  onRefresh,
  onClose,
}: PageEditorModalProps) {
  const [tab, setTab] = useState<'content' | 'settings'>('content');
  const [view, setView] = useState<'desktop' | 'mobile' | 'json'>('desktop');
  const [search, setSearch] = useState('');
  const [template, setTemplate] = useState('custom');
  const [blocks, setBlocks] = useState<PageBlock[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [cropJob, setCropJob] = useState<{ file: File; keyId: string; onUrl: (url: string) => void; aspect: AspectPreset; w?: number; h?: number; label?: string } | null>(null);
  const [saveNotice, setSaveNotice] = useState('');
  const [savingAll, setSavingAll] = useState(false);
  const [dirtyPages, setDirtyPages] = useState<Record<string, Record<string, any>>>({});
  const [dirtyMenus, setDirtyMenus] = useState<Record<string, { slug: string; title: string; link: string; sort_order: number; is_active: boolean }>>({});
  const [menuSecDraft, setMenuSecDraft] = useState<{ slug: string; title: string; link: string; sort_order: number; is_active: boolean } | null>(null);
  const [menuSecDirty, setMenuSecDirty] = useState(false);
  const [settingsPublishChanged, setSettingsPublishChanged] = useState(false);

  const pageKey = String(form.slug || '__new__');

  function patchForm(patch: Record<string, any>) {
    setDirty(true);
    setSaveNotice('');
    setDirtyPages((prev) => ({
      ...prev,
      [pageKey]: { ...(prev[pageKey] || form), ...patch },
    }));
    onChangeForm(patch);
  }

  useEffect(() => {
    const secSlug = String(form.section || '');
    if (secSlug && dirtyMenus[secSlug]) {
      setMenuSecDraft(dirtyMenus[secSlug]);
      setMenuSecDirty(true);
      return;
    }
    const match = menuSections.find((s) => (s.slug || String(s.id || '')) === secSlug);
    if (match) {
      setMenuSecDraft({
        slug: match.slug || String(match.id || ''),
        title: match.title || match.label || '',
        link: match.link || '',
        sort_order: match.sort_order ?? 0,
        is_active: match.is_active !== false,
      });
    } else {
      setMenuSecDraft(null);
    }
    setMenuSecDirty(false);
  }, [form.section, menuSections]);

  async function refreshAccessToken(): Promise<string | null> {
    const refreshTok = localStorage.getItem('platform_super_refresh_token') || localStorage.getItem('college_admin_refresh_token');
    if (!refreshTok) return null;
    try {
      const r = await fetch(`${apiBase.replace(/\/cms\/?$/, '')}/auth/token/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-Slug': tenantSlug },
        body: JSON.stringify({ refresh: refreshTok }),
      });
      if (!r.ok) return null;
      const d = await r.json();
      if (d?.access) {
        if (localStorage.getItem('platform_super_token')) localStorage.setItem('platform_super_token', d.access);
        if (localStorage.getItem('college_admin_token')) localStorage.setItem('college_admin_token', d.access);
        localStorage.setItem(`college_admin_token_${tenantSlug}`, d.access);
        return d.access;
      }
    } catch {}
    return null;
  }

  async function fetchWithAuth(url: string, init: RequestInit): Promise<Response> {
    let activeToken = token;
    const makeHeaders = (tok: string) => ({
      ...(init.headers as Record<string, string> || {}),
      Authorization: `Bearer ${tok}`,
      'X-Tenant-Slug': tenantSlug,
    });
    let res = await fetch(url, { ...init, headers: makeHeaders(activeToken) });
    if (res.status === 401) {
      const nextTok = await refreshAccessToken();
      if (nextTok) {
        activeToken = nextTok;
        res = await fetch(url, { ...init, headers: makeHeaders(activeToken) });
      }
    }
    return res;
  }

  async function handleSaveWithMenuSection(publishOverride?: boolean) {
    setUploadError('');
    setSaveNotice('');
    setSavingAll(true);
    try {
      const menusToSave = { ...dirtyMenus };
      if (menuSecDirty && menuSecDraft?.slug) {
        menusToSave[menuSecDraft.slug] = menuSecDraft;
      }
      for (const sec of Object.values(menusToSave)) {
        if (!sec?.slug) continue;
        const res = await fetchWithAuth(`${apiBase}/menu-sections/${encodeURIComponent(sec.slug)}/`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: sec.title,
            link: sec.link,
            sort_order: Number(sec.sort_order) || 0,
            is_active: sec.is_active,
          }),
        });
        if (!res.ok) {
          if (res.status === 401) throw new Error('Session expired. Please sign out and sign in again.');
          const errData = await res.json().catch(() => null);
          throw new Error(errData ? JSON.stringify(errData) : `Failed to update menu bar "${sec.slug}"`);
        }
      }

      const pagesToSave: Record<string, Record<string, any>> = { ...dirtyPages };
      if (!pagesToSave[pageKey]) {
        pagesToSave[pageKey] = { ...form };
      }

      const entries = Object.entries(pagesToSave);
      for (const [origKey, pgData] of entries) {
        const payload = { ...pgData };
        if (publishOverride !== undefined) {
          if (origKey === pageKey && settingsPublishChanged) {
            // Respect explicit visibility toggle in Page settings
          } else {
            payload.is_published = publishOverride;
          }
        }
        if (!payload.slug && payload.title) {
          payload.slug = String(payload.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        }
        const isExisting = origKey !== '__new__' && Boolean(pgData.id || origKey);
        const url = isExisting ? `${apiBase}/pages/${encodeURIComponent(origKey)}/` : `${apiBase}/pages/`;
        const res = await fetchWithAuth(url, {
          method: isExisting ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          if (res.status === 401) throw new Error('Session expired. Please sign out and sign in again.');
          const errData = await res.json().catch(() => null);
          throw new Error(errData ? JSON.stringify(errData) : `Failed to save page "${payload.title || origKey}"`);
        }
      }

      if (publishOverride !== undefined && !settingsPublishChanged) {
        onChangeForm({ is_published: publishOverride });
      }
      setDirtyPages({});
      setDirtyMenus({});
      setMenuSecDirty(false);
      setDirty(false);
      setSettingsPublishChanged(false);
      if (onRefresh) {
        await onRefresh();
      } else {
        onSave(publishOverride);
      }
      setSaveNotice(`Saved ${entries.length} ${entries.length === 1 ? 'page' : 'pages'}`);
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to save changes');
    } finally {
      setSavingAll(false);
    }
  }

  useEffect(() => {
    const parsed = parsePageContent(form.content || '');
    if (parsed) {
      setTemplate(parsed.template || 'custom');
      setBlocks(parsed.blocks);
      setOpenId((prev) => (prev && parsed.blocks.some((b) => b.id === prev) ? prev : parsed.blocks[0]?.id || null));
    } else {
      const fb = plainTextToBlocks(form.content || '');
      setTemplate('custom');
      setBlocks(fb);
      setOpenId(fb[0]?.id || null);
    }
    setDirty(false);
    setSettingsPublishChanged(false);
  }, [form.slug]);

  function commit(nextBlocks: PageBlock[], nextTpl = template) {
    setBlocks(nextBlocks);
    setTemplate(nextTpl);
    const data: DesignedPageData = { version: 1, template: nextTpl, blocks: nextBlocks };
    patchForm({ content: JSON.stringify(data) });
  }

  function updateBlock(id: string, patch: Partial<PageBlock>) {
    commit(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }

  function addBlock(type: BlockType) {
    const base: Record<BlockType, PageBlock> = {
      hero: { id: uid(), type: 'hero', title: form.title || 'New banner', subtitle: '', image: '', buttonText: '', link: '' },
      heading: { id: uid(), type: 'heading', title: 'New heading' },
      text: { id: uid(), type: 'text', text: '' },
      image: { id: uid(), type: 'image', image: '', caption: '', align: 'center' },
      list: { id: uid(), type: 'list', title: '', items: ['First item'] },
      cards: { id: uid(), type: 'cards', title: '', cards: [{ title: 'Card title', text: 'Card text', image: '' }] },
      stats: { id: uid(), type: 'stats', stats: [{ value: '0', label: 'Label' }] },
      quote: { id: uid(), type: 'quote', title: 'A short quote', subtitle: 'Who said it' },
      timeline: { id: uid(), type: 'timeline', title: '', timeline: [{ year: 'Step 1', title: 'Step', text: 'Describe the step' }] },
      button: { id: uid(), type: 'button', buttonText: 'Click here', link: '/' },
      documents: { id: uid(), type: 'documents', title: 'Documents', documentsCategory: 'nirf' },
    };
    const nb = base[type];
    setOpenId(nb.id);
    commit([...blocks, nb]);
  }

  function moveBlock(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    commit(copy);
  }

  function duplicateBlock(idx: number) {
    const clone: PageBlock = JSON.parse(JSON.stringify(blocks[idx]));
    clone.id = uid();
    const copy = [...blocks];
    copy.splice(idx + 1, 0, clone);
    setOpenId(clone.id);
    commit(copy);
  }

  function removeBlock(idx: number) {
    if (!confirm('Delete this block?')) return;
    const copy = [...blocks];
    copy.splice(idx, 1);
    commit(copy);
  }

  async function uploadImg(file: File, keyId: string, onUrl: (url: string) => void) {
    setUploadError('');
    setUploadingId(keyId);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetchWithAuth(`${apiBase}/upload-image/`, {
        method: 'POST',
        body: fd,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.detail || 'Image upload failed');
      }
      const data = await res.json();
      if (data?.url) onUrl(data.url);
    } catch (err: any) {
      setUploadError(err.message || 'Could not upload image');
    } finally {
      setUploadingId(null);
    }
  }

  function getSlotDims(kind: 'hero' | 'hero-mobile' | 'card' | 'card-mobile' | 'image' | 'image-mobile' | 'quote' | 'quote-mobile'): { aspect: AspectPreset; w: number; h: number; label: string } {
    const s = String(form.section || form.slug || '').toLowerCase();
    if (kind === 'hero-mobile') return { aspect: 'slot', w: 720, h: 540, label: `${form.title || 'Page'} Mobile Banner` };
    if (kind === 'quote-mobile') return { aspect: 'slot', w: 720, h: 400, label: 'Mobile Quote Background' };
    if (kind === 'card-mobile') return { aspect: 'slot', w: 600, h: 450, label: 'Mobile Card Image' };
    if (kind === 'image-mobile') return { aspect: 'slot', w: 720, h: 540, label: 'Mobile Content Image' };
    if (kind === 'hero') {
      if (s === 'home') return { aspect: 'slot', w: 800, h: 600, label: 'Home Hero' };
      if (s === 'admission') return { aspect: 'slot', w: 960, h: 480, label: 'Admission Hero' };
      if (s === 'administration') return { aspect: 'slot', w: 1280, h: 440, label: 'Administration Banner' };
      if (s === 'naac' || s === 'iqac' || s === 'research') return { aspect: 'slot', w: 1280, h: 480, label: `${form.title || s.toUpperCase()} Banner` };
      if (s === 'sports' || s === 'samarth-portal' || s === 'samarth') return { aspect: 'slot', w: 1280, h: 460, label: `${form.title || s} Banner` };
      return { aspect: 'slot', w: 1280, h: 500, label: `${form.title || 'Page'} Banner` };
    }
    if (kind === 'quote') return { aspect: 'slot', w: 1280, h: 320, label: 'Quote Background' };
    if (kind === 'card') return { aspect: 'slot', w: 800, h: 600, label: 'Card Image' };
    return { aspect: 'slot', w: 1200, h: 675, label: 'Content Image' };
  }

  function renderImageField(val: string | undefined, keyId: string, onUrl: (url: string) => void, onClear: () => void, kind: 'hero' | 'hero-mobile' | 'card' | 'card-mobile' | 'image' | 'image-mobile' | 'quote' | 'quote-mobile' = 'image') {
    const dims = getSlotDims(kind);
    return (
      <div className="pe-imgf">
        <div className={`pe-thumb ${val ? 'has' : ''}`} style={val ? { backgroundImage: `url("${val}")` } : undefined}>
          {!val && 'No image'}
        </div>
        <div className="pe-ctl">
          <input type="text" value={val || ''} onChange={(e) => onUrl(e.target.value)} placeholder="Paste an image URL or upload" />
          <div className="pe-acts">
            <label className="pe-btn sm" style={{ cursor: 'pointer' }}>
              {uploadingId === keyId ? 'Uploading…' : 'Upload'}
              <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setCropJob({ file: f, keyId, onUrl, aspect: dims.aspect, w: dims.w, h: dims.h, label: dims.label }); e.target.value = ''; }} />
            </label>
            {val && <button type="button" className="pe-btn sm danger" onClick={onClear}>Remove</button>}
          </div>
        </div>
      </div>
    );
  }

  const sectionOrderMap = new Map<string, number>();
  [...menuSections]
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || (a.label || '').localeCompare(b.label || ''))
    .forEach((s, idx) => {
      if (s.slug) sectionOrderMap.set(String(s.slug), idx);
      if (s.id !== undefined) sectionOrderMap.set(String(s.id), idx);
    });

  const filteredPages = allPages
    .filter((p) => p.slug !== 'site-branding')
    .filter((p) => String(p.title || '').toLowerCase().includes(search.toLowerCase()) || String(p.slug || '').toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const ao = sectionOrderMap.get(String(a.section || '')) ?? 9999;
      const bo = sectionOrderMap.get(String(b.section || '')) ?? 9999;
      if (ao !== bo) return ao - bo;
      if ((a.show_in_dropdown === false) !== (b.show_in_dropdown === false)) {
        return a.show_in_dropdown === false ? -1 : 1;
      }
      return String(a.title || '').localeCompare(String(b.title || ''));
    });
  const liveUrl = `/${encodeURIComponent(tenantSlug || 'our-college')}/${String(form.slug || '').replace(/^\/+/, '')}`;
  const isPublished = form.is_published !== false;

  const pendingCount = Object.keys(dirtyPages).length;
  const isBusy = busy || savingAll;

  return (
    <div className="pe-app">
      <header className="pe-top">
        <div className="pe-brand"><i>E</i>College ERP</div>
        <div className="pe-crumb">Admin / Pages / <b>{form.title || 'New Page'}</b></div>
        <div className="pe-sp" />
        {saveNotice && <span className="pe-pill pub">{saveNotice}</span>}
        <span className={`pe-pill ${dirty || pendingCount > 0 ? 'dirty' : isPublished ? 'pub' : ''}`}>
          {pendingCount > 1 ? `${pendingCount} pages edited` : dirty ? 'Unsaved changes' : isPublished ? 'Published' : 'Draft'}
        </span>
        {form.slug && (
          <a className="pe-btn" href={liveUrl} target="_blank" rel="noreferrer">Open page</a>
        )}
        <button type="button" className="pe-btn" disabled={isBusy} onClick={() => handleSaveWithMenuSection(false)}>Save draft</button>
        <button type="button" className="pe-btn solid" disabled={isBusy} onClick={() => handleSaveWithMenuSection(settingsPublishChanged ? undefined : true)}>
          {isBusy ? 'Saving…' : (settingsPublishChanged && !isPublished ? 'Save changes' : pendingCount > 1 ? `Publish All (${pendingCount})` : 'Publish')}
        </button>
        <button type="button" className="pe-close" onClick={onClose} title="Close Page Editor"><X size={18} /></button>
      </header>

      <div className="pe-main">
        <aside className="pe-side">
          <h5>All pages</h5>
          <input className="pe-search" type="text" placeholder="Search pages" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div>
            {filteredPages.map((p) => {
              const active = p.slug === form.slug;
              const hasDraft = Boolean(dirtyPages[String(p.slug || '')]);
              const pub = (dirtyPages[String(p.slug || '')]?.is_published ?? p.is_published) !== false;
              return (
                <button
                  type="button"
                  key={p.slug || p.id}
                  className={`pe-pg ${active ? 'on' : ''} ${!pub ? 'draft' : ''}`}
                  onClick={() => { const queued = dirtyPages[String(p.slug || '')]; onSelectPage(queued ? { ...p, ...queued } : p); }}
                >
                  <span className="dot" style={hasDraft ? { background: '#d97706' } : undefined} />
                  <span>{dirtyPages[String(p.slug || '')]?.title || p.title}{hasDraft ? ' •' : ''}<small>/{p.slug}</small></span>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="pe-edit">
          <div className="pe-tabs">
            <button type="button" className={`pe-tab ${tab === 'content' ? 'on' : ''}`} onClick={() => setTab('content')}>Content blocks</button>
            <button type="button" className={`pe-tab ${tab === 'settings' ? 'on' : ''}`} onClick={() => setTab('settings')}>Page settings</button>
          </div>

          {uploadError && <div className="admin-error">{uploadError}</div>}

          {tab === 'content' ? (
            <>
              {blocks.map((blk, idx) => {
                const isOpen = openId === blk.id;
                const typeLabel = TYPES.find((t) => t.type === blk.type)?.label || blk.type;
                return (
                  <div className={`pe-card ${isOpen ? 'open' : ''}`} key={blk.id}>
                    <div className="pe-card-h" onClick={(e) => { if ((e.target as HTMLElement).closest('.pe-controls')) return; setOpenId(isOpen ? null : blk.id); }}>
                      <span className="pe-num">{idx + 1}</span>
                      <span className={`pe-tag t-${blk.type}`}>{typeLabel}</span>
                      <span className="pe-sum">{blockSummary(blk)}</span>
                      <div className="pe-controls" style={{ display: 'flex', gap: 5 }}>
                        <button type="button" className="pe-ic" disabled={idx === 0} onClick={() => moveBlock(idx, -1)} title="Move up"><ArrowUp size={13} /></button>
                        <button type="button" className="pe-ic" disabled={idx === blocks.length - 1} onClick={() => moveBlock(idx, 1)} title="Move down"><ArrowDown size={13} /></button>
                        <button type="button" className="pe-ic" onClick={() => duplicateBlock(idx)} title="Duplicate"><Copy size={13} /></button>
                        <button type="button" className="pe-ic danger" onClick={() => removeBlock(idx)} title="Delete"><Trash2 size={13} /></button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="pe-card-b">
                        {blk.type === 'hero' && (
                          <>
                            <label className="pe-f"><span>Title</span><input type="text" value={blk.title || ''} onChange={(e) => updateBlock(blk.id, { title: e.target.value })} /></label>
                            <label className="pe-f"><span>Subtitle</span><input type="text" value={blk.subtitle || ''} onChange={(e) => updateBlock(blk.id, { subtitle: e.target.value })} /></label>
                            <div className="pe-f"><span>Banner image (full width)</span>{renderImageField(blk.image, blk.id, (u) => updateBlock(blk.id, { image: u }), () => updateBlock(blk.id, { image: '' }), 'hero')}<p className="pe-hint">Recommended size: {getSlotDims('hero').w} × {getSlotDims('hero').h} px. You can adjust/crop on upload.</p></div>
                            <div className="pe-f"><span>Mobile banner image (optional)</span>{renderImageField(blk.mobileImage, `${blk.id}-mob`, (u) => updateBlock(blk.id, { mobileImage: u }), () => updateBlock(blk.id, { mobileImage: '' }), 'hero-mobile')}<p className="pe-hint">Recommended size: {getSlotDims('hero-mobile').w} × {getSlotDims('hero-mobile').h} px. Shown on mobile screens (defaults to desktop image if empty).</p></div>
                            <label className="pe-f"><span>Button text</span><input type="text" value={blk.buttonText || ''} onChange={(e) => updateBlock(blk.id, { buttonText: e.target.value })} /></label>
                            <label className="pe-f"><span>Button link</span><input type="text" value={blk.link || ''} onChange={(e) => updateBlock(blk.id, { link: e.target.value })} /></label>
                          </>
                        )}
                        {blk.type === 'heading' && <label className="pe-f"><span>Title</span><input type="text" value={blk.title || ''} onChange={(e) => updateBlock(blk.id, { title: e.target.value })} /></label>}
                        {blk.type === 'text' && <label className="pe-f"><span>Text</span><textarea value={blk.text || ''} onChange={(e) => updateBlock(blk.id, { text: e.target.value })} /></label>}
                        {blk.type === 'image' && (
                          <>
                            <div className="pe-f"><span>Image</span>{renderImageField(blk.image, blk.id, (u) => updateBlock(blk.id, { image: u }), () => updateBlock(blk.id, { image: '' }))}</div>
                            <div className="pe-f"><span>Mobile image (optional)</span>{renderImageField(blk.mobileImage, `${blk.id}-mob`, (u) => updateBlock(blk.id, { mobileImage: u }), () => updateBlock(blk.id, { mobileImage: '' }), 'image-mobile')}<p className="pe-hint">Recommended size: {getSlotDims('image-mobile').w} × {getSlotDims('image-mobile').h} px. Shown on mobile screens (defaults to desktop image if empty).</p></div>
                            <label className="pe-f"><span>Caption</span><input type="text" value={blk.caption || ''} onChange={(e) => updateBlock(blk.id, { caption: e.target.value })} /></label>
                          </>
                        )}
                        {blk.type === 'list' && (
                          <>
                            <label className="pe-f"><span>Title</span><input type="text" value={blk.title || ''} onChange={(e) => updateBlock(blk.id, { title: e.target.value })} /></label>
                            <label className="pe-f"><span>List items</span><textarea value={(blk.items || []).join('\n')} onChange={(e) => updateBlock(blk.id, { items: e.target.value.split('\n') })} /><p className="pe-hint">One item per line.</p></label>
                          </>
                        )}
                        {blk.type === 'cards' && (
                          <>
                            <label className="pe-f"><span>Title</span><input type="text" value={blk.title || ''} onChange={(e) => updateBlock(blk.id, { title: e.target.value })} /></label>
                            <div className="pe-rep">
                              {(blk.cards || []).map((c, ci) => (
                                <div className="pe-item" key={ci}>
                                  <div className="pe-item-h">
                                    Card {ci + 1}
                                    <span>
                                      <button type="button" className="pe-btn sm danger" onClick={() => updateBlock(blk.id, { cards: (blk.cards || []).filter((_, j) => j !== ci) })}>Remove</button>
                                    </span>
                                  </div>
                                  <label className="pe-f" style={{ marginTop: 0 }}><span>Title</span><input type="text" value={c.title} onChange={(e) => { const n = [...(blk.cards || [])]; n[ci] = { ...c, title: e.target.value }; updateBlock(blk.id, { cards: n }); }} /></label>
                                  <label className="pe-f"><span>Text</span><textarea style={{ minHeight: 64 }} value={c.text} onChange={(e) => { const n = [...(blk.cards || [])]; n[ci] = { ...c, text: e.target.value }; updateBlock(blk.id, { cards: n }); }} /></label>
                                  <div className="pe-f"><span>Card image (optional)</span>{renderImageField(c.image, `${blk.id}-c-${ci}`, (u) => { const n = [...(blk.cards || [])]; n[ci] = { ...c, image: u }; updateBlock(blk.id, { cards: n }); }, () => { const n = [...(blk.cards || [])]; n[ci] = { ...c, image: '' }; updateBlock(blk.id, { cards: n }); }, 'card')}</div>
                                  <div className="pe-f"><span>Mobile card image (optional)</span>{renderImageField(c.mobileImage, `${blk.id}-c-${ci}-mob`, (u) => { const n = [...(blk.cards || [])]; n[ci] = { ...c, mobileImage: u }; updateBlock(blk.id, { cards: n }); }, () => { const n = [...(blk.cards || [])]; n[ci] = { ...c, mobileImage: '' }; updateBlock(blk.id, { cards: n }); }, 'card-mobile')}<p className="pe-hint">Recommended size: {getSlotDims('card-mobile').w} × {getSlotDims('card-mobile').h} px. Shown on mobile screens (defaults to desktop image if empty).</p></div>
                                </div>
                              ))}
                              <button type="button" className="pe-btn sm" style={{ justifySelf: 'start' }} onClick={() => updateBlock(blk.id, { cards: [...(blk.cards || []), { title: 'Card title', text: '', image: '' }] })}><Plus size={13} /> Add card</button>
                            </div>
                          </>
                        )}
                        {blk.type === 'stats' && (
                          <div className="pe-rep">
                            {(blk.stats || []).map((s, si) => (
                              <div className="pe-item" key={si}>
                                <div className="pe-item-h">Stat {si + 1}<button type="button" className="pe-btn sm danger" onClick={() => updateBlock(blk.id, { stats: (blk.stats || []).filter((_, j) => j !== si) })}>Remove</button></div>
                                <div className="pe-row2">
                                  <label className="pe-f" style={{ marginTop: 0 }}><span>Value</span><input type="text" value={s.value} onChange={(e) => { const n = [...(blk.stats || [])]; n[si] = { ...s, value: e.target.value }; updateBlock(blk.id, { stats: n }); }} /></label>
                                  <label className="pe-f" style={{ marginTop: 0 }}><span>Label</span><input type="text" value={s.label} onChange={(e) => { const n = [...(blk.stats || [])]; n[si] = { ...s, label: e.target.value }; updateBlock(blk.id, { stats: n }); }} /></label>
                                </div>
                              </div>
                            ))}
                            <button type="button" className="pe-btn sm" style={{ justifySelf: 'start' }} onClick={() => updateBlock(blk.id, { stats: [...(blk.stats || []), { value: '0', label: 'Label' }] })}><Plus size={13} /> Add stat</button>
                          </div>
                        )}
                        {blk.type === 'quote' && (
                          <>
                            <label className="pe-f"><span>Title</span><input type="text" value={blk.title || ''} onChange={(e) => updateBlock(blk.id, { title: e.target.value })} /></label>
                            <label className="pe-f"><span>Subtitle</span><input type="text" value={blk.subtitle || ''} onChange={(e) => updateBlock(blk.id, { subtitle: e.target.value })} /></label>
                            <div className="pe-f"><span>Background image (optional)</span>{renderImageField(blk.image, `${blk.id}-quote`, (u) => updateBlock(blk.id, { image: u }), () => updateBlock(blk.id, { image: '' }), 'quote')}</div>
                            <div className="pe-f"><span>Mobile background image (optional)</span>{renderImageField(blk.mobileImage, `${blk.id}-quote-mob`, (u) => updateBlock(blk.id, { mobileImage: u }), () => updateBlock(blk.id, { mobileImage: '' }), 'quote-mobile')}<p className="pe-hint">Recommended size: {getSlotDims('quote-mobile').w} × {getSlotDims('quote-mobile').h} px. Shown on mobile screens (defaults to desktop image if empty).</p></div>
                          </>
                        )}
                        {blk.type === 'timeline' && (
                          <>
                            <label className="pe-f"><span>Title</span><input type="text" value={blk.title || ''} onChange={(e) => updateBlock(blk.id, { title: e.target.value })} /></label>
                            <div className="pe-rep">
                              {(blk.timeline || []).map((t, ti) => (
                                <div className="pe-item" key={ti}>
                                  <div className="pe-item-h">Step {ti + 1}<button type="button" className="pe-btn sm danger" onClick={() => updateBlock(blk.id, { timeline: (blk.timeline || []).filter((_, j) => j !== ti) })}>Remove</button></div>
                                  <div className="pe-row2">
                                    <label className="pe-f" style={{ marginTop: 0 }}><span>Step / Year</span><input type="text" value={t.year} onChange={(e) => { const n = [...(blk.timeline || [])]; n[ti] = { ...t, year: e.target.value }; updateBlock(blk.id, { timeline: n }); }} /></label>
                                    <label className="pe-f" style={{ marginTop: 0 }}><span>Title</span><input type="text" value={t.title} onChange={(e) => { const n = [...(blk.timeline || [])]; n[ti] = { ...t, title: e.target.value }; updateBlock(blk.id, { timeline: n }); }} /></label>
                                  </div>
                                  <label className="pe-f"><span>Text</span><input type="text" value={t.text} onChange={(e) => { const n = [...(blk.timeline || [])]; n[ti] = { ...t, text: e.target.value }; updateBlock(blk.id, { timeline: n }); }} /></label>
                                </div>
                              ))}
                              <button type="button" className="pe-btn sm" style={{ justifySelf: 'start' }} onClick={() => updateBlock(blk.id, { timeline: [...(blk.timeline || []), { year: `Step ${(blk.timeline || []).length + 1}`, title: 'Step', text: '' }] })}><Plus size={13} /> Add step</button>
                            </div>
                          </>
                        )}
                        {blk.type === 'button' && (
                          <div className="pe-row2">
                            <label className="pe-f"><span>Button text</span><input type="text" value={blk.buttonText || ''} onChange={(e) => updateBlock(blk.id, { buttonText: e.target.value })} /></label>
                            <label className="pe-f"><span>Button link</span><input type="text" value={blk.link || ''} onChange={(e) => updateBlock(blk.id, { link: e.target.value })} /></label>
                          </div>
                        )}
                        {blk.type === 'documents' && (
                          <div className="pe-row2">
                            <label className="pe-f"><span>Title</span><input type="text" value={blk.title || ''} onChange={(e) => updateBlock(blk.id, { title: e.target.value })} /></label>
                            <label className="pe-f"><span>Documents category</span><input type="text" value={blk.documentsCategory || ''} onChange={(e) => updateBlock(blk.id, { documentsCategory: e.target.value })} placeholder="e.g. naac, nirf, iqac, rti, research" /></label>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="pe-pal">
                <h4>Add a block</h4>
                <div className="pe-chips">
                  {TYPES.map((t) => (
                    <button type="button" className="pe-chip" key={t.type} onClick={() => addBlock(t.type)}>+ {t.label}</button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="pe-set">
              {uploadError && <div className="pe-err">{uploadError}</div>}
              <h3>Page details</h3>
              <label className="pe-f"><span>Page title</span><input type="text" value={form.title || ''} onChange={(e) => patchForm({ title: e.target.value })} /></label>
              <div className="pe-row2">
                <label className="pe-f">
                  <span>Menu Section (Parent)</span>
                  <select value={form.section || ''} onChange={(e) => patchForm({ section: e.target.value })}>
                    <option value="">-- General --</option>
                    {menuSections.map((s) => <option key={s.slug || s.id} value={s.slug || s.id}>{s.label}</option>)}
                  </select>
                </label>
                <label className="pe-f"><span>URL Slug</span><input type="text" value={form.slug || ''} onChange={(e) => patchForm({ slug: e.target.value })} /></label>
              </div>
              <label className="pe-f"><span>Meta description</span><input type="text" value={form.meta_description || ''} onChange={(e) => patchForm({ meta_description: e.target.value })} /></label>
              <h3>Starter templates</h3>
              <div className="pe-tpl-grid">
                {TEMPLATES.map((t) => (
                  <button type="button" key={t.id} className={`pe-tpl-card ${template === t.id ? 'on' : ''}`} onClick={() => { const nb = t.build(form.title || ''); setOpenId(nb[0]?.id || null); commit(nb, t.id); }}>
                    <b>{t.name}</b>
                    <small>{t.desc}</small>
                  </button>
                ))}
              </div>
              <h3>Visibility</h3>
              <label className="pe-toggle"><input type="checkbox" checked={isPublished} onChange={(e) => { setSettingsPublishChanged(true); patchForm({ is_published: e.target.checked }); }} /> Published (visible on the website)</label>
              <label className="pe-toggle"><input type="checkbox" checked={form.show_in_dropdown !== false} onChange={(e) => patchForm({ show_in_dropdown: e.target.checked })} /> Show in Dropdown Menu</label>
              {menuSecDraft && (
                <>
                  <h3>Menu bar settings ({menuSecDraft.slug})</h3>
                  <label className="pe-f"><span>Section name (bar label)</span><input type="text" value={menuSecDraft.title} onChange={(e) => { const next = { ...menuSecDraft, title: e.target.value }; setDirty(true); setMenuSecDirty(true); setMenuSecDraft(next); setDirtyMenus((prev) => ({ ...prev, [next.slug]: next })); }} /></label>
                  <div className="pe-row2">
                    <label className="pe-f"><span>Direct link (optional)</span><input type="text" value={menuSecDraft.link} onChange={(e) => { const next = { ...menuSecDraft, link: e.target.value }; setDirty(true); setMenuSecDirty(true); setMenuSecDraft(next); setDirtyMenus((prev) => ({ ...prev, [next.slug]: next })); }} placeholder="/about/overview" /></label>
                    <label className="pe-f"><span>Bar position order</span><input type="number" value={menuSecDraft.sort_order} onChange={(e) => { const next = { ...menuSecDraft, sort_order: Number(e.target.value) || 0 }; setDirty(true); setMenuSecDirty(true); setMenuSecDraft(next); setDirtyMenus((prev) => ({ ...prev, [next.slug]: next })); }} /></label>
                  </div>
                  <label className="pe-toggle"><input type="checkbox" checked={menuSecDraft.is_active} onChange={(e) => { const next = { ...menuSecDraft, is_active: e.target.checked }; setDirty(true); setMenuSecDirty(true); setMenuSecDraft(next); setDirtyMenus((prev) => ({ ...prev, [next.slug]: next })); }} /> Visible on website bar</label>
                </>
              )}
            </div>
          )}
        </section>

        <aside className="pe-prev">
          <div className="pe-prev-bar">
            <b>Live preview</b>
            <div className="pe-seg">
              <button type="button" className={view === 'desktop' ? 'on' : ''} onClick={() => setView('desktop')}>Desktop</button>
              <button type="button" className={view === 'mobile' ? 'on' : ''} onClick={() => setView('mobile')}>Mobile</button>
              <button type="button" className={view === 'json' ? 'on' : ''} onClick={() => setView('json')}>JSON</button>
            </div>
          </div>

          {view === 'json' ? (
            <pre className="pe-json">{JSON.stringify({ title: form.title, slug: form.slug, section: form.section, status: isPublished ? 'published' : 'draft', blocks }, null, 2)}</pre>
          ) : (
            <div className={`pe-frame ${view === 'mobile' ? 'mobile' : ''}`}>
              {(form.slug === 'about' || form.section === 'about') ? (
                <AboutView blocks={blocks} title={form.title} metaDescription={form.meta_description} isPreview isMobilePreview={view === 'mobile'} />
              ) : (
              <div className={`pe-pv${(form.section === 'academics' || form.slug === 'academics') ? ' is-acad-preview' : ''}`}>
                <small style={{ color: 'var(--muted)', letterSpacing: '.14em', fontSize: 10 }}>OUR COLLEGE</small>
                <div style={{ font: '500 22px Fraunces,Georgia,serif', color: 'var(--m)', margin: '2px 0 6px' }}>{form.title}</div>
                {blocks.map((blk) => {
                  const activeImg = view === 'mobile' ? (blk.mobileImage || blk.image) : blk.image;
                  return (
                  <div key={blk.id}>
                    {blk.type === 'hero' && (
                      <div className={`hero ${activeImg ? 'img' : ''}`} style={activeImg ? { backgroundImage: `url("${activeImg}")` } : undefined}>
                        <h2 contentEditable suppressContentEditableWarning onBlur={(e) => updateBlock(blk.id, { title: e.currentTarget.textContent || '' })}>{blk.title}</h2>
                        {blk.subtitle !== undefined && <p contentEditable suppressContentEditableWarning onBlur={(e) => updateBlock(blk.id, { subtitle: e.currentTarget.textContent || '' })}>{blk.subtitle}</p>}
                        {blk.buttonText && <span className="b" contentEditable suppressContentEditableWarning onBlur={(e) => updateBlock(blk.id, { buttonText: e.currentTarget.textContent || '' })}>{blk.buttonText}</span>}
                      </div>
                    )}
                    {blk.type === 'heading' && <h3 contentEditable suppressContentEditableWarning onBlur={(e) => updateBlock(blk.id, { title: e.currentTarget.textContent || '' })}>{blk.title}</h3>}
                    {blk.type === 'text' && <p contentEditable suppressContentEditableWarning onBlur={(e) => updateBlock(blk.id, { text: e.currentTarget.textContent || '' })}>{blk.text}</p>}
                    {blk.type === 'image' && (
                      <div className="ims">{activeImg ? <img src={activeImg} alt="" /> : <div className="ph" />}<small>{blk.caption}</small></div>
                    )}
                    {blk.type === 'list' && (
                      <>
                        {blk.title && <h3>{blk.title}</h3>}
                        <ul>{(blk.items || []).filter(Boolean).map((it, i) => <li key={i}>{it}</li>)}</ul>
                      </>
                    )}
                    {blk.type === 'cards' && (
                      <>
                        {blk.title && <h3>{blk.title}</h3>}
                        <div className="grid">
                          {(blk.cards || []).map((c, ci) => {
                            const cImg = view === 'mobile' ? (c.mobileImage || c.image) : c.image;
                            return (
                              <div className="c" key={ci}>
                                {cImg && <img src={cImg} alt="" />}
                                <div className="t"><b>{c.title}</b><span>{c.text}</span></div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                    {blk.type === 'stats' && (
                      <div className="st">{(blk.stats || []).map((s, si) => <div key={si}><b>{s.value}</b><small>{s.label}</small></div>)}</div>
                    )}
                    {blk.type === 'quote' && (
                      <blockquote style={activeImg ? { backgroundImage: `linear-gradient(90deg, rgba(111,13,17,.88), rgba(111,13,17,.45)), url("${activeImg}")`, backgroundSize: 'cover', backgroundPosition: 'center', color: '#fff', borderLeft: 0 } : undefined}>
                        {blk.title}
                        {blk.subtitle && <small style={activeImg ? { color: '#f6dfe0' } : undefined}>{blk.subtitle}</small>}
                      </blockquote>
                    )}
                    {blk.type === 'timeline' && (
                      <>
                        {blk.title && <h3>{blk.title}</h3>}
                        <ul>{(blk.timeline || []).map((t, ti) => <li key={ti}><b>{t.title}</b> – {t.text}</li>)}</ul>
                      </>
                    )}
                    {blk.type === 'button' && blk.buttonText && <div className="btnrow"><span>{blk.buttonText}</span></div>}
                    {blk.type === 'documents' && (
                      <>
                        {blk.title && <h3>{blk.title}</h3>}
                        <div className="doc">Documents from category “{blk.documentsCategory}” are listed here</div>
                      </>
                    )}
                  </div>
                );
                })}
              </div>
              )}
            </div>
          )}
        </aside>
      </div>
      {cropJob && (
        <ImageCropModal
          file={cropJob.file}
          defaultAspect={cropJob.aspect}
          targetWidth={cropJob.w}
          targetHeight={cropJob.h}
          slotLabel={cropJob.label}
          onCancel={() => setCropJob(null)}
          onConfirm={(croppedFile) => {
            const job = cropJob;
            setCropJob(null);
            uploadImg(croppedFile, job.keyId, job.onUrl);
          }}
        />
      )}
    </div>
  );
}
