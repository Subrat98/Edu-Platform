import {useEffect,useMemo,useState} from 'react';import {Link,useLocation,useParams} from 'react-router-dom';import {ArrowRight,BookOpen,CalendarDays,ClipboardList,GraduationCap,Library,Users,Bell,Search,Download,Building2,FlaskConical,Globe2,Images,MapPin,Mail,Phone,Target,Eye} from 'lucide-react';import {notices,departments} from '../data/notices';import {ShareButton} from '../components/ShareButton';import {parsePageContent} from '../types/pageBlocks';import {getActiveTenantSlug} from '../utils/tenant';import type {CmsDocument} from '../types';
const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';
const campus='https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=1800&q=85';const heroImages=[campus,'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1800&q=85','https://images.unsplash.com/photo-1498243691581-b145c3f54a5a?auto=format&fit=crop&w=1800&q=85'];
const quick=[{name:'Admissions',to:'/admission/ug',icon:GraduationCap},{name:'Academic Calendar',to:'/academics/calendar',icon:CalendarDays},{name:'Examination',to:'/examination',icon:ClipboardList},{name:'Library',to:'/library',icon:Library},{name:'Student Login',to:'/examination/student-login',icon:Users},{name:'Notices',to:'/notices',icon:Bell}];
export function Home(){const latest=notices.slice(0,8);return <><section className="hero"><img src={campus} alt="Students and campus at a university"/><div className="hero-shade"/><div className="hero-content"><span className="eyebrow">WELCOME TO OUR COLLEGE</span><h1>Learning Today.<br/>Leading Tomorrow.</h1><p>Explore opportunities, discover knowledge,<br className="desktop-only"/> shape your future.</p><Link className="btn btn-gold" to="/academics/departments">Explore Academics <ArrowRight size={17}/></Link></div></section><section className="container quick-section"><h2 className="section-title"><span/>Quick Access</h2><div className="quick-grid">{quick.map(({name,to,icon:Icon})=><Link className="quick-card" to={to} key={name}><Icon/><b>{name}</b></Link>)}</div></section><section className="container home-columns"><div className="panel"><div className="panel-head"><h2><Bell/> Important Updates</h2><Link to="/notices">View all notices <ArrowRight size={15}/></Link></div><div className="notice-preview">{latest.map(n=><Link className="notice-row" to={`/notices/${n.id}`} key={n.id}><time><b>{new Date(n.date).toLocaleDateString('en-IN',{day:'2-digit'})}</b><span>{new Date(n.date).toLocaleDateString('en-IN',{month:'short',year:'numeric'})}</span></time><span className={`category ${n.category}`}>{n.category}</span><span className="notice-title">{n.title}{n.isNew&&<em>NEW</em>}</span><ArrowRight className="notice-arrow" size={17}/></Link>)}</div></div><div className="panel about-panel"><div className="panel-head"><h2>About Our College</h2></div><div className="about-content"><img src={campus} alt="College campus building"/><div><p>Our College is committed to providing quality higher education, fostering research and innovation, and nurturing the talent of our students. With a rich academic heritage and a dynamic learning environment, we strive for excellence in education.</p><Link className="btn btn-gold" to="/about/overview">Read more <ArrowRight size={15}/></Link></div></div></div></section><section className="stats-strip"><div className="container stats-grid">{[[Users,'5,000+','Students'],[GraduationCap,'120+','Faculty'],[BookOpen,'18','Departments'],[Building2,'50 Years','of Excellence']].map(([Icon,num,label]:any)=><div className="stat" key={label}><Icon/><strong>{num}</strong><span>{label}</span></div>)}</div></section><section className="container lower-home"><div><div className="section-heading"><span>LEARN AND GROW</span><h2>Explore Our Departments</h2><p>Discover academic programmes designed to help you build your future.</p></div><div className="department-grid">{departments.slice(0,3).map((d,i)=><Link className="department-card" to={`/academics/departments/${d.id}`} key={d.id}><div className="department-icon">{i===0?<FlaskConical/>:i===1?<BookOpen/>:<Globe2/>}</div><small>{d.faculty}</small><h3>{d.name}</h3><span>Explore department <ArrowRight size={15}/></span></Link>)}</div></div><div className="contact-card"><span className="eyebrow">GET IN TOUCH</span><h2>Start your journey with us.</h2><p>Have a question about admissions, academics or campus life? Our team is here to help.</p><Link className="btn btn-gold" to="/contact">Contact Us <ArrowRight size={16}/></Link></div></section><section className="container gallery-preview"><div className="section-heading"><span>CAMPUS LIFE</span><h2>Life at Our College</h2></div><div className="gallery-grid"><img src="https://images.unsplash.com/photo-1523580494863-6f3031224c94?auto=format&fit=crop&w=700&q=80" alt="Students studying together"/><img src="https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=700&q=80" alt="Students on campus"/><img src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=700&q=80" alt="College students"/><Link to="/gallery"><Images/> View gallery</Link></div></section></>}
export function Notices(){const loc=useLocation(),params=new URLSearchParams(loc.search);const [q,setQ]=useState(params.get('q')||''),[cat,setCat]=useState(params.get('category')||'all'),[page,setPage]=useState(Number(params.get('page')||1));const filtered=useMemo(()=>notices.filter(n=>(n.title.toLowerCase().includes(q.toLowerCase()))&&(cat==='all'||n.category===cat)),[q,cat]);const pages=Math.max(1,Math.ceil(filtered.length/10));const shown=filtered.slice((page-1)*10,page*10);return <div className="container inner-page"><Breadcrumb/><div className="page-heading"><span>STAY INFORMED</span><h1>Notices & Announcements</h1><p>Latest announcements, circulars and updates from the college.</p></div><div className="filter-bar"><label className="filter-search"><Search/><input value={q} onChange={e=>{setQ(e.target.value);setPage(1)}} placeholder="Search notices by title..."/></label><select value={cat} onChange={e=>{setCat(e.target.value);setPage(1)}} aria-label="Filter by category"><option value="all">All categories</option>{['admission','examination','result','tender','recruitment','event','general'].map(c=><option key={c}>{c}</option>)}</select></div><div className="notice-list">{shown.map(n=><article className="notice-list-row" key={n.id}><time>{new Date(n.date).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</time><span className={`category ${n.category}`}>{n.category}</span><div><h3>{n.title}{n.isNew&&<em>NEW</em>}</h3><small>Official college announcement · Ref: {n.id.toUpperCase()}</small></div><button className="download-link" onClick={()=>window.print()}><Download size={16}/> Print</button></article>)}{!shown.length&&<div className="empty-state">No notices match your search. Try another keyword or category.</div>}</div><div className="pagination"><span>Showing {filtered.length?((page-1)*10+1):0}–{Math.min(page*10,filtered.length)} of {filtered.length} notices</span><div><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</button><b>{page} / {pages}</b><button disabled={page===pages} onClick={()=>setPage(p=>p+1)}>Next</button></div></div></div>}
function Breadcrumb(){return <div className="breadcrumb"><Link to="/">Home</Link><span>/</span><span>Our College</span></div>}
export function GenericPage(){
  const loc=useLocation(),params=useParams();
  const path=loc.pathname.split('/').filter(Boolean);
  const rawSlug=decodeURIComponent(path[path.length-1]||'overview');
  const slug=(rawSlug==='overview'&&path[0]&&path[0]!=='about')?`${path[0]}-overview`:(['admission','examination'].includes(path[0])&&path.length===1)?`${path[0]}-overview`:rawSlug;
  const [apiPage,setApiPage]=useState<{title:string;content:string;meta_description?:string}|null>(null);
  useEffect(()=>{
    setApiPage(null);
    const tenantSlug=getActiveTenantSlug();
    fetch(`${API}/pages/${encodeURIComponent(slug)}/`,{headers:{'X-Tenant-Slug':tenantSlug}})
      .then(r=>r.ok?r.json():null)
      .then(data=>{if(data&&data.title)setApiPage(data)})
      .catch(()=>{});
  },[slug]);
  const fallbackTitle=(slug==='overview'?path[0]||'About':slug).replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
  const title=apiPage?.title||fallbackTitle;
  const designed=parsePageContent(apiPage?.content);
  const [docsByCategory,setDocsByCategory]=useState<Record<string,CmsDocument[]>>({});
  useEffect(()=>{
    const cats=Array.from(new Set((designed?.blocks||[]).filter(b=>b.type==='documents'&&b.documentsCategory).map(b=>b.documentsCategory as string)));
    if(!cats.length) return;
    const tenantSlug=getActiveTenantSlug();
    Promise.all(cats.map(cat=>fetch(`${API}/documents/?category=${encodeURIComponent(cat)}`,{headers:{'X-Tenant-Slug':tenantSlug}})
      .then(r=>r.ok?r.json():null)
      .then(data=>{const raw=data?(Array.isArray(data)?data:(data.results||[])):[];return [cat,raw] as [string,CmsDocument[]]})
      .catch(()=>[cat,[]] as [string,CmsDocument[]])
    )).then(pairs=>setDocsByCategory(Object.fromEntries(pairs)));
  },[apiPage?.content]);
  const isDept=loc.pathname.includes('/departments');
  const isVisionMission=slug==='vision-mission'||slug==='vision';
  const dept=departments.find(d=>d.id===params.id||d.id===slug);
  return <div className="container inner-page full-bleed-page"><Breadcrumb/><div className="page-heading"><span>OUR COLLEGE</span><h1>{dept?.name||title}</h1><p>{apiPage?.meta_description||'Explore information, resources and opportunities at Our College.'}</p></div>{isDept?<div className="content-card"><h2>{dept?.name||'Faculties and Departments'}</h2><p>{dept?`${dept.name} is part of ${dept.faculty}. The department offers a supportive academic environment with a focus on teaching, learning and research.`:'Explore our academic departments and discover programmes across the faculties.'}</p>{dept?<><h3>Programmes offered</h3><ul>{dept.programmes.map(p=><li key={p}>{p}</li>)}</ul></>:<div className="department-grid">{departments.map(d=><Link className="department-card" to={`/academics/departments/${d.id}`} key={d.id}><small>{d.faculty}</small><h3>{d.name}</h3><span>View details <ArrowRight size={15}/></span></Link>)}</div>}</div>:isVisionMission?<section className="vm"><div className="vm-head"><h2>{title}</h2><p>{apiPage?.meta_description||'Our guiding principles, purpose, and commitment to academic excellence.'}</p></div><div className="vm-grid">{designed?designed.blocks.map(blk=>{
    if(blk.type==='list'){const isMission=/mission/i.test(blk.title||'');return <div className="vm-card" key={blk.id}><div className="vm-icon">{isMission?<Target/>:<Eye/>}</div>{blk.title&&<h3>{blk.title}</h3>}<ul>{(blk.items||[]).filter(Boolean).map((it,i)=><li key={i}>{it}</li>)}</ul></div>;}
    if(blk.type==='text'){return <div className="vm-card" key={blk.id}><div className="vm-icon"><Eye/></div>{blk.title&&<h3>{blk.title}</h3>}<p>{blk.text}</p></div>;}
    if(blk.type==='cards'){return (blk.cards||[]).map((c,i)=>{const isMission=/mission/i.test(c.title||'');return <div className="vm-card" key={`${blk.id}-${i}`}><div className="vm-icon">{isMission?<Target/>:<Eye/>}</div>{c.title&&<h3>{c.title}</h3>}<p>{c.text}</p></div>;});}
    return null;
  }):apiPage?.content?<div className="vm-card"><div className="vm-icon"><Eye/></div><h3>{title}</h3>{apiPage.content.split('\n').filter(Boolean).map((para,idx)=><p key={idx}>{para}</p>)}</div>:<><div className="vm-card"><div className="vm-icon"><Eye/></div><h3>Our Vision</h3><p>To be a premier institution of higher learning that nurtures intellectual curiosity, ethical leadership, and inclusive excellence for societal transformation.</p></div><div className="vm-card"><div className="vm-icon"><Target/></div><h3>Our Mission</h3><ul><li>Deliver accessible, high-quality education across diverse disciplines.</li><li>Foster a culture of research, innovation, and critical inquiry.</li><li>Empower students with skills, values, and social responsibility.</li><li>Build strong community, industry, and academic partnerships.</li></ul></div></>}</div></section>:<article className={`content-card designed-article${slug==='vision-mission'||path[0]==='administration'?' is-rdwu-grid':''}`}>{designed?designed.blocks.map(blk=>{
    if(blk.type==='hero')return <div className="designed-hero" key={blk.id} style={{backgroundImage:blk.image?`linear-gradient(90deg,rgba(15,28,50,.88) 0%,rgba(15,28,50,.55) 100%),url("${blk.image}")`:undefined}}><h2>{blk.title}</h2>{blk.subtitle&&<p>{blk.subtitle}</p>}{blk.buttonText&&<Link className="btn btn-gold" to={blk.link||'#'}>{blk.buttonText} <ArrowRight size={15}/></Link>}</div>;
    if(blk.type==='heading')return <h2 key={blk.id}>{blk.title}</h2>;
    if(blk.type==='text')return <p key={blk.id}>{blk.text}</p>;
    if(blk.type==='image'&&blk.image)return <figure className={`designed-figure align-${blk.align||'center'}`} key={blk.id}><img src={blk.image} alt={blk.caption||title}/>{blk.caption&&<figcaption>{blk.caption}</figcaption>}</figure>;
    if(blk.type==='list'){const isVision=/vision/i.test(blk.title||'');const isMission=/mission/i.test(blk.title||'');return <div className={`designed-list${isVision?' is-vision':''}${isMission?' is-mission':''}`} key={blk.id}>{blk.title&&<h3>{isVision&&<Eye size={20}/>}{isMission&&<Target size={20}/>}{blk.title}</h3>}<ul>{(blk.items||[]).filter(Boolean).map((it,i)=><li key={i}>{it}</li>)}</ul></div>;}
    if(blk.type==='cards')return <div className="designed-cards-wrap" key={blk.id}>{blk.title&&<h3>{blk.title}</h3>}<div className="designed-cards-grid">{(blk.cards||[]).map((c,i)=><div className="designed-card" key={i}>{c.image&&<img src={c.image} alt={c.title}/>}<h4>{c.title}</h4><p>{c.text}</p></div>)}</div></div>;
    if(blk.type==='stats')return <div className="designed-stats" key={blk.id}>{(blk.stats||[]).map((s,i)=><div className="designed-stat" key={i}><strong>{s.value}</strong><span>{s.label}</span></div>)}</div>;
    if(blk.type==='quote')return <blockquote className="designed-quote" key={blk.id}><strong>{blk.title}</strong>{blk.subtitle&&<small>{blk.subtitle}</small>}</blockquote>;
    if(blk.type==='timeline')return <div className="designed-timeline-wrap" key={blk.id}>{blk.title&&<h3>{blk.title}</h3>}<div className="designed-timeline">{(blk.timeline||[]).map((t,i)=><div className="designed-tl-item" key={i}><span className="tl-year">{t.year}</span><div className="tl-body"><h4>{t.title}</h4><p>{t.text}</p></div></div>)}</div></div>;
    if(blk.type==='button'&&blk.buttonText)return <div className="designed-btn-row" key={blk.id}><Link className="btn btn-primary" to={blk.link||'#'}>{blk.buttonText} <ArrowRight size={16}/></Link></div>;
    if(blk.type==='documents'){
      const docs=(docsByCategory[blk.documentsCategory||'']||[]).filter(d=>d.is_published!==false);
      return <div className="designed-documents" key={blk.id}>
        {blk.title&&<h3>{blk.title}</h3>}
        {docs.length?<div className="documents-table-wrap"><table className="documents-table"><thead><tr><th>Year</th><th>Title</th><th>Description</th><th>Download</th></tr></thead><tbody>{docs.map(d=><tr key={d.id}><td data-label="Year">{d.year||'—'}</td><td data-label="Title">{d.title}</td><td data-label="Description">{d.description||'—'}</td><td data-label="Download">{d.file?<a className="download-link" href={d.file} target="_blank" rel="noreferrer"><Download size={14}/> Download</a>:'—'}</td></tr>)}</tbody></table></div>:<p>No documents published yet.</p>}
      </div>;
    }
    return null;
  }):<><h2>{title}</h2>{apiPage?.content?apiPage.content.split('\n').filter(Boolean).map((para,idx)=><p key={idx}>{para}</p>):<><p>Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to {title.toLowerCase()}.</p><p>We encourage students, faculty, alumni and visitors to explore the resources available here. Official details, schedules and downloadable documents will be published through the college notice board.</p><h3>Useful information</h3><ul><li>Overview and key information</li><li>Related policies, guidelines and documents</li><li>Important dates and announcements</li><li>Contact details for further assistance</li></ul></>}<Link className="btn btn-primary" to="/notices">Browse latest notices <ArrowRight size={16}/></Link></>}</article>}{loc.pathname.startsWith('/about')&&<AboutFactsCounter/>}</div>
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
  const loginTarget = '/lms/login';

  return (
    <div className="portal-login-page">
      <div className="portal-banner">
        <span className="portal-badge">CENTRAL LIBRARY MANAGEMENT SYSTEM</span>
        <h1>Central Library Portal</h1>
        <p>Access the book catalogue, issue &amp; return circulation, member accounts, and digital e-resources for Our College.</p>
      </div>
      <div className="portal-grid" style={{ maxWidth: 560, gridTemplateColumns: '1fr' }}>
        <div className="portal-card portal-staff">
          <div className="portal-card-head">
            <div className="portal-icon"><Library size={28}/></div>
            <div>
              <small>STAFF &amp; STUDENTS</small>
              <h2>Library Login</h2>
            </div>
          </div>
          <p>Sign in with your college ERP credentials to access Library services.</p>
          <ul>
            <li>Search library books, journals &amp; N-LIST e-resources</li>
            <li>View issued books, due dates, reservations &amp; fine status</li>
            <li>Manage book catalogue, circulation &amp; members (as permitted)</li>
          </ul>
          <Link className="btn btn-primary portal-btn" to={loginTarget}>Login <ArrowRight size={16}/></Link>
        </div>
      </div>
      <div className="portal-links-bar">
        <Link to="/lms"><Library size={16}/> Open Library LMS</Link>
        <Link to="/academics/departments"><BookOpen size={16}/> Departments</Link>
        <Link to="/notices"><Bell size={16}/> Library Notices</Link>
        <Link to="/contact"><ClipboardList size={16}/> Contact Library</Link>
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

function AboutFactsCounter() {
  const facts = [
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
