import {useEffect,useMemo,useState} from 'react';import {Link,useLocation,useNavigate,useParams} from 'react-router-dom';import {ArrowRight,BookOpen,CalendarDays,ClipboardList,GraduationCap,Library,Users,Bell,Search,Download,Building2,FlaskConical,Globe2,Images,MapPin,Mail,Phone,Target,Eye} from 'lucide-react';import {notices,departments} from '../data/notices';import {ShareButton} from '../components/ShareButton';import {parsePageContent} from '../types/pageBlocks';import {getActiveTenantSlug} from '../utils/tenant';import type {CmsDocument} from '../types';import '../styles/home-redesign.css';
import '../styles/administration.css';
import '../styles/academics.css';
import '../styles/admission.css';
import '../styles/examination.css';
import '../styles/naac.css';
import '../styles/research.css';
import '../styles/library.css';
import '../styles/alumni.css';
import '../styles/nirf.css';
import '../styles/opac.css';
import '../styles/rti.css';
import '../styles/facilities.css';
import '../styles/centralized.css';
import '../styles/sports.css';
import '../styles/samarth.css';
const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';
function useIsMobile(){
  const [m,setM]=useState(()=>typeof window!=='undefined'?window.matchMedia('(max-width:760px)').matches:false);
  useEffect(()=>{const mq=window.matchMedia('(max-width:760px)');const fn=()=>setM(mq.matches);mq.addEventListener('change',fn);return()=>mq.removeEventListener('change',fn)},[]);
  return m;
}
const campus='https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=1800&q=85';const heroImages=[campus,'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1800&q=85','https://images.unsplash.com/photo-1498243691581-b145c3f54a5a?auto=format&fit=crop&w=1800&q=85'];
const quick=[{name:'Admissions',to:'/admission/ug',icon:GraduationCap},{name:'Academic Calendar',to:'/academics/calendar',icon:CalendarDays},{name:'Examination',to:'/examination',icon:ClipboardList},{name:'Library',to:'/library',icon:Library},{name:'Student Login',to:'/examination/student-login',icon:Users},{name:'Notices',to:'/notices',icon:Bell}];
export function Home(){
  const isMobile=useIsMobile();
  const navigate=useNavigate();
  const [liveNotices,setLiveNotices]=useState<any[]>(notices);
  const [liveDepts,setLiveDepts]=useState<any[]>(departments);
  const [homePage,setHomePage]=useState<any>(null);
  const [homeUnpublished,setHomeUnpublished]=useState(false);
  useEffect(()=>{
    const loadHome=()=>{
      const tenant=getActiveTenantSlug();
      const headers={'X-Tenant-Slug':tenant};
      setHomeUnpublished(false);
      fetch(`${API}/pages/home/`,{headers,cache:'no-store'})
        .then(async r=>{const d=await r.json().catch(()=>null);return {ok:r.ok,d};})
        .then(async ({ok,d})=>{
          if(ok&&d&&d.is_published!==false){setHomePage(d);return;}
          if(!ok&&d?.unpublished){
            setHomePage(null);
            try{
              const [secRes,pgRes]=await Promise.all([
                fetch(`${API}/menu-sections/`,{headers,cache:'no-store'}),
                fetch(`${API}/pages/`,{headers,cache:'no-store'})
              ]);
              const secJson=secRes.ok?await secRes.json():[];
              const pgJson=pgRes.ok?await pgRes.json():[];
              const secs=(Array.isArray(secJson)?secJson:(secJson?.results||[]))
                .filter((s:any)=>s.is_active!==false&&s.slug!=='home')
                .sort((a:any,b:any)=>(a.sort_order||0)-(b.sort_order||0));
              const pgs=Array.isArray(pgJson)?pgJson:(pgJson?.results||[]);
              const firstSec=secs[0];
              if(firstSec){
                const secPages=pgs.filter((p:any)=>p.section===firstSec.slug&&p.is_published!==false);
                const direct=secPages.find((p:any)=>p.show_in_dropdown===false);
                const firstDrop=secPages.find((p:any)=>p.show_in_dropdown!==false);
                const target=firstSec.link&&firstSec.link!=='/'?firstSec.link:(direct?`/${firstSec.slug}/${direct.slug}`:firstDrop?`/${firstSec.slug}/${firstDrop.slug}`:`/${firstSec.slug}`);
                navigate(target,{replace:true});
                return;
              }
            }catch{}
            setHomeUnpublished(true);
            return;
          }
          return fetch(`${API}/pages/`,{headers,cache:'no-store'}).then(r=>r.ok?r.json():null).then(list=>{
            const arr=Array.isArray(list)?list:(list?.results||[]);
            const found=arr.find((p:any)=>p.section==='home'&&p.is_published!==false);
            if(found)setHomePage(found);
          });
        })
        .catch(()=>{});
      fetch(`${API}/notices/`,{headers,cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{
        const arr=Array.isArray(d)?d:(d?.results||[]);
        if(arr.length)setLiveNotices(arr);
      }).catch(()=>{});
      fetch(`${API}/departments/`,{headers,cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{
        const arr=Array.isArray(d)?d:(d?.results||[]);
        if(arr.length)setLiveDepts(arr);
      }).catch(()=>{});
    };
    loadHome();
    window.addEventListener('focus',loadHome);
    return ()=>window.removeEventListener('focus',loadHome);
  },[]);
  const latest=liveNotices.slice(0,8);
  const designed=useMemo(()=>homePage?.content?parsePageContent(homePage.content):null,[homePage?.content]);
  const blocks=designed?.blocks||[];
  const heroBlk=blocks.find(b=>b.id==='home-hero')||blocks.find(b=>b.type==='hero');
  const quickBlk=blocks.find(b=>b.id==='home-quick')||blocks.find(b=>b.type==='cards'&&/quick/i.test(b.title||''));
  const aboutImgBlk=blocks.find(b=>b.id==='home-about-img')||blocks.find(b=>b.type==='image');
  const aboutBlk=blocks.find(b=>b.id==='home-about')||blocks.find(b=>b.type==='text');
  const statsBlk=blocks.find(b=>b.id==='home-stats')||blocks.find(b=>b.type==='stats');
  const deptHeadBlk=blocks.find(b=>b.id==='home-dept-head');
  const deptSubBlk=blocks.find(b=>b.id==='home-dept-sub');
  const contactBlk=blocks.find(b=>b.id==='home-contact')||blocks.find(b=>b.type==='quote');
  const contactBtnBlk=blocks.find(b=>b.id==='home-contact-btn')||blocks.find(b=>b.type==='button');
  const galleryBlk=blocks.find(b=>b.id==='home-gallery')||blocks.find(b=>b.type==='cards'&&/life|gallery/i.test(b.title||''));
  const usedIds=new Set([heroBlk?.id,quickBlk?.id,aboutImgBlk?.id,aboutBlk?.id,statsBlk?.id,deptHeadBlk?.id,deptSubBlk?.id,contactBlk?.id,contactBtnBlk?.id,galleryBlk?.id].filter(Boolean));
  const aboutText=aboutBlk?.text||(!designed&&homePage?.content?homePage.content:null)||'Our College is committed to providing quality higher education, fostering research and innovation, and nurturing the talent of our students. With a rich academic heritage and a dynamic learning environment, we strive for excellence in education.';
  const quickItems=quickBlk?.cards?.length?quickBlk.cards.map((c,i)=>({name:c.title,to:c.text||quick[i]?.to||'/',icon:quick[i]?.icon||GraduationCap})):quick;
  const galleryImgs=galleryBlk?.cards?.length?galleryBlk.cards.map(c=>({...c,image:isMobile?(c.mobileImage||c.image):c.image})):[{title:'Students studying together',image:'https://images.unsplash.com/photo-1523580494863-6f3031224c94?auto=format&fit=crop&w=700&q=80'},{title:'Students on campus',image:'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=700&q=80'},{title:'College students',image:'https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=700&q=80'}];
  const heroImgSrc=isMobile?(heroBlk?.mobileImage||heroBlk?.image||campus):(heroBlk?.image||campus);
  const aboutImgSrc=isMobile?(aboutImgBlk?.mobileImage||aboutImgBlk?.image):aboutImgBlk?.image;
  const extraBlocks=blocks.filter(b=>!usedIds.has(b.id));
  if(homeUnpublished){
    return <div className="container inner-page"><div className="content-card" style={{textAlign:'center',padding:'56px 24px'}}><h2>Page Currently Unpublished</h2><p>This page has been hidden by the college administrator.</p></div></div>;
  }
  return <div className="hx">
    <section className="hx-hero">
      <div className="hx-wrap hx-hero-grid">
        <div className="hx-hero-copy">
          <span className="hx-eyebrow">WELCOME TO OUR COLLEGE</span>
          <h1>{heroBlk?.title||<>Learning Today.<br/>Leading Tomorrow.</>}</h1>
          <p>{heroBlk?.subtitle||'Explore opportunities, discover knowledge, shape your future.'}</p>
          <div className="hx-hero-actions">
            <Link className="hx-btn hx-btn-gold" to={heroBlk?.link||'/academics/departments'}>{heroBlk?.buttonText||'Explore Academics'} <ArrowRight size={17}/></Link>
            <Link className="hx-btn hx-btn-ghost" to="/contact">Contact Us</Link>
          </div>
        </div>
        <img className="hx-hero-img" src={heroImgSrc} alt="Students and campus at a university"/>
      </div>
    </section>

    <section className="hx-wrap hx-section">
      <h2 className="hx-title"><span/>{quickBlk?.title||'Quick Access'}</h2>
      <div className="hx-quick">
        {quickItems.map(({name,to,icon:Icon})=><Link className="hx-qcard" to={to} key={name}><div className="hx-qicon"><Icon size={22}/></div><b>{name}</b></Link>)}
      </div>
    </section>

    <section className="hx-wrap hx-section hx-cols">
      <div className="hx-panel hx-notices">
        <div className="hx-panel-head">
          <h2>Important Updates</h2>
          <Link to="/notices">View all notices →</Link>
        </div>
        {latest.map(n=><Link className="hx-notice" to={`/notices/${n.id}`} key={n.id}>
          <time><b>{new Date(n.date).toLocaleDateString('en-IN',{day:'2-digit'})}</b><span>{new Date(n.date).toLocaleDateString('en-IN',{month:'short',year:'numeric'})}</span></time>
          <div className="hx-notice-body">
            <div className="hx-chips"><span className="hx-chip">{n.category}</span>{n.isNew&&<span className="hx-chip hx-chip-new">NEW</span>}</div>
            <span className="hx-notice-title">{n.title}</span>
          </div>
          <ArrowRight className="hx-notice-arrow" size={17}/>
        </Link>)}
      </div>
      <div className="hx-about">
        <img src={aboutImgSrc||campus} alt={aboutImgBlk?.caption||'College campus building'}/>
        <h2>{aboutImgBlk?.caption||homePage?.title||'About Our College'}</h2>
        <p>{aboutText}</p>
        <Link className="hx-btn hx-btn-navy" to="/about/overview">Read more <ArrowRight size={15}/></Link>
      </div>
    </section>

    <section className="hx-stats">
      <div className="hx-wrap hx-stats-grid">
        {(statsBlk?.stats?.length?statsBlk.stats.map(s=>[s.value,s.label]):[['5,000+','Students'],['120+','Faculty'],['18','Departments'],['50 Years','of Excellence']]).map(([num,label]:any)=><div className="hx-stat" key={label}><strong>{num}</strong><span>{label}</span></div>)}
      </div>
    </section>

    <section className="hx-wrap hx-depts">
      <div className="hx-heading">
        <span className="hx-eyebrow hx-eyebrow-dark">LEARN AND GROW</span>
        <h2>{deptHeadBlk?.title||'Explore Our Departments'}</h2>
        <p>{deptSubBlk?.text||'Discover academic programmes designed to help you build your future.'}</p>
      </div>
      <div className="hx-dept-grid">
        {liveDepts.slice(0,3).map((d,i)=><Link className="hx-dept" to={`/academics/departments/${d.slug||d.id}`} key={d.id}><div className="hx-dept-icon">{i===0?<FlaskConical size={22}/>:i===1?<BookOpen size={22}/>:<Globe2 size={22}/>}</div><small>{d.faculty}</small><h3>{d.name}</h3><span className="hx-dept-link">Explore department →</span></Link>)}
        <div className="hx-contact">
          <span className="hx-eyebrow">GET IN TOUCH</span>
          <h3>{contactBlk?.title||'Start your journey with us.'}</h3>
          <p>{contactBlk?.subtitle||'Have a question about admissions, academics or campus life? Our team is here to help.'}</p>
          <Link className="hx-btn hx-btn-gold" to={contactBtnBlk?.link||'/contact'}>{contactBtnBlk?.buttonText||'Contact Us'} <ArrowRight size={16}/></Link>
        </div>
      </div>
    </section>

    <section className="hx-wrap hx-section">
      <div className="hx-heading hx-heading-row">
        <div>
          <span className="hx-eyebrow hx-eyebrow-dark">CAMPUS LIFE</span>
          <h2>{galleryBlk?.title||'Life at Our College'}</h2>
        </div>
        <Link className="hx-more" to="/gallery">View gallery →</Link>
      </div>
      <div className="hx-gallery">
        {galleryImgs.map((g:any,i:number)=>g.image?<img key={i} src={g.image} alt={g.title||'Campus life'}/>:null)}
      </div>
    </section>

    {extraBlocks.length>0&&<section className="hx-wrap hx-section" style={{paddingBottom:64}}><div className="content-card designed-article">{extraBlocks.map(blk=>{
    if(blk.type==='heading')return <h2 key={blk.id}>{blk.title}</h2>;
    if(blk.type==='text')return <p key={blk.id}>{blk.text}</p>;
    if(blk.type==='image'&&blk.image)return <figure className={`designed-figure align-${blk.align||'center'}`} key={blk.id}><img src={blk.image} alt={blk.caption||''}/>{blk.caption&&<figcaption>{blk.caption}</figcaption>}</figure>;
    if(blk.type==='list')return <div className="designed-list" key={blk.id}>{blk.title&&<h3>{blk.title}</h3>}<ul>{(blk.items||[]).filter(Boolean).map((it,i)=><li key={i}>{it}</li>)}</ul></div>;
    if(blk.type==='cards')return <div className="designed-cards-wrap" key={blk.id}>{blk.title&&<h3>{blk.title}</h3>}<div className="designed-cards-grid">{(blk.cards||[]).map((c,i)=><div className="designed-card" key={i}>{c.image&&<img src={c.image} alt={c.title}/>}<h4>{c.title}</h4><p>{c.text}</p></div>)}</div></div>;
    if(blk.type==='quote')return <blockquote className="designed-quote" key={blk.id} style={blk.image?{backgroundImage:`linear-gradient(90deg,rgba(111,13,17,.88) 0%,rgba(111,13,17,.45) 100%),url("${blk.image}")`,backgroundSize:'cover',backgroundPosition:'center',color:'#fff'}:undefined}><strong>{blk.title}</strong>{blk.subtitle&&<small>{blk.subtitle}</small>}</blockquote>;
    if(blk.type==='timeline')return <div className="designed-timeline-wrap" key={blk.id}>{blk.title&&<h3>{blk.title}</h3>}<div className="designed-timeline">{(blk.timeline||[]).map((t,i)=><div className="designed-tl-item" key={i}><span className="tl-year">{t.year}</span><div className="tl-body"><h4>{t.title}</h4><p>{t.text}</p></div></div>)}</div></div>;
    if(blk.type==='button'&&blk.buttonText)return <div className="designed-btn-row" key={blk.id}><Link className="btn btn-primary" to={blk.link||'#'}>{blk.buttonText} <ArrowRight size={16}/></Link></div>;
    return null;
  })}</div></section>}
  </div>}
export function Notices(){const loc=useLocation(),params=new URLSearchParams(loc.search);const [q,setQ]=useState(params.get('q')||''),[cat,setCat]=useState(params.get('category')||'all'),[page,setPage]=useState(Number(params.get('page')||1));const filtered=useMemo(()=>notices.filter(n=>(n.title.toLowerCase().includes(q.toLowerCase()))&&(cat==='all'||n.category===cat)),[q,cat]);const pages=Math.max(1,Math.ceil(filtered.length/10));const shown=filtered.slice((page-1)*10,page*10);return <div className="container inner-page"><Breadcrumb/><div className="page-heading"><span>STAY INFORMED</span><h1>Notices & Announcements</h1><p>Latest announcements, circulars and updates from the college.</p></div><div className="filter-bar"><label className="filter-search"><Search/><input value={q} onChange={e=>{setQ(e.target.value);setPage(1)}} placeholder="Search notices by title..."/></label><select value={cat} onChange={e=>{setCat(e.target.value);setPage(1)}} aria-label="Filter by category"><option value="all">All categories</option>{['admission','examination','result','tender','recruitment','event','general'].map(c=><option key={c}>{c}</option>)}</select></div><div className="notice-list">{shown.map(n=><article className="notice-list-row" key={n.id}><time>{new Date(n.date).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</time><span className={`category ${n.category}`}>{n.category}</span><div><h3>{n.title}{n.isNew&&<em>NEW</em>}</h3><small>Official college announcement · Ref: {n.id.toUpperCase()}</small></div><button className="download-link" onClick={()=>window.print()}><Download size={16}/> Print</button></article>)}{!shown.length&&<div className="empty-state">No notices match your search. Try another keyword or category.</div>}</div><div className="pagination"><span>Showing {filtered.length?((page-1)*10+1):0}–{Math.min(page*10,filtered.length)} of {filtered.length} notices</span><div><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</button><b>{page} / {pages}</b><button disabled={page===pages} onClick={()=>setPage(p=>p+1)}>Next</button></div></div></div>}
function Breadcrumb(){return <div className="breadcrumb"><Link to="/">Home</Link><span>/</span><span>Our College</span></div>}
export function GenericPage(){
  const isMobile=useIsMobile();
  const loc=useLocation(),params=useParams();
  const path=loc.pathname.split('/').filter(Boolean);
  const rawSlug=decodeURIComponent(path[path.length-1]||'overview');
  const slug=(rawSlug==='overview'&&path[0]&&path[0]!=='about')?`${path[0]}-overview`:(['administration','academics','admission','examination'].includes(path[0])&&path.length===1)?`${path[0]}-overview`:rawSlug;
  const [apiPage,setApiPage]=useState<{title:string;content:string;meta_description?:string}|null>(null);
  const [pageUnpublished,setPageUnpublished]=useState(false);
  useEffect(()=>{
    setApiPage(null);
    setPageUnpublished(false);
    const loadPage=()=>{
      const tenantSlug=getActiveTenantSlug();
      const headers={'X-Tenant-Slug':tenantSlug};
      fetch(`${API}/pages/${encodeURIComponent(slug)}/`,{headers,cache:'no-store'})
        .then(async r=>{const d=await r.json().catch(()=>null);return {ok:r.ok,d};})
        .then(({ok,d:data})=>{
          if(ok&&data&&data.title){setApiPage(data);return;}
          if(!ok&&data?.unpublished){setPageUnpublished(true);return;}
          return fetch(`${API}/pages/`,{headers,cache:'no-store'}).then(r=>r.ok?r.json():null).then(list=>{
            const arr=Array.isArray(list)?list:(list?.results||[]);
            const isSecOv=rawSlug==='overview'||rawSlug===`${path[0]}-overview`||rawSlug.endsWith('-overview')||path.length===1;
            const match=arr.find((p:any)=>p.slug===slug||p.slug===rawSlug||(isSecOv&&p.section===path[0]&&p.show_in_dropdown===false)||(isSecOv&&p.section===path[0]));
            if(match&&match.title)setApiPage(match);
          });
        })
        .catch(()=>{});
    };
    loadPage();
    window.addEventListener('focus',loadPage);
    return ()=>window.removeEventListener('focus',loadPage);
  },[slug,rawSlug,path[0],path.length]);
  const fallbackTitle=(slug==='overview'?path[0]||'About':slug).replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
  const title=apiPage?.title||fallbackTitle;
  const rawDesigned=parsePageContent(apiPage?.content);
  const isGenericPlaceholder=Boolean(rawDesigned&&rawDesigned.blocks.length>0&&rawDesigned.blocks.every(b=>b.id==='sec-head'||b.id==='sec-text'));
  const isResearch=path[0]==='research'||(apiPage as any)?.section==='research'||slug==='research';
  const isAlumni=path[0]==='alumni'||(apiPage as any)?.section==='alumni'||slug==='alumni'||slug==='alumni-cell';
  const isNirf=path[0]==='nirf'||(apiPage as any)?.section==='nirf'||slug==='nirf';
  const isOpac=path[0]==='opac'||(apiPage as any)?.section==='opac'||slug==='opac';
  const isRti=path[0]==='rti'||(apiPage as any)?.section==='rti'||slug==='rti';
  const isFacilities=path[0]==='facilities'||(apiPage as any)?.section==='facilities'||slug==='facilities';
  const isCentral=path[0]==='centralized-facilities'||(apiPage as any)?.section==='centralized-facilities'||slug==='centralized-facilities';
  const isSports=path[0]==='sports'||path[0]==='sports-council'||(apiPage as any)?.section==='sports'||(apiPage as any)?.section==='sports-council'||slug==='sports'||slug==='sports-council';
  const isSamarth=path[0]==='samarth'||path[0]==='samarth-portal'||(apiPage as any)?.section==='samarth'||(apiPage as any)?.section==='samarth-portal'||slug==='samarth'||slug==='samarth-portal';
  const designed=isGenericPlaceholder&&(path[0]==='academics'||path[0]==='admission'||path[0]==='examination'||path[0]==='naac'||path[0]==='iqac'||isResearch||isAlumni||isNirf||isOpac||isRti||isFacilities||isCentral||isSports||isSamarth||path[0]==='administration'||slug==='naac'||slug==='iqac'||(apiPage as any)?.section==='academics'||(apiPage as any)?.section==='admission'||(apiPage as any)?.section==='examination'||(apiPage as any)?.section==='naac'||(apiPage as any)?.section==='iqac'||(apiPage as any)?.section==='administration')?null:rawDesigned;
  const plainApiContent=apiPage?.content&&!String(apiPage.content).trim().startsWith('{')?apiPage.content:null;
  const [docsByCategory,setDocsByCategory]=useState<Record<string,CmsDocument[]>>({});
  useEffect(()=>{
    const cats=Array.from(new Set((designed?.blocks||[]).filter(b=>b.type==='documents'&&b.documentsCategory).map(b=>b.documentsCategory as string)));
    if(!cats.length&&(path[0]==='naac'||(apiPage as any)?.section==='naac'||slug==='naac')) cats.push('naac');
    if(!cats.length&&(path[0]==='iqac'||(apiPage as any)?.section==='iqac'||slug==='iqac')) cats.push('iqac');
    if(!cats.length&&isResearch) cats.push('research');
    if(!cats.length&&isNirf) cats.push('nirf');
    if(!cats.length&&isRti) cats.push('rti');
    if(!cats.length) return;
    const tenantSlug=getActiveTenantSlug();
    Promise.all(cats.map(cat=>fetch(`${API}/documents/?category=${encodeURIComponent(cat)}`,{headers:{'X-Tenant-Slug':tenantSlug}})
      .then(r=>r.ok?r.json():null)
      .then(data=>{const raw=data?(Array.isArray(data)?data:(data.results||[])):[];return [cat,raw] as [string,CmsDocument[]]})
      .catch(()=>[cat,[]] as [string,CmsDocument[]])
    )).then(pairs=>setDocsByCategory(Object.fromEntries(pairs)));
  },[apiPage?.content,slug,path[0]]);
  const isDept=loc.pathname.includes('/departments');
  const isVisionMission=slug==='vision-mission'||slug==='vision';
  const dept=departments.find(d=>d.id===params.id||d.id===slug);
  if(pageUnpublished){
    return <div className="container inner-page"><Breadcrumb/><div className="content-card" style={{textAlign:'center',padding:'56px 24px'}}><h2>Page Currently Unpublished</h2><p>This page has been hidden by the college administrator.</p></div></div>;
  }
  return <div className="container inner-page full-bleed-page"><Breadcrumb/><div className="page-heading"><span>OUR COLLEGE</span><h1>{dept?.name||title}</h1><p>{apiPage?.meta_description||'Explore information, resources and opportunities at Our College.'}</p></div>{isDept?<div className="content-card"><h2>{dept?.name||'Faculties and Departments'}</h2><p>{dept?`${dept.name} is part of ${dept.faculty}. The department offers a supportive academic environment with a focus on teaching, learning and research.`:'Explore our academic departments and discover programmes across the faculties.'}</p>{dept?<><h3>Programmes offered</h3><ul>{dept.programmes.map(p=><li key={p}>{p}</li>)}</ul></>:<div className="department-grid">{departments.map(d=><Link className="department-card" to={`/academics/departments/${d.id}`} key={d.id}><small>{d.faculty}</small><h3>{d.name}</h3><span>View details <ArrowRight size={15}/></span></Link>)}</div>}</div>:isVisionMission?<section className="vm"><div className="vm-head"><h2>{title}</h2><p>{apiPage?.meta_description||'Our guiding principles, purpose, and commitment to academic excellence.'}</p></div><div className="vm-grid">{designed&&designed.blocks.length>0?designed.blocks.map(blk=>{
    if(blk.type==='list'){const isMission=/mission/i.test(blk.title||'');return <div className="vm-card" key={blk.id}><div className="vm-icon">{isMission?<Target/>:<Eye/>}</div>{blk.title&&<h3>{blk.title}</h3>}<ul>{(blk.items||[]).filter(Boolean).map((it,i)=><li key={i}>{it}</li>)}</ul></div>;}
    if(blk.type==='text'){return <div className="vm-card" key={blk.id}><div className="vm-icon"><Eye/></div>{blk.title&&<h3>{blk.title}</h3>}<p>{blk.text}</p></div>;}
    if(blk.type==='cards'){return (blk.cards||[]).map((c,i)=>{const isMission=/mission/i.test(c.title||'');return <div className="vm-card" key={`${blk.id}-${i}`}><div className="vm-icon">{isMission?<Target/>:<Eye/>}</div>{c.title&&<h3>{c.title}</h3>}<p>{c.text}</p></div>;});}
    return null;
  }):plainApiContent?<div className="vm-card"><div className="vm-icon"><Eye/></div><h3>{title}</h3>{plainApiContent.split('\n').filter(Boolean).map((para,idx)=><p key={idx}>{para}</p>)}</div>:<><div className="vm-card"><div className="vm-icon"><Eye/></div><h3>Our Vision</h3><p>To be a premier institution of higher learning that nurtures intellectual curiosity, ethical leadership, and inclusive excellence for societal transformation.</p></div><div className="vm-card"><div className="vm-icon"><Target/></div><h3>Our Mission</h3><ul><li>Deliver accessible, high-quality education across diverse disciplines.</li><li>Foster a culture of research, innovation, and critical inquiry.</li><li>Empower students with skills, values, and social responsibility.</li><li>Build strong community, industry, and academic partnerships.</li></ul></div></>}</div></section>:<article className={`content-card designed-article${(path[0]==='academics'||(apiPage as any)?.section==='academics')?' is-acad-alt':(path[0]==='admission'||(apiPage as any)?.section==='admission')?' is-adm-d':(path[0]==='examination'||(apiPage as any)?.section==='examination')?' is-exam-e':(path[0]==='naac'||(apiPage as any)?.section==='naac'||slug==='naac'||path[0]==='iqac'||(apiPage as any)?.section==='iqac'||slug==='iqac')?' is-naac is-quality':isResearch?' is-lab':isAlumni?' is-alumni':isNirf?' is-nirf':isOpac?' is-opac':isRti?' is-rti':isFacilities?' is-facilities':isCentral?' is-central':isSports?' is-sports-b':isSamarth?' is-samarth':(path[0]==='administration'||(apiPage as any)?.section==='administration')?' is-rdwu-grid':''}`}>{designed&&designed.blocks.length>0?designed.blocks.map((blk,blkIdx,allBlks)=>{
    const blkImg=isMobile?(blk.mobileImage||blk.image):blk.image;
    if(blk.type==='hero')return (isSports||isSamarth)?<div className="designed-hero" key={blk.id}><div className="hero-text"><h2>{blk.title}</h2>{blk.subtitle&&<p>{blk.subtitle}</p>}{blk.buttonText&&(/^https?:\/\//i.test(blk.link||'')?<a className="btn" href={blk.link} target="_blank" rel="noreferrer">{blk.buttonText} <ArrowRight size={15}/></a>:<Link className="btn" to={blk.link||'#'}>{blk.buttonText} <ArrowRight size={15}/></Link>)}</div><figure className="img-slot hero-img">{blkImg&&<img src={blkImg} alt={blk.title||'Banner image'} onError={e=>{e.currentTarget.style.display='none'}}/>}<span className="img-ph">Add image</span><figcaption>Banner image</figcaption></figure></div>:<div className="designed-hero" key={blk.id} style={{backgroundImage:blkImg?(isResearch?`url("${blkImg}")`:`linear-gradient(90deg,rgba(111,13,17,.90) 0%,rgba(111,13,17,.28) 100%),url("${blkImg}")`):undefined}}><h2>{blk.title}</h2>{blk.subtitle&&<p>{blk.subtitle}</p>}{isOpac?<div className="searchbar"><span>Search by title, author, subject or keyword</span><Link className="btn" to={blk.link||'/lms'}>{blk.buttonText||'Open Library LMS'}</Link></div>:blk.buttonText&&<Link className="btn btn-gold" to={blk.link||'#'}>{blk.buttonText} <ArrowRight size={15}/></Link>}</div>;
    if(blk.type==='heading')return <h2 key={blk.id}>{blk.title}</h2>;
    if(blk.type==='text')return <p key={blk.id}>{blk.text}</p>;
    if(blk.type==='image'){
      if(isSports){
        if(blkIdx>0&&allBlks[blkIdx-1].type==='image')return null;
        const group:typeof allBlks=[];
        for(let j=blkIdx;j<allBlks.length&&allBlks[j].type==='image';j++)group.push(allBlks[j]);
        return <div className="gallery" key={blk.id}>{group.map((g,gi)=>{const gImg=isMobile?(g.mobileImage||g.image):g.image;return <figure className={`img-slot g${gi+1}`} key={g.id}>{gImg&&<img src={gImg} alt={g.caption||`Gallery ${gi+1}`} onError={e=>{e.currentTarget.style.display='none'}}/>}<span className="img-ph">Add image</span>{g.caption&&<figcaption>{g.caption}</figcaption>}</figure>})}</div>;
      }
      if(isSamarth)return <div className="browser" key={blk.id}><div className="browser-bar"><i/><i/><i/><b>samarth portal</b></div><figure className="img-slot shot">{blkImg&&<img src={blkImg} alt={blk.caption||'Samarth Portal screen'} onError={e=>{e.currentTarget.style.display='none'}}/>}<span className="img-ph">Add image</span><figcaption>{blk.caption||'Samarth Portal screen'}</figcaption></figure></div>;
      if(blkImg)return <figure className={`designed-figure align-${blk.align||'center'}`} key={blk.id}><img src={blkImg} alt={blk.caption||title}/>{blk.caption&&<figcaption>{blk.caption}</figcaption>}</figure>;
      return null;
    }
    if(blk.type==='list'){const isVision=/vision/i.test(blk.title||'');const isMission=/mission/i.test(blk.title||'');return <div className={`designed-list${isVision?' is-vision':''}${isMission?' is-mission':''}`} key={blk.id}>{blk.title&&<h3>{isVision&&<Eye size={20}/>}{isMission&&<Target size={20}/>}{blk.title}</h3>}<ul>{(blk.items||[]).filter(Boolean).map((it,i)=>{const nirfMatch=isNirf?it.match(/^([A-Z]{2,4})\s*-\s*([^:]+):\s*(.+)$/):null;return nirfMatch?<li key={i}><span className="chip">{nirfMatch[1]}</span><div><strong>{nirfMatch[2]}</strong><span>{nirfMatch[3]}</span></div></li>:<li key={i}>{it}</li>})}</ul></div>;}
    if(blk.type==='cards')return <div className="designed-cards-wrap" key={blk.id}>{blk.title&&<h3>{blk.title}</h3>}<div className="designed-cards-grid">{(blk.cards||[]).map((c,i)=>{const cImg=isMobile?(c.mobileImage||c.image):c.image;return isSports?<div className="designed-card" key={i}><figure className="img-slot card-img">{cImg&&<img src={cImg} alt={c.title} onError={e=>{e.currentTarget.style.display='none'}}/>}<span className="img-ph">Add image</span><figcaption>{c.title}</figcaption></figure><div className="card-body"><h4>{c.title}</h4><p>{c.text}</p></div></div>:<div className="designed-card" key={i}>{cImg&&<img src={cImg} alt={c.title}/>}<h4>{c.title}</h4><p>{c.text}</p></div>})}</div></div>;
    if(blk.type==='stats')return <div className="designed-stats" key={blk.id}>{(blk.stats||[]).map((s,i)=><div className="designed-stat" key={i}><strong>{s.value}</strong><span>{s.label}</span></div>)}</div>;
    if(blk.type==='quote')return <blockquote className="designed-quote" key={blk.id} style={blkImg?{backgroundImage:`linear-gradient(90deg,rgba(111,13,17,.88) 0%,rgba(111,13,17,.45) 100%),url("${blkImg}")`,backgroundSize:'cover',backgroundPosition:'center',color:'#fff'}:undefined}><strong>{blk.title}</strong>{blk.subtitle&&<small>{blk.subtitle}</small>}</blockquote>;
    if(blk.type==='timeline')return <div className="designed-timeline-wrap" key={blk.id}>{blk.title&&<h3>{blk.title}</h3>}<div className="designed-timeline">{(blk.timeline||[]).map((t,i)=><div className="designed-tl-item" key={i}><span className="tl-year">{t.year}</span><div className="tl-body"><h4>{t.title}</h4><p>{t.text}</p></div></div>)}</div></div>;
    if(blk.type==='button'&&blk.buttonText)return <div className="designed-btn-row" key={blk.id}>{isOpac&&<p>Already a member? Sign in to manage your account.</p>}<Link className="btn btn-primary" to={blk.link||'#'}>{blk.buttonText} <ArrowRight size={16}/></Link></div>;
    if(blk.type==='documents'){
      const docs=(docsByCategory[blk.documentsCategory||'']||[]).filter(d=>d.is_published!==false);
      return <div className="designed-documents" id={(isNirf||isRti)?'documents':undefined} key={blk.id}>
        {blk.title&&<h3>{blk.title}</h3>}
        {docs.length?<div className="documents-table-wrap"><table className="documents-table"><thead><tr><th>Year</th><th>Title</th><th>Description</th><th>Download</th></tr></thead><tbody>{docs.map(d=><tr key={d.id}><td data-label="Year">{d.year||'—'}</td><td data-label="Title">{d.title}</td><td data-label="Description">{d.description||'—'}</td><td data-label="Download">{d.file?<a className="download-link" href={d.file} target="_blank" rel="noreferrer"><Download size={14}/> Download</a>:'—'}</td></tr>)}</tbody></table></div>:<p>No documents published yet.</p>}
      </div>;
    }
    return null;
  }):(path[0]==='administration'||(apiPage as any)?.section==='administration')?<>
    <div className="designed-hero"><h2>{title}</h2><p>{apiPage?.meta_description||'Guiding the college with vision, integrity and academic leadership.'}</p><Link className="btn" to="/contact">Contact the Administration <ArrowRight size={15}/></Link></div>
    <blockquote className="designed-quote"><strong>Guided by integrity, committed to excellence.</strong><small>Our administrative commitment</small></blockquote>
    <h2>About Administration</h2>
    <p>{plainApiContent||'The Administration oversees the academic, financial, and operational governance of the college, working with the Governing Body and statutory committees to ensure that teaching, research, and student welfare remain at the centre of every decision.'}</p>
    <div className="designed-cards-wrap"><h3>Leadership &amp; Key Officers</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Chancellor</h4><p>Head of the institution. Presides over convocation and confers degrees and honours on behalf of the college.</p></div>
      <div className="designed-card"><h4>Principal / Vice-Chancellor</h4><p>Chief academic and executive officer. Leads academic planning, quality assurance and institutional development.</p></div>
      <div className="designed-card"><h4>Registrar</h4><p>Custodian of records and the seal. Oversees admissions records, statutory compliance and official correspondence.</p></div>
      <div className="designed-card"><h4>Controller of Examinations</h4><p>Responsible for the conduct of examinations, evaluation, and the publication of results.</p></div>
      <div className="designed-card"><h4>Finance Officer</h4><p>Manages the budget, accounts and audits, and advises the Governing Body on financial matters.</p></div>
      <div className="designed-card"><h4>Dean of Student Welfare</h4><p>Supports students through counselling, scholarships, discipline and extracurricular life.</p></div>
    </div></div>
    <div className="designed-list"><h3>Statutory Bodies</h3><ul><li>Governing Body</li><li>Academic Council</li><li>Finance Committee</li><li>Planning and Evaluation Board</li><li>Internal Quality Assurance Cell (IQAC)</li><li>Grievance Redressal Cell</li><li>Internal Complaints Committee</li><li>Anti-Ragging Committee</li></ul></div>
    <div className="designed-list"><h3>Key Offices</h3><ul><li>Office of the Registrar</li><li>Examination Section</li><li>Accounts Section</li><li>Admission Cell</li><li>Student Welfare Office</li><li>Central Library</li><li>Estate and Maintenance</li></ul></div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/notices">Browse latest notices <ArrowRight size={16}/></Link></div>
  </>: (path[0]==='academics'||(apiPage as any)?.section==='academics')?<>
    <div className="designed-hero"><h2>Academics at Our College</h2><p>Programmes, departments and learning support designed to help every student succeed.</p><Link className="btn" to="/academics/departments">Explore Departments <ArrowRight size={15}/></Link></div>
    <div className="designed-stats"><div className="designed-stat"><strong>5,000+</strong><span>Students</span></div><div className="designed-stat"><strong>120+</strong><span>Faculty</span></div><div className="designed-stat"><strong>18</strong><span>Departments</span></div><div className="designed-stat"><strong>50 Years</strong><span>of Excellence</span></div></div>
    <h2>Academic Overview</h2>
    <p>{plainApiContent||'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. Our departments offer a supportive environment with a strong focus on teaching, learning and research, backed by a central library, an examination portal and dedicated student support.'}</p>
    <div className="designed-cards-wrap"><h3>Programmes &amp; Levels</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Undergraduate (UG)</h4><p>Foundation programmes that build subject knowledge, critical thinking and practical skills across the faculties.</p></div>
      <div className="designed-card"><h4>Postgraduate (PG)</h4><p>Advanced study with deeper specialisation, seminars and project work in your chosen discipline.</p></div>
      <div className="designed-card"><h4>Doctoral (PhD)</h4><p>Supervised research programmes for scholars who want to contribute original work to their field.</p></div>
      <div className="designed-card"><h4>Research &amp; Innovation</h4><p>Departments and faculty encourage inquiry, publications and collaboration beyond the classroom.</p></div>
    </div></div>
    <blockquote className="designed-quote"><strong>Knowledge, character and curiosity.</strong><small>Our academic approach</small></blockquote>
    <div className="designed-list"><h3>Academic Highlights</h3><ul><li>Semester-based curriculum with internal assessment</li><li>Experienced faculty across 18 departments</li><li>Central library with books, journals and N-LIST e-resources</li><li>Online examination portal for admit cards and results</li><li>Academic calendar published every session</li></ul></div>
    <div className="designed-list"><h3>Quick Links</h3><ul><li>Academic Calendar</li><li>Faculties and Departments</li><li>Examination and Results</li><li>Central Library</li><li>Latest Notices</li></ul></div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/notices">Browse latest notices <ArrowRight size={16}/></Link></div>
  </>: (path[0]==='admission'||(apiPage as any)?.section==='admission')?<>
    <div className="designed-hero"><h2>Admissions at Our College</h2><p>Begin your journey with us. Find out how to apply, what you need, and where to get help.</p><Link className="btn" to="/admission/ug">Apply for UG Admission <ArrowRight size={15}/></Link></div>
    <h2>Admission Overview</h2>
    <p>{plainApiContent||'Our College welcomes students from every background who are ready to learn, grow and contribute. Admission notices, eligibility details, important dates and downloadable forms are published through the college notice board. Please check it regularly during the admission period.'}</p>
    <div className="designed-cards-wrap"><h3>How to Apply</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Check the notice</h4><p>Read the latest admission notice for eligibility, programmes, seats and important dates.</p></div>
      <div className="designed-card"><h4>Fill in the application</h4><p>Complete the application form with accurate personal and academic details.</p></div>
      <div className="designed-card"><h4>Submit your documents</h4><p>Upload or submit the required documents and verify them against the checklist.</p></div>
      <div className="designed-card"><h4>Confirm your admission</h4><p>Complete the fee payment and verification steps to confirm your seat.</p></div>
    </div></div>
    <blockquote className="designed-quote"><strong>Your journey begins here.</strong><small>Admissions open to all eligible candidates</small></blockquote>
    <div className="designed-list"><h3>Documents Checklist</h3><ul><li>Previous qualification mark sheet and certificate</li><li>Proof of identity</li><li>Recent passport-size photographs</li><li>Transfer or migration certificate, if applicable</li><li>Any other document mentioned in the admission notice</li></ul></div>
    <div className="designed-list"><h3>Quick Links</h3><ul><li>UG Admission</li><li>PG Admission</li><li>PhD Admission</li><li>Admission Notices</li><li>Contact Admission Cell</li></ul></div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/notices">View admission notices <ArrowRight size={16}/></Link></div>
  </>: (path[0]==='examination'||(apiPage as any)?.section==='examination')?<>
    <div className="designed-hero"><h2>Examination at Our College</h2><p>Schedules, admit cards, internal assessment and results, all in one place.</p><Link className="btn" to="/examination/student-login">Student Login <ArrowRight size={15}/></Link></div>
    <h2>Examination Overview</h2>
    <p>{plainApiContent||'The Examination Section conducts examinations and evaluation in a fair, transparent and timely manner. Routines, circulars, forms and results are published through the college notice board and the examination portal, so students are encouraged to check both regularly.'}</p>
    <div className="designed-cards-wrap"><h3>Examination Process</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Check the schedule</h4><p>Read the examination notice and routine for dates, papers and centres.</p></div>
      <div className="designed-card"><h4>Submit forms and download admit card</h4><p>Complete the examination form and download your admit card from the portal.</p></div>
      <div className="designed-card"><h4>Appear for the examination</h4><p>Carry your admit card and a valid ID, and follow the examination rules.</p></div>
      <div className="designed-card"><h4>View your results</h4><p>Check internal assessment and semester results on the student portal once published.</p></div>
    </div></div>
    <blockquote className="designed-quote"><strong>Fair, transparent and timely.</strong><small>Our examination commitment</small></blockquote>
    <div className="designed-list"><h3>Student Services</h3><ul><li>Download admit cards and examination forms</li><li>View internal assessment marks</li><li>View semester results</li><li>Access library and academic portal services</li><li>Read examination notifications</li></ul></div>
    <div className="designed-list"><h3>Quick Links</h3><ul><li>Student Login</li><li>Online Exams and Results</li><li>Examination Rules</li><li>Examination Notifications</li><li>Download Forms</li></ul></div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/examination/notifications">View exam notifications <ArrowRight size={16}/></Link></div>
  </>: (path[0]==='naac'||(apiPage as any)?.section==='naac'||slug==='naac')?(()=>{const naacDocs=(docsByCategory['naac']||[]).filter(d=>d.is_published!==false);return <>
    <div className="designed-hero"><h2>NAAC Accreditation</h2><p>Our commitment to quality, accountability and continuous improvement in higher education.</p><Link className="btn" to="/iqac">Visit IQAC <ArrowRight size={15}/></Link></div>
    <h2>About NAAC</h2>
    <p>{plainApiContent||'The National Assessment and Accreditation Council (NAAC) assesses and accredits higher education institutions in India. Our College takes part in this process to review its strengths, identify areas for growth and keep improving the learning experience for every student. Reports, certificates and data related to accreditation are published on this page.'}</p>
    <div className="designed-cards-wrap"><h3>The Seven NAAC Criteria</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Curricular Aspects</h4><p>Curriculum design, development and enrichment, with feedback from stakeholders.</p></div>
      <div className="designed-card"><h4>Teaching-Learning and Evaluation</h4><p>Student enrolment, teaching methods, faculty quality and evaluation processes.</p></div>
      <div className="designed-card"><h4>Research, Innovations and Extension</h4><p>Research promotion, publications, consultancy and community outreach.</p></div>
      <div className="designed-card"><h4>Infrastructure and Learning Resources</h4><p>Physical facilities, library, IT infrastructure and their upkeep.</p></div>
      <div className="designed-card"><h4>Student Support and Progression</h4><p>Scholarships, mentoring, placement support and student progression.</p></div>
      <div className="designed-card"><h4>Governance, Leadership and Management</h4><p>Vision, strategic planning, institutional leadership and financial management.</p></div>
      <div className="designed-card"><h4>Institutional Values and Best Practices</h4><p>Inclusivity, environmental awareness, ethics and distinctive practices.</p></div>
    </div></div>
    <blockquote className="designed-quote"><strong>Quality is a continuous journey.</strong><small>Our approach to accreditation</small></blockquote>
    <div className="designed-list"><h3>Why Accreditation Matters</h3><ul><li>Benchmarks the quality of teaching and learning</li><li>Encourages regular self-review and improvement</li><li>Builds trust with students, parents and employers</li><li>Supports institutional recognition and development</li></ul></div>
    <div className="designed-list"><h3>Quick Links</h3><ul><li>IQAC</li><li>Annual Quality Assurance Report (AQAR)</li><li>Self Study Report (SSR)</li><li>Latest Notices</li><li>Contact IQAC</li></ul></div>
    <div className="designed-documents"><h3>NAAC Documents</h3>{naacDocs.length?<div className="documents-table-wrap"><table className="documents-table"><thead><tr><th>Year</th><th>Title</th><th>Description</th><th>Download</th></tr></thead><tbody>{naacDocs.map(d=><tr key={d.id}><td data-label="Year">{d.year||'—'}</td><td data-label="Title">{d.title}</td><td data-label="Description">{d.description||'—'}</td><td data-label="Download">{d.file?<a className="download-link" href={d.file} target="_blank" rel="noreferrer"><Download size={14}/> Download</a>:'—'}</td></tr>)}</tbody></table></div>:<p>No documents published yet.</p>}</div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/notices">Browse latest notices <ArrowRight size={16}/></Link></div>
  </>})(): (path[0]==='iqac'||(apiPage as any)?.section==='iqac'||slug==='iqac')?(()=>{const iqacDocs=(docsByCategory['iqac']||[]).filter(d=>d.is_published!==false);return <>
    <div className="designed-hero"><h2>Internal Quality Assurance Cell</h2><p>Building a culture of quality, accountability and continuous improvement across the college.</p><Link className="btn" to="/naac">About NAAC <ArrowRight size={15}/></Link></div>
    <h2>About IQAC</h2>
    <p>{plainApiContent||'The Internal Quality Assurance Cell (IQAC) is the college\'s body for planning, monitoring and improving the quality of academic and administrative work. It works with faculty, staff, students and management to set quality benchmarks, review progress and prepare the reports required for accreditation.'}</p>
    <div className="designed-cards-wrap"><h3>Core Functions</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Quality Benchmarks</h4><p>Develops and applies benchmarks for academic and administrative performance.</p></div>
      <div className="designed-card"><h4>Monitoring and Review</h4><p>Reviews teaching, learning and evaluation processes and recommends improvements.</p></div>
      <div className="designed-card"><h4>Learning Resources</h4><p>Promotes the best use of facilities, technology and learning resources for students.</p></div>
      <div className="designed-card"><h4>Reporting and Documentation</h4><p>Prepares the Annual Quality Assurance Report (AQAR) and maintains quality records.</p></div>
    </div></div>
    <blockquote className="designed-quote"><strong>Improving quality, every year.</strong><small>The IQAC commitment</small></blockquote>
    <div className="designed-list"><h3>IQAC Composition</h3><ul><li>Chairperson: the head of the institution</li><li>Senior teachers and faculty representatives</li><li>Representative of the management</li><li>Administrative officers</li><li>Representatives of students, alumni and employers</li><li>IQAC Coordinator</li></ul></div>
    <div className="designed-list"><h3>Quick Links</h3><ul><li>NAAC Accreditation</li><li>Annual Quality Assurance Report (AQAR)</li><li>Minutes of IQAC Meetings</li><li>Best Practices</li><li>Latest Notices</li></ul></div>
    <div className="designed-documents"><h3>IQAC Documents</h3>{iqacDocs.length?<div className="documents-table-wrap"><table className="documents-table"><thead><tr><th>Year</th><th>Title</th><th>Description</th><th>Download</th></tr></thead><tbody>{iqacDocs.map(d=><tr key={d.id}><td data-label="Year">{d.year||'—'}</td><td data-label="Title">{d.title}</td><td data-label="Description">{d.description||'—'}</td><td data-label="Download">{d.file?<a className="download-link" href={d.file} target="_blank" rel="noreferrer"><Download size={14}/> Download</a>:'—'}</td></tr>)}</tbody></table></div>:<p>No documents published yet.</p>}</div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/notices">Browse latest notices <ArrowRight size={16}/></Link></div>
  </>})(): isResearch?(()=>{const researchDocs=(docsByCategory['research']||[]).filter(d=>d.is_published!==false);return <>
    <div className="designed-hero"><h2>Research &amp; Development</h2><p>Encouraging curiosity, innovation and original work among our faculty and students.</p><Link className="btn" to="/academics/departments">Explore Departments <ArrowRight size={15}/></Link></div>
    <h2>About R&amp;D</h2>
    <p>{plainApiContent||'Research and development is a core part of academic life at Our College. Faculty members and students are encouraged to ask questions, test ideas and share their findings through projects, publications and collaboration. This section brings together our research policies, publications and support services.'}</p>
    <div className="designed-cards-wrap"><h3>Focus Areas</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Faculty Research</h4><p>Ongoing research by faculty across departments, supported by guidance and academic resources.</p></div>
      <div className="designed-card"><h4>Student Projects</h4><p>Project work, dissertations and innovation activities that build research skills early.</p></div>
      <div className="designed-card"><h4>Publications and Patents</h4><p>Papers, books, conference presentations and intellectual property from our community.</p></div>
      <div className="designed-card"><h4>Collaboration and Funding</h4><p>Partnerships with institutions and agencies, and support for research grants.</p></div>
    </div></div>
    <blockquote className="designed-quote"><strong>Curiosity drives discovery.</strong><small>Our research spirit</small></blockquote>
    <div className="designed-list"><h3>Research Support</h3><ul><li>Central library with journals and N-LIST e-resources</li><li>Laboratories and departmental facilities</li><li>Guidance from faculty supervisors</li><li>Research ethics and academic integrity guidelines</li></ul></div>
    <div className="designed-list"><h3>Quick Links</h3><ul><li>Research Publications</li><li>PhD Admission</li><li>Central Library</li><li>Faculties and Departments</li><li>Latest Notices</li></ul></div>
    <div className="designed-documents"><h3>Research Documents</h3>{researchDocs.length?<div className="documents-table-wrap"><table className="documents-table"><thead><tr><th>Year</th><th>Title</th><th>Description</th><th>Download</th></tr></thead><tbody>{researchDocs.map(d=><tr key={d.id}><td data-label="Year">{d.year||'—'}</td><td data-label="Title">{d.title}</td><td data-label="Description">{d.description||'—'}</td><td data-label="Download">{d.file?<a className="download-link" href={d.file} target="_blank" rel="noreferrer"><Download size={14}/> Download</a>:'—'}</td></tr>)}</tbody></table></div>:<p>No documents published yet.</p>}</div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/notices">Browse latest notices <ArrowRight size={16}/></Link></div>
  </>})(): isAlumni?<>
    <div className="designed-hero"><h2>Alumni Cell</h2><p>Keeping our graduates connected to the college and to each other.</p><Link className="btn" to="/contact">Get in touch <ArrowRight size={15}/></Link></div>
    <h2>About the Alumni Cell</h2>
    <p>{plainApiContent||'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. The Alumni Cell keeps former students in touch with the college and with one another, and gives current students a way to learn from those who came before them.'}</p>
    <div className="designed-cards-wrap"><h3>What We Do</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Stay Connected</h4><p>A single place for alumni to update their details and hear from the college.</p></div>
      <div className="designed-card"><h4>Mentoring</h4><p>Alumni guiding current students on studies, careers and further education.</p></div>
      <div className="designed-card"><h4>Events and Meets</h4><p>Reunions, talks and interaction sessions announced through the notice board.</p></div>
      <div className="designed-card"><h4>Giving Back</h4><p>Ways for alumni to support the college and its students.</p></div>
    </div></div>
    <div className="designed-timeline-wrap"><h3>How to Get Involved</h3><div className="designed-timeline">
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Register</h4><p>Share your details with the Alumni Cell.</p></div></div>
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Connect</h4><p>Receive updates and invitations to events.</p></div></div>
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Contribute</h4><p>Mentor, speak or support in a way that suits you.</p></div></div>
    </div></div>
    <div className="designed-list"><h3>Alumni Services</h3><ul><li>Alumni registration and records</li><li>Certificates and document requests through the college office</li><li>Invitations to college events</li><li>Access to the Central Library as permitted</li></ul></div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/contact">Contact the Alumni Cell <ArrowRight size={16}/></Link></div>
  </>: isNirf?(()=>{const nirfDocs=(docsByCategory['nirf']||[]).filter(d=>d.is_published!==false);return <>
    <div className="designed-hero"><h2>NIRF</h2><p>National Institutional Ranking Framework: our data, reports and submissions in one place.</p><a className="btn" href="#documents">View documents &darr;</a></div>
    <h2>About NIRF</h2>
    <p>{plainApiContent||'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to NIRF, the framework used in India to rank higher education institutions.'}</p>
    <div className="designed-list"><h3>The Five Parameters</h3><ul className="param-list">
      <li><span className="chip">TLR</span><div><strong>Teaching, Learning and Resources</strong><span>Faculty, student strength, resources and teaching quality.</span></div></li>
      <li><span className="chip">RPP</span><div><strong>Research and Professional Practice</strong><span>Publications, patents, projects and professional practice.</span></div></li>
      <li><span className="chip">GO</span><div><strong>Graduation Outcomes</strong><span>Examination results, progression to higher studies and placement.</span></div></li>
      <li><span className="chip">OI</span><div><strong>Outreach and Inclusivity</strong><span>Diversity, access and support for all sections of students.</span></div></li>
      <li><span className="chip">PR</span><div><strong>Perception</strong><span>How the institution is seen by peers, employers and the public.</span></div></li>
    </ul></div>
    <div className="designed-documents" id="documents"><h3>NIRF Documents</h3>{nirfDocs.length?<div className="documents-table-wrap"><table className="documents-table"><thead><tr><th>Year</th><th>Title</th><th>Description</th><th>Download</th></tr></thead><tbody>{nirfDocs.map(d=><tr key={d.id}><td data-label="Year">{d.year||'—'}</td><td data-label="Title">{d.title}</td><td data-label="Description">{d.description||'—'}</td><td data-label="Download">{d.file?<a className="download-link" href={d.file} target="_blank" rel="noreferrer"><Download size={14}/> Download</a>:'—'}</td></tr>)}</tbody></table></div>:<p>No documents published yet.</p>}</div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/notices">Browse latest notices <ArrowRight size={16}/></Link></div>
  </>})(): isOpac?<>
    <div className="designed-hero"><h2>OPAC</h2><p>Online Public Access Catalogue: search the Central Library collection from anywhere.</p><div className="searchbar"><span>Search by title, author, subject or keyword</span><Link className="btn" to="/lms">Open Library LMS</Link></div></div>
    <h2>About OPAC</h2>
    <p>{plainApiContent||'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to OPAC, the online catalogue of the Central Library.'}</p>
    <div className="designed-cards-wrap"><h3>Search By</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Title</h4><p>Find a book when you know its name.</p></div>
      <div className="designed-card"><h4>Author</h4><p>Browse everything written by an author.</p></div>
      <div className="designed-card"><h4>Subject</h4><p>Explore books on a topic or course.</p></div>
      <div className="designed-card"><h4>Keyword</h4><p>Search across the catalogue record.</p></div>
    </div></div>
    <div className="designed-timeline-wrap"><h3>How to Use OPAC</h3><div className="designed-timeline">
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Search</h4><p>Enter a title, author, subject or keyword.</p></div></div>
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Check</h4><p>See details and availability of the book.</p></div></div>
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Borrow</h4><p>Visit the library or log in to manage your account.</p></div></div>
    </div></div>
    <div className="designed-list"><h3>Library Services</h3><ul><li>Search library books, journals and N-LIST e-resources</li><li>View issued books, due dates, reservations and fine status</li><li>Library notices and updates</li></ul></div>
    <div className="designed-btn-row"><p>Already a member? Sign in to manage your account.</p><Link className="btn btn-primary" to="/lms/login">Library Login <ArrowRight size={16}/></Link></div>
  </>: isRti?(()=>{const rtiDocs=(docsByCategory['rti']||[]).filter(d=>d.is_published!==false);return <>
    <div className="designed-hero"><h2>Right to Information</h2><p>Information about how to request records from Our College under the RTI Act, 2005.</p><a className="btn" href="#documents">View RTI documents &darr;</a></div>
    <h2>About RTI</h2>
    <p>{plainApiContent||'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to RTI, the Right to Information Act, 2005, which allows citizens to request information from public authorities.'}</p>
    <div className="designed-cards-wrap"><h3>Key Roles</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Public Information Officer</h4><p>Receives RTI applications and provides the information requested.</p></div>
      <div className="designed-card"><h4>First Appellate Authority</h4><p>Hears appeals when an applicant is not satisfied with the reply.</p></div>
      <div className="designed-card"><h4>Applicant</h4><p>Any citizen who submits a request for information.</p></div>
    </div></div>
    <div className="designed-timeline-wrap"><h3>How to File an RTI Request</h3><div className="designed-timeline">
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Write</h4><p>State clearly the information you need.</p></div></div>
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Submit</h4><p>Send the application with the prescribed fee to the Public Information Officer.</p></div></div>
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Receive</h4><p>Get a reply within the time set by the Act.</p></div></div>
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Appeal</h4><p>If unsatisfied, appeal to the First Appellate Authority.</p></div></div>
    </div></div>
    <div className="designed-documents" id="documents"><h3>RTI Documents</h3>{rtiDocs.length?<div className="documents-table-wrap"><table className="documents-table"><thead><tr><th>Year</th><th>Title</th><th>Description</th><th>Download</th></tr></thead><tbody>{rtiDocs.map(d=><tr key={d.id}><td data-label="Year">{d.year||'—'}</td><td data-label="Title">{d.title}</td><td data-label="Description">{d.description||'—'}</td><td data-label="Download">{d.file?<a className="download-link" href={d.file} target="_blank" rel="noreferrer"><Download size={14}/> Download</a>:'—'}</td></tr>)}</tbody></table></div>:<p>No documents published yet.</p>}</div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/contact">Contact the college office <ArrowRight size={16}/></Link></div>
  </>})(): isFacilities?<>
    <div className="designed-hero"><h2>Campus Facilities</h2><p>The spaces and services that support learning and campus life at Our College.</p><Link className="btn" to="/hostel">Explore Hostel <ArrowRight size={15}/></Link></div>
    <h2>About Our Facilities</h2>
    <p>{plainApiContent||'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to facilities.'}</p>
    <div className="designed-cards-wrap"><h3>On Campus</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Central Library</h4><p>Books, journals and N-LIST e-resources for students and staff.</p></div>
      <div className="designed-card"><h4>Hostel</h4><p>Accommodation for students, with details on rooms, mess and fees.</p></div>
      <div className="designed-card"><h4>Laboratories</h4><p>Departmental labs for practical work and projects.</p></div>
      <div className="designed-card"><h4>Computer Centre</h4><p>Computing resources for coursework and research.</p></div>
      <div className="designed-card"><h4>Sports and Games</h4><p>Space and equipment for sports and fitness.</p></div>
      <div className="designed-card"><h4>Canteen</h4><p>A place on campus for meals and refreshments.</p></div>
    </div></div>
    <div className="designed-list"><h3>Good to Know</h3><ul><li>Library services are available through the Central Library portal</li><li>Hostel details, fees and notices are on the Hostel page</li><li>Facility timings and rules are shared through college notices</li></ul></div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/contact">Contact the college office <ArrowRight size={16}/></Link></div>
  </>: isCentral?<>
    <div className="designed-hero"><h2>Centralized Facilities</h2><p>Shared resources that serve every department and student of Our College.</p><Link className="btn" to="/lms">Open Central Library <ArrowRight size={15}/></Link></div>
    <h2>About Centralized Facilities</h2>
    <p>{plainApiContent||'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to centralized facilities, which are shared across departments rather than belonging to a single one.'}</p>
    <div className="designed-cards-wrap"><h3>Shared Across Departments</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Central Library</h4><p>Books, journals and N-LIST e-resources open to every department.</p></div>
      <div className="designed-card"><h4>Central Computer Facility</h4><p>Shared computing resources for students and staff.</p></div>
      <div className="designed-card"><h4>Seminar Hall</h4><p>A common venue for lectures, seminars and college events.</p></div>
      <div className="designed-card"><h4>Central Instrumentation</h4><p>Shared equipment that departments use for practical and research work.</p></div>
      <div className="designed-card"><h4>Language Lab</h4><p>A common space for communication and language skills.</p></div>
      <div className="designed-card"><h4>Common Room and Reading Area</h4><p>Quiet shared spaces for study and discussion.</p></div>
    </div></div>
    <div className="designed-timeline-wrap"><h3>Using Central Facilities</h3><div className="designed-timeline">
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Check</h4><p>Read the notice or rules for the facility.</p></div></div>
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Request</h4><p>Ask the facility in-charge or your department for access.</p></div></div>
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Use</h4><p>Follow the timings and guidelines shared by the college.</p></div></div>
    </div></div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/contact">Contact the college office <ArrowRight size={16}/></Link></div>
  </>: isSports?<>
    <div className="designed-hero"><div className="hero-text"><h2>Sports Council</h2><p>Building teamwork, fitness and sportsmanship across Our College.</p><Link className="btn" to="/notices">See notices <ArrowRight size={15}/></Link></div><figure className="img-slot hero-img"><span className="img-ph">Add image</span><figcaption>Banner image</figcaption></figure></div>
    <h2>About the Sports Council</h2>
    <p>{plainApiContent||'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. The Sports Council brings together students and staff to organise sports activities and support those who want to play.'}</p>
    <div className="designed-cards-wrap"><h3>What We Do</h3><div className="designed-cards-grid">
      <div className="designed-card"><figure className="img-slot card-img"><span className="img-ph">Add image</span><figcaption>Events and Tournaments</figcaption></figure><div className="card-body"><h4>Events and Tournaments</h4><p>Inter-department and inter-college competitions through the year.</p></div></div>
      <div className="designed-card"><figure className="img-slot card-img"><span className="img-ph">Add image</span><figcaption>Training and Coaching</figcaption></figure><div className="card-body"><h4>Training and Coaching</h4><p>Practice sessions and guidance for students who want to compete.</p></div></div>
      <div className="designed-card"><figure className="img-slot card-img"><span className="img-ph">Add image</span><figcaption>Sports Facilities</figcaption></figure><div className="card-body"><h4>Sports Facilities</h4><p>Grounds, courts and equipment for students to use.</p></div></div>
      <div className="designed-card"><figure className="img-slot card-img"><span className="img-ph">Add image</span><figcaption>Fitness and Wellbeing</figcaption></figure><div className="card-body"><h4>Fitness and Wellbeing</h4><p>Encouraging an active, healthy campus life.</p></div></div>
    </div></div>
    <h2>Photo Gallery</h2>
    <div className="gallery">
      <figure className="img-slot g1"><span className="img-ph">Add image</span><figcaption>Annual sports day</figcaption></figure>
      <figure className="img-slot g2"><span className="img-ph">Add image</span><figcaption>Team practice</figcaption></figure>
      <figure className="img-slot g3"><span className="img-ph">Add image</span><figcaption>Inter-college match</figcaption></figure>
      <figure className="img-slot g4"><span className="img-ph">Add image</span><figcaption>Prize distribution</figcaption></figure>
      <figure className="img-slot g5"><span className="img-ph">Add image</span><figcaption>Campus ground</figcaption></figure>
    </div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/contact">Contact the Sports Council <ArrowRight size={16}/></Link></div>
  </>: isSamarth?<>
    <div className="designed-hero"><figure className="img-slot hero-img"><span className="img-ph">Add image</span><figcaption>Banner image</figcaption></figure><div className="hero-text"><h2>Samarth Portal</h2><p>One online portal for student services at Our College.</p><a className="btn" href="#">Go to Samarth Portal <ArrowRight size={15}/></a></div></div>
    <h2>About Samarth Portal</h2>
    <p>{plainApiContent||'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to the Samarth Portal, the online platform used for student and college services.'}</p>
    <div className="designed-cards-wrap"><h3>Services</h3><div className="designed-cards-grid">
      <div className="designed-card"><h4>Admission</h4><p>Apply and track your admission online, where the college has enabled it.</p></div>
      <div className="designed-card"><h4>Fee Payment</h4><p>Pay college fees online and view payment status.</p></div>
      <div className="designed-card"><h4>Examination</h4><p>Access examination-related services and information.</p></div>
      <div className="designed-card"><h4>Student Records</h4><p>View and update your student profile and records.</p></div>
    </div></div>
    <h2>Portal Preview</h2>
    <div className="browser"><div className="browser-bar"><i/><i/><i/><b>samarth portal</b></div><figure className="img-slot shot"><span className="img-ph">Add image</span><figcaption>Samarth Portal screen</figcaption></figure></div>
    <div className="designed-timeline-wrap"><h3>How to Get Started</h3><div className="designed-timeline">
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Open the portal</h4><p>Use the Samarth Portal link provided by the college.</p></div></div>
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Sign in</h4><p>Log in with the credentials given to you by the college.</p></div></div>
      <div className="designed-tl-item"><span className="tl-year"/><div className="tl-body"><h4>Use the services</h4><p>Choose the service you need and follow the on-screen steps.</p></div></div>
    </div></div>
    <div className="designed-btn-row"><Link className="btn btn-primary" to="/contact">Contact the college office <ArrowRight size={16}/></Link></div>
  </>:<><h2>{title}</h2>{plainApiContent?plainApiContent.split('\n').filter(Boolean).map((para,idx)=><p key={idx}>{para}</p>):<><p>Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to {title.toLowerCase()}.</p><p>We encourage students, faculty, alumni and visitors to explore the resources available here. Official details, schedules and downloadable documents will be published through the college notice board.</p><h3>Useful information</h3><ul><li>Overview and key information</li><li>Related policies, guidelines and documents</li><li>Important dates and announcements</li><li>Contact details for further assistance</li></ul></>}<Link className="btn btn-primary" to="/notices">Browse latest notices <ArrowRight size={16}/></Link></>}</article>}{loc.pathname.startsWith('/about')&&<AboutFactsCounter customStats={designed?.blocks.find(b=>b.type==='stats')?.stats}/>}</div>
}
export function SearchPage(){const loc=useLocation();const q=new URLSearchParams(loc.search).get('q')||'';const results=[...navigationLinks(),...notices.map(n=>({label:n.title,href:`/notices/${n.id}`}))].filter(x=>x.label.toLowerCase().includes(q.toLowerCase()));return <div className="container inner-page"><div className="page-heading"><span>FIND INFORMATION</span><h1>Search results</h1><p>Results for “{q}”</p></div><div className="content-card search-results">{results.map(x=><Link to={x.href} key={x.href+x.label}>{x.label}<ArrowRight/></Link>)}{!results.length&&<p>No results found.</p>}</div></div>}
function navigationLinks(){return [{label:'About Our College',href:'/about/overview'},{label:'Admissions',href:'/admission/ug'},{label:'Departments',href:'/academics/departments'},{label:'Library',href:'/library'},{label:'Contact Us',href:'/contact'}]}
export function Gallery(){return <div className="container inner-page"><div className="page-heading"><span>CAMPUS LIFE</span><h1>Photo Gallery</h1><p>A glimpse of learning, discovery and community.</p><ShareButton title="Our College Gallery" text="Check out photos from Our College"/></div><div className="gallery-grid gallery-full">{[campus,...heroImages.slice(1),'https://images.unsplash.com/photo-1523580494863-6f3031224c94?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=900&q=80','https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=900&q=80'].map((src,i)=><img src={src} alt={`College gallery ${i+1}`} key={src}/>)}</div></div>}
export function Contact(){const [sent,setSent]=useState(false);return <div className="container inner-page"><div className="page-heading"><span>WE ARE HERE TO HELP</span><h1>Contact Us</h1><p>Reach out to the college for enquiries and assistance.</p></div><div className="contact-layout"><div className="content-card contact-details"><h2>Get in touch</h2><p><MapPin/> Cuttack, Odisha – 753001, India</p><p><Phone/> <a href="tel:+911234567890">+91 1234 567890</a></p><p><Mail/> <a href="mailto:info@ourcollege.ac.in">info@ourcollege.ac.in</a></p><div className="map-placeholder"><MapPin size={32}/><b>Our College</b><span>Cuttack, Odisha</span><a href="https://maps.google.com/?q=Cuttack+Odisha" target="_blank" rel="noreferrer">Open map <ArrowRight size={14}/></a></div></div><form className="content-card contact-form" onSubmit={e=>{e.preventDefault();setSent(true)}}><h2>Send an enquiry</h2><label>Full name<input required minLength={2} placeholder="Your name"/></label><label>Email address<input required type="email" placeholder="you@example.com"/></label><label>Subject<input required placeholder="How can we help?"/></label><label>Message<textarea required rows={5} placeholder="Write your message..."/></label><button className="btn btn-primary">Send message <ArrowRight size={16}/></button>{sent&&<p className="success-msg">Thank you. Your demo enquiry has been received locally.</p>}</form></div></div>}

export function PortalLoginPage(){
  return (
    <div className="container inner-page full-bleed-page">
      <Breadcrumb/>
      <div className="portal-banner">
        <span className="portal-badge">EXAMINATION MANAGEMENT SYSTEM</span>
        <h1>Examination Portal Login</h1>
        <p>Access examination schedules, admit cards, internal mark entry, and semester results for Our College.</p>
      </div>
      <div className="portal-grid">
        <div className="portal-card portal-staff">
          <div className="portal-card-head">
            <div className="portal-icon"><Users size={28}/></div>
            <div>
              <small>FACULTY &amp; ADMINISTRATION</small>
              <h2>Staff Login</h2>
            </div>
          </div>
          <p>For Principals, Controller of Examinations, HODs, and faculty members.</p>
          <ul>
            <li>Upload examination notices &amp; routines</li>
            <li>Manage internal marks &amp; evaluation records</li>
            <li>Publish examination circulars &amp; forms</li>
          </ul>
          <Link className="btn btn-primary portal-btn" to="/portal">Staff Login <ArrowRight size={16}/></Link>
        </div>
        <div className="portal-card portal-student">
          <div className="portal-card-head">
            <div className="portal-icon"><GraduationCap size={28}/></div>
            <div>
              <small>UG / PG / PHD STUDENTS</small>
              <h2>Student Login</h2>
            </div>
          </div>
          <p>For students using their Roll Number / Registration ID.</p>
          <ul>
            <li>Download Admit Cards &amp; Examination Forms</li>
            <li>View Internal Assessment &amp; Semester Results</li>
            <li>Access Library &amp; Academic Portal Services</li>
          </ul>
          <Link className="btn btn-gold portal-btn" to="/portal">Student Login <ArrowRight size={16}/></Link>
        </div>
      </div>
      <div className="portal-links-bar">
        <Link to="/examination/results"><ClipboardList size={16}/> Online Exams &amp; Results</Link>
        <Link to="/examination/rules"><BookOpen size={16}/> Examination Rules</Link>
        <Link to="/examination/notifications"><Bell size={16}/> Exam Notifications</Link>
        <Link to="/examination/forms"><Download size={16}/> Download Forms</Link>
      </div>
    </div>
  );
}

export function LibraryPortalPage(){
  const [libPage, setLibPage] = useState<any>(null);
  useEffect(() => {
    fetch(`${API}/pages/library/`, { headers: { 'X-Tenant-Slug': getActiveTenantSlug() }, cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d && d.is_published !== false) setLibPage(d); })
      .catch(() => {});
  }, []);
  const designed = parsePageContent(libPage?.content);
  const hero = designed?.blocks.find(b => b.type === 'hero');
  const cardList = designed?.blocks.find(b => b.type === 'list');
  const loginTarget = hero?.link || '/lms/login';
  const bannerImg = hero?.image || '';
  const items = cardList?.items?.filter(Boolean) || [
    'Search library books, journals & N-LIST e-resources',
    'View issued books, due dates, reservations & fine status',
    'Manage book catalogue, circulation & members (as permitted)',
  ];

  return (
    <div className="library-portal-shell">
    <div className="portal-login-page">
      <div className={`portal-banner${bannerImg ? ' has-banner-img' : ''}`} style={bannerImg ? { backgroundImage: `linear-gradient(90deg,rgba(111,13,17,.9) 0%,rgba(111,13,17,.75) 100%),url("${bannerImg}")` } : undefined}>
        <span className="portal-badge">CENTRAL LIBRARY MANAGEMENT SYSTEM</span>
        <h1>{hero?.title || libPage?.title || 'Central Library Portal'}</h1>
        <p>{hero?.subtitle || libPage?.meta_description || 'Access the book catalogue, issue & return circulation, member accounts, and digital e-resources for Our College.'}</p>
      </div>
      <div className="portal-grid" style={{ maxWidth: 560, gridTemplateColumns: '1fr' }}>
        <div className="portal-card portal-staff">
          <div className="portal-card-head">
            <div className="portal-icon"><Library size={28}/></div>
            <div>
              <small>STAFF &amp; STUDENTS</small>
              <h2>{cardList?.title || 'Library Login'}</h2>
            </div>
          </div>
          <p>Sign in with your college ERP credentials to access Library services.</p>
          <ul>
            {items.map((it, idx) => <li key={idx}>{it}</li>)}
          </ul>
          <Link className="btn btn-primary portal-btn" to={loginTarget}>{hero?.buttonText || 'Login'} <ArrowRight size={16}/></Link>
        </div>
      </div>
      <div className="portal-links-bar">
        <Link to="/lms"><Library size={16}/> Open Library LMS</Link>
        <Link to="/academics/departments"><BookOpen size={16}/> Departments</Link>
        <Link to="/notices"><Bell size={16}/> Library Notices</Link>
        <Link to="/contact"><ClipboardList size={16}/> Contact Library</Link>
      </div>
    </div>
    </div>
  );
}

function AnimatedDigit({ target, suffix = '' }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let start: number | null = null;
    const duration = 1200;
    let raf = 0;
    const step = (ts: number) => {
      if (start === null) start = ts;
      const progress = Math.min((ts - start) / duration, 1);
      setVal(Math.floor(progress * target));
      if (progress < 1) raf = requestAnimationFrame(step);
      else setVal(target);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return <div className="count-digit counter-loaded" style={{ fontSize: '2.25rem', fontWeight: 800, color: 'var(--color-gold, #f59e0b)', lineHeight: 1.1 }}>{val}{suffix}</div>;
}

function AboutFactsCounter({ customStats }: { customStats?: { value: string; label: string }[] }) {
  const parsedCustom = customStats?.length
    ? customStats.map((s) => {
        const m = String(s.value || '').match(/^(\d+)(.*)$/);
        return { target: m ? Number(m[1]) : 0, suffix: m ? m[2] : '', title: s.label };
      })
    : null;
  const facts = parsedCustom || [
    { target: 94, suffix: '%', title: 'Succeeded Students' },
    { target: 126, suffix: '', title: 'Current Teachers' },
    { target: 2345, suffix: '+', title: 'New Students' },
    { target: 32, suffix: '', title: 'Awards' },
  ];
  return (
    <section className="content-card" style={{ marginTop: 24, background: 'linear-gradient(135deg, #0f172a, #1e293b)', color: '#fff', border: '1px solid #334155' }}>
      <h2 style={{ color: '#fff', marginBottom: 20 }}>A Few Facts About Our University</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
        {facts.map((f) => (
          <div key={f.title} className="count-area-content" style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 12, padding: '22px 18px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.1)' }}>
            <AnimatedDigit target={f.target} suffix={f.suffix} />
            <div className="count-title" style={{ marginTop: 8, fontSize: 14, fontWeight: 600, color: '#e2e8f0' }}>{f.title}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
