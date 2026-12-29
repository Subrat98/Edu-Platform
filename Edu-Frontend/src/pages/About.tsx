import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { parsePageContent } from '../types/pageBlocks';
import { getActiveTenantSlug } from '../utils/tenant';
import '../styles/about.css';

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';
function useIsMobile() {
  const [m, setM] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(max-width: 760px)').matches : false));
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 760px)');
    const fn = () => setM(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return m;
}

const PROMISES = [
  {
    title: 'Academic excellence',
    desc: 'Strong teaching and results you can rely on.',
  },
  {
    title: 'Inclusive learning',
    desc: 'A campus where everyone belongs.',
  },
  {
    title: 'Holistic development',
    desc: 'Growth in the classroom and beyond.',
  },
];

const STATS = [
  { to: 94, suf: '%', initial: '94%', label: 'Succeeded students' },
  { to: 126, suf: '', initial: '126', label: 'Current teachers' },
  { to: 2345, suf: '+', initial: '2,345+', label: 'New students' },
  { to: 32, suf: '', initial: '32', label: 'Awards' },
];

const PILLARS = [
  {
    title: 'Academic excellence',
    desc: 'Rigorous teaching and committed faculty, with a focus on results that last beyond graduation.',
    icon: (
      <svg className="ab-ic" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z" />
        <path d="M21 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z" />
      </svg>
    ),
  },
  {
    title: 'Inclusive learning',
    desc: 'A welcoming community where students from every background are supported to learn and succeed.',
    icon: (
      <svg className="ab-ic" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
        <circle cx="17" cy="9" r="2.5" />
        <path d="M17 14c2.6 0 4.5 1.8 4.5 4.5" />
      </svg>
    ),
  },
  {
    title: 'Holistic development',
    desc: 'Sports, arts, leadership and service sit alongside the classroom, so students grow in every way.',
    icon: (
      <svg className="ab-ic" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
      </svg>
    ),
  },
];

function StatCounter({ to, suf, initial, label }: { to: number; suf: string; initial: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [display, setDisplay] = useState(initial);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) return;

    let rafId = 0;
    const run = () => {
      let t0: number | null = null;
      const step = (ts: number) => {
        if (t0 === null) t0 = ts;
        const p = Math.min((ts - t0) / 1100, 1);
        setDisplay(Math.round(to * p).toLocaleString('en-US') + (p < 1 ? '' : suf));
        if (p < 1) {
          rafId = requestAnimationFrame(step);
        }
      };
      rafId = requestAnimationFrame(step);
    };

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            run();
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.6 },
    );

    io.observe(el);
    return () => {
      io.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [to, suf]);

  return (
    <div className="ab-st">
      <div className="ab-num" ref={ref}>
        {display}
      </div>
      <div className="ab-lbl">{label}</div>
    </div>
  );
}

export function AboutView({
  blocks,
  title,
  metaDescription,
  isPreview = false,
  isMobilePreview = false,
}: {
  blocks: any[];
  title?: string;
  metaDescription?: string;
  isPreview?: boolean;
  isMobilePreview?: boolean;
}) {
  const isViewportMobile = useIsMobile();
  const useMob = isPreview ? isMobilePreview : isViewportMobile;
  const heroBlk = blocks.find((b) => b.id === 'ab-hero') || blocks.find((b) => b.type === 'hero');
  const heroBg = useMob ? (heroBlk?.mobileImage || heroBlk?.image) : heroBlk?.image;
  const promisesBlk = blocks.find((b) => b.id === 'ab-promises');
  const statsBlk = blocks.find((b) => b.id === 'ab-stats') || blocks.find((b) => b.type === 'stats');
  const mvBlk = blocks.find((b) => b.id === 'ab-mv');
  const pillarsBlk = blocks.find((b) => b.id === 'ab-pillars');
  const ctaBlk = blocks.find((b) => b.id === 'ab-cta') || blocks.find((b) => b.type === 'quote');
  const usedIds = new Set([heroBlk?.id, promisesBlk?.id, statsBlk?.id, mvBlk?.id, pillarsBlk?.id, ctaBlk?.id].filter(Boolean));
  const extraBlocks = blocks.filter((b) => !usedIds.has(b.id));

  const promises = promisesBlk?.cards?.length ? promisesBlk.cards.map((c: any) => ({ title: c.title, desc: c.text })) : PROMISES;
  const stats = statsBlk?.stats?.length
    ? statsBlk.stats.map((s: any) => {
        const num = parseInt(String(s.value).replace(/[^0-9]/g, ''), 10) || 0;
        const suf = String(s.value).replace(/[0-9,.\s]/g, '');
        return { to: num, suf, initial: s.value, label: s.label };
      })
    : STATS;
  const mvCards = mvBlk?.cards?.length
    ? mvBlk.cards
    : [
        { title: 'Our mission', text: 'To deliver excellent, inclusive education that prepares students to succeed in their careers and serve their communities.' },
        { title: 'Our vision', text: 'To be a college where every student grows in knowledge, character and confidence, and leaves ready to lead.' },
      ];
  const pillars = pillarsBlk?.cards?.length
    ? pillarsBlk.cards.map((c: any, idx: number) => ({ title: c.title, desc: c.text, icon: PILLARS[idx % PILLARS.length].icon }))
    : PILLARS;

  return (
    <div className="ab-page" style={isPreview ? { zoom: 0.72 } : undefined}>
      {!isPreview && (
        <Helmet>
          <title>{title || 'About Us'} | Our College</title>
          <meta
            name="description"
            content={metaDescription || 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of every student.'}
          />
        </Helmet>
      )}

      <section
        className="ab-hero"
        style={
          heroBg
            ? {
                backgroundImage: `linear-gradient(90deg, rgba(140, 17, 22, 0.90) 0%, rgba(140, 17, 22, 0.68) 100%), url("${heroBg}")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : undefined
        }
      >
        <div className="ab-wrap">
          <div>
            <nav className="ab-crumbs" aria-label="Breadcrumb">
              {isPreview ? <span>Home</span> : <Link to="/">Home</Link>}
              <span aria-hidden="true">/</span>
              <span>Our College</span>
              <span aria-hidden="true">/</span>
              <span aria-current="page">About us</span>
            </nav>
            <h1>{heroBlk?.title || 'Learning that shapes the whole student'}</h1>
            <p className="ab-lede">
              {heroBlk?.subtitle || 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of every student.'}
            </p>
            <div className="ab-btns">
              <a className="ab-btn ab-btn-w" href={isPreview ? undefined : (heroBlk?.link || '#mission')}>
                {heroBlk?.buttonText || 'Our mission'}
              </a>
              <a className="ab-btn ab-btn-o" href={isPreview ? undefined : '#apply'}>
                Contact admissions
              </a>
            </div>
          </div>

          <aside className="ab-promise" aria-labelledby="ab-pr">
            <h2 id="ab-pr">{promisesBlk?.title || 'Our promise to students'}</h2>
            <ul>
              {promises.map((item: any) => (
                <li key={item.title}>
                  <span className="ab-tick">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12l5 5L20 7" />
                    </svg>
                  </span>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.desc}</span>
                  </div>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </section>

      <section className="ab-stats ab-wrap" aria-label="A few facts about our university">
        <div className="ab-sgrid">
          {stats.map((stat: any) => (
            <StatCounter key={stat.label} {...stat} />
          ))}
        </div>
      </section>

      <section className="ab-s ab-wrap" id="mission" aria-labelledby="ab-mv">
        <div className="ab-head">
          <h2 id="ab-mv">{mvBlk?.title || 'A college built around its students'}</h2>
          <p>Information and resources about Our College, in one place for students, parents and staff.</p>
        </div>
        <div className="ab-two">
          <div className="ab-panel ab-panel-f">
            <div className="ab-pi">
              <svg className="ab-ic" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="4" />
                <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
              </svg>
            </div>
            <h3>{mvCards[0]?.title || 'Our mission'}</h3>
            <p>
              {mvCards[0]?.text || 'To deliver excellent, inclusive education that prepares students to succeed in their careers and serve their communities.'}
            </p>
          </div>

          <div className="ab-panel ab-panel-l">
            <div className="ab-pi">
              <svg className="ab-ic" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </div>
            <h3>{mvCards[1]?.title || 'Our vision'}</h3>
            <p>
              {mvCards[1]?.text || 'To be a college where every student grows in knowledge, character and confidence, and leaves ready to lead.'}
            </p>
          </div>
        </div>
      </section>

      <section className="ab-s ab-wrap" aria-labelledby="ab-vl">
        <div className="ab-head">
          <h2 id="ab-vl">{pillarsBlk?.title || 'What we stand for'}</h2>
          <p>Three principles guide everything we teach and do.</p>
        </div>
        <div className="ab-three">
          {pillars.map((pillar: any) => (
            <div className="ab-card" key={pillar.title}>
              <div className="ab-pi">{pillar.icon}</div>
              <h3>{pillar.title}</h3>
              <p>{pillar.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {extraBlocks.length > 0 && (
        <section className="ab-s ab-wrap">
          {extraBlocks.map((blk) => (
            <div key={blk.id} style={{ marginBottom: 24 }}>
              {blk.type === 'heading' && <h2 style={{ fontFamily: 'var(--serif)', color: 'var(--m)', marginBottom: 8 }}>{blk.title}</h2>}
              {blk.type === 'text' && <p style={{ margin: 0, lineHeight: 1.75 }}>{blk.text}</p>}
              {blk.type === 'image' && (useMob ? (blk.mobileImage || blk.image) : blk.image) && <figure style={{ margin: 0 }}><img src={useMob ? (blk.mobileImage || blk.image) : blk.image} alt={blk.caption || ''} style={{ maxWidth: '100%', borderRadius: 12 }} />{blk.caption && <figcaption style={{ fontSize: 13, color: 'var(--mu)', marginTop: 6 }}>{blk.caption}</figcaption>}</figure>}
              {blk.type === 'list' && (
                <div>
                  {blk.title && <h3 style={{ fontFamily: 'var(--serif)', color: 'var(--m)' }}>{blk.title}</h3>}
                  <ul>{(blk.items || []).filter(Boolean).map((it: string, i: number) => <li key={i}>{it}</li>)}</ul>
                </div>
              )}
              {blk.type === 'cards' && (
                <div>
                  {blk.title && <h3 style={{ fontFamily: 'var(--serif)', color: 'var(--m)', marginBottom: 12 }}>{blk.title}</h3>}
                  <div className="ab-three">
                    {(blk.cards || []).map((c: any, ci: number) => (
                      <div className="ab-card" key={ci}><h3>{c.title}</h3><p>{c.text}</p></div>
                    ))}
                  </div>
                </div>
              )}
              {blk.type === 'button' && blk.buttonText && (
                isPreview ? <span className="ab-btn ab-btn-w" style={{ background: 'var(--m)', color: '#fff' }}>{blk.buttonText}</span>
                  : <Link className="ab-btn ab-btn-w" style={{ background: 'var(--m)', color: '#fff' }} to={blk.link || '#'}>{blk.buttonText}</Link>
              )}
            </div>
          ))}
        </section>
      )}

      <section className="ab-cta ab-wrap" id="apply" aria-labelledby="ab-ct">
        <div className="ab-cbox">
          <div>
            <h2 id="ab-ct">{ctaBlk?.title || 'Ready to join Our College?'}</h2>
            <p>{ctaBlk?.subtitle || 'Admissions are open. Talk to our team about programmes, fees and the next steps.'}</p>
          </div>
          <div className="ab-btns">
            {isPreview ? (
              <>
                <span className="ab-btn ab-btn-w">Apply now</span>
                <span className="ab-btn ab-btn-o">Contact us</span>
              </>
            ) : (
              <>
                <Link className="ab-btn ab-btn-w" to="/admission/ug">Apply now</Link>
                <Link className="ab-btn ab-btn-o" to="/contact">Contact us</Link>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export function AboutPage() {
  const [aboutPage, setAboutPage] = useState<any>(null);
  const [unpublished, setUnpublished] = useState(false);

  useEffect(() => {
    const loadAbout = () => {
      const tenant = getActiveTenantSlug();
      const headers = { 'X-Tenant-Slug': tenant };
      setUnpublished(false);
      fetch(`${API}/pages/about/`, { headers, cache: 'no-store' })
        .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => null) }))
        .then(({ ok, d }) => {
          if (ok && d && d.is_published !== false) { setAboutPage(d); return; }
          if (!ok && d?.unpublished) { setUnpublished(true); setAboutPage(null); return; }
        })
        .catch(() => {});
    };
    loadAbout();
    window.addEventListener('focus', loadAbout);
    return () => window.removeEventListener('focus', loadAbout);
  }, []);

  const designed = useMemo(() => (aboutPage?.content ? parsePageContent(aboutPage.content) : null), [aboutPage?.content]);
  const blocks = designed?.blocks || [];

  if (unpublished) {
    return (
      <div className="container inner-page">
        <div className="content-card" style={{ textAlign: 'center', padding: '56px 24px' }}>
          <h2>Page Currently Unpublished</h2>
          <p>This page has been hidden by the college administrator.</p>
        </div>
      </div>
    );
  }

  return <AboutView blocks={blocks} title={aboutPage?.title} metaDescription={aboutPage?.meta_description} />;
}
