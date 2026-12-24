import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Activity, Bed, Bell, BookOpen, Building2, Clock, Compass, FileText, Home, Image, LayoutDashboard, Lock, LogOut, Mail, Moon, Pencil, Plus, Receipt, RefreshCw, Save, Shield, Sun, Trash2, Users, UtensilsCrossed, Wallet, X, FolderArchive, Upload } from 'lucide-react';
import PageEditorModal from './PageEditorModal';
import AdminCharts from './AdminCharts';
import AdminProfileMenu from './AdminProfileMenu';
import { CollegeAdminActivity, CollegeAdminDashboard, CollegeAdminPeople, useCollegeRbacStore } from './CollegeAdminAccess';
import ImageCropModal, { type AspectPreset } from './ImageCropModal';
import { getActiveTenantSlug, getPathTenantSlug, tenantPath } from '../utils/tenant';
import './admin.css';
import './college-admin.css';
import '../styles/page-designer.css';

export type Resource = 'notices'|'departments'|'pages'|'menu-sections'|'contact-messages'|'hostels'|'hostel-room-types'|'hostel-fee-heads'|'hostel-fees'|'hostel-mess-menu'|'hostel-notices'|'documents';
type Row = Record<string, any>;
type FieldCfg = {name:string;label:string;type?:string;required?:boolean;options?:string[];relation?:Resource};
export interface ActionPerm { read?:boolean; create?:boolean; edit?:boolean; delete?:boolean; }
export interface AdminProps {
  embeddedToken?: string;
  embeddedTenantSlug?: string;
  embeddedResource?: Resource;
  embeddedSuperuser?: boolean;
  embeddedTheme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}
const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

export const configs: Record<Resource,{label:string;icon:any;fields:FieldCfg[];statusField?:'is_published'|'is_active'}> = {
  'menu-sections':{label:'Menu Bar',icon:Compass,statusField:'is_active',fields:[{name:'title',label:'Section name (e.g. About Us, Academics)',required:true},{name:'slug',label:'Section identifier / URL slug (e.g. about, academics)',required:true},{name:'link',label:'Direct link (optional, e.g. /about/overview)'},{name:'sort_order',label:'Bar position order (1, 2, 3...)',type:'number'},{name:'is_active',label:'Visible on website bar',type:'checkbox'}]},
  pages:{label:'Content pages',icon:FileText,statusField:'is_published',fields:[{name:'title',label:'Page title',required:true},{name:'slug',label:'URL slug',required:true},{name:'section',label:'Menu section (Parent bar item)',type:'select',relation:'menu-sections'},{name:'show_in_dropdown',label:'Show as dropdown sub-section (uncheck to open directly from menu bar)',type:'checkbox'},{name:'content',label:'Page content',type:'textarea'},{name:'meta_description',label:'SEO description'},{name:'is_published',label:'Published',type:'checkbox'}]},
  departments:{label:'Departments',icon:Building2,statusField:'is_published',fields:[{name:'name',label:'Department name',required:true},{name:'slug',label:'URL slug',required:true},{name:'faculty',label:'Faculty'},{name:'hod',label:'Head of department'},{name:'description',label:'Description',type:'textarea'},{name:'programmes',label:'Programmes (comma separated)'},{name:'is_published',label:'Published',type:'checkbox'}]},
  notices:{label:'Notices',icon:Bell,statusField:'is_published',fields:[{name:'title',label:'Notice title',required:true},{name:'description',label:'Description',type:'textarea'},{name:'date',label:'Publish date',type:'date',required:true},{name:'category',label:'Category',type:'select',options:['admission','examination','result','tender','recruitment','event','general']},{name:'is_published',label:'Published',type:'checkbox'}]},
  'contact-messages':{label:'Messages',icon:Mail,fields:[]},
  hostels:{label:'Hostels',icon:Home,statusField:'is_published',fields:[
    {name:'name',label:'Hostel name',required:true},
    {name:'slug',label:'URL slug',required:true},
    {name:'hostel_type',label:'Type',type:'select',options:['boys','girls','coed']},
    {name:'capacity',label:'Total capacity',type:'number'},
    {name:'location',label:'Location'},
    {name:'warden_name',label:'Warden name'},
    {name:'warden_phone',label:'Warden phone'},
    {name:'warden_email',label:'Warden email'},
    {name:'description',label:'Description',type:'textarea'},
    {name:'facilities',label:'Facilities (comma separated)'},
    {name:'image',label:'Hostel photo',type:'file'},
    {name:'rules_text',label:'Rules & regulations',type:'textarea'},
    {name:'rules_file',label:'Hostel rules (PDF)',type:'file'},
    {name:'admission_process',label:'Admission process (informational)',type:'textarea'},
    {name:'important_dates',label:'Important dates',type:'textarea'},
    {name:'payment_instructions',label:'Payment instructions',type:'textarea'},
    {name:'bank_details',label:'Bank details',type:'textarea'},
    {name:'sort_order',label:'Display order',type:'number'},
    {name:'is_published',label:'Published',type:'checkbox'}
  ]},
  'hostel-room-types':{label:'Room Types',icon:Bed,statusField:'is_published',fields:[
    {name:'hostel',label:'Hostel',type:'select',relation:'hostels',required:true},
    {name:'category',label:'Category',type:'select',options:['single','double','triple','dormitory']},
    {name:'seats_per_room',label:'Seats per room',type:'number'},
    {name:'is_ac',label:'AC',type:'checkbox'},
    {name:'bathroom_type',label:'Bathroom',type:'select',options:['attached','common']},
    {name:'room_count',label:'Total rooms',type:'number'},
    {name:'vacant_count',label:'Vacant rooms',type:'number'},
    {name:'is_published',label:'Published',type:'checkbox'}
  ]},
  'hostel-fee-heads':{label:'Fee Heads',icon:Receipt,statusField:'is_active',fields:[
    {name:'name',label:'Fee head name',required:true},
    {name:'slug',label:'URL slug',required:true},
    {name:'fee_type',label:'Type',type:'select',options:['one_time','recurring','refundable']},
    {name:'frequency',label:'Frequency',type:'select',options:['one_time','monthly','term','annual']},
    {name:'is_optional',label:'Optional',type:'checkbox'},
    {name:'description',label:'Description'},
    {name:'sort_order',label:'Display order',type:'number'},
    {name:'is_active',label:'Active',type:'checkbox'}
  ]},
  'hostel-fees':{label:'Fee Amounts',icon:Wallet,statusField:'is_active',fields:[
    {name:'hostel',label:'Hostel',type:'select',relation:'hostels',required:true},
    {name:'room_type',label:'Room type (optional)',type:'select',relation:'hostel-room-types'},
    {name:'fee_head',label:'Fee head',type:'select',relation:'hostel-fee-heads',required:true},
    {name:'academic_year',label:'Academic year (e.g. 2026-2027)',required:true},
    {name:'category',label:'Category',type:'select',options:['general','sc_st','obc','outstation','scholarship','staff_ward']},
    {name:'amount',label:'Amount (₹)',type:'number',required:true},
    {name:'is_active',label:'Active',type:'checkbox'}
  ]},
  'hostel-mess-menu':{label:'Mess Menu',icon:UtensilsCrossed,fields:[
    {name:'hostel',label:'Hostel',type:'select',relation:'hostels',required:true},
    {name:'day',label:'Day',type:'select',options:['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']},
    {name:'meal',label:'Meal',type:'select',options:['breakfast','lunch','snacks','dinner']},
    {name:'items',label:'Items',type:'textarea'}
  ]},
  'hostel-notices':{label:'Hostel Notices',icon:Bell,statusField:'is_published',fields:[
    {name:'hostel',label:'Hostel (leave blank = all hostels)',type:'select',relation:'hostels'},
    {name:'title',label:'Title',required:true},
    {name:'notice_type',label:'Type',type:'select',options:['selection_list','waiting_list','final_list','spot_round','general']},
    {name:'academic_year',label:'Academic year (e.g. 2026-2027)'},
    {name:'date',label:'Date',type:'date',required:true},
    {name:'description',label:'Description',type:'textarea'},
    {name:'file',label:'Notice file (PDF)',type:'file'},
    {name:'is_published',label:'Published',type:'checkbox'}
  ]},
  documents:{label:'Documents',icon:FolderArchive,statusField:'is_published',fields:[
    {name:'title',label:'Document title',required:true},
    {name:'slug',label:'URL slug',required:true},
    {name:'category',label:'Category',type:'select',options:['act_statute','academic_calendar','syllabus','holiday_list','organogram','naac','nirf','iqac','form','other']},
    {name:'year',label:'Year (e.g. 2026-2027)'},
    {name:'description',label:'Description'},
    {name:'file',label:'Document file (PDF, etc.)',type:'file',required:true},
    {name:'sort_order',label:'Display order',type:'number'},
    {name:'is_published',label:'Published',type:'checkbox'}
  ]}
};
const tokenKeyFor = (slug: string) => `college_admin_token_${slug || 'our-college'}`;
const emptyToken = (slug?: string) => localStorage.getItem(tokenKeyFor(slug || getPathTenantSlug() || localStorage.getItem('college_tenant_slug') || 'our-college')) || '';
export default function Admin({ embeddedToken, embeddedTenantSlug, embeddedResource, embeddedSuperuser, embeddedTheme, onToggleTheme }: AdminProps = {}){
 const isEmbedded = Boolean(embeddedToken);
 const [localTenantSlug,setTenantSlug]=useState(()=>getPathTenantSlug()||localStorage.getItem('college_tenant_slug')||getActiveTenantSlug());
 const [localToken,setToken]=useState(()=>emptyToken(getPathTenantSlug()||localStorage.getItem('college_tenant_slug')||getActiveTenantSlug())); const [username,setUsername]=useState(''); const [password,setPassword]=useState(''); const [error,setError]=useState('');
 const [localResource,setResource]=useState<Resource>(embeddedResource||'notices'); const [adminView,setAdminView]=useState<'dashboard'|'resource'|'people'|'activity'>(embeddedToken?'resource':'dashboard'); const [tenantCfg,setTenantCfg]=useState<any>(null); const [lockedNotice,setLockedNotice]=useState(''); const [selectedMenuSection,setSelectedMenuSection]=useState<string|null>(null); const [selectedSubGroup,setSelectedSubGroup]=useState<string|null>(null); const [secQuery,setSecQuery]=useState(''); const [secStatusFilter,setSecStatusFilter]=useState<'all'|'published'|'draft'>('all'); const [pageNum,setPageNum]=useState(1); const [brandModal,setBrandModal]=useState(false); const [brandForm,setBrandForm]=useState<{logoUrl:string;naacImageUrl:string;rightImage1Url:string;rightImage2Url:string}>({logoUrl:'',naacImageUrl:'',rightImage1Url:'',rightImage2Url:''}); const [brandBusy,setBrandBusy]=useState(false); const [adminCropJob,setAdminCropJob]=useState<{file:File;aspect:AspectPreset;w?:number;h?:number;label?:string;onDone:(f:File)=>void}|null>(null); const [rows,setRows]=useState<Row[]>([]); const [stats,setStats]=useState<Row>({}); const [busy,setBusy]=useState(false); const [syncing,setSyncing]=useState(false); const [syncMsg,setSyncMsg]=useState(''); const [editing,setEditing]=useState<Row|null>(null); const [editingResource,setEditingResource]=useState<Resource|null>(null); const [form,setForm]=useState<Row>({}); const [slugTouched,setSlugTouched]=useState(false);
 const [relatedData,setRelatedData]=useState<Record<string,{id:number;slug?:string;label:string;title?:string;link?:string;sort_order?:number;is_active?:boolean}[]>>({});
 const [localSuperuser,setIsSuperuser]=useState(()=>localStorage.getItem('college_is_superuser')==='1');
 const [allowedResources,setAllowedResources]=useState<string[]|null>(()=>{try{const r=sessionStorage.getItem('college_allowed_resources');return r?JSON.parse(r):null}catch{return null}});
 const [permsLoaded,setPermsLoaded]=useState(()=>localStorage.getItem('college_is_superuser')==='1'||Boolean(sessionStorage.getItem('college_allowed_resources')));
 const [actionPerms,setActionPerms]=useState<Record<string,ActionPerm>|null>(null);
 const [localTheme,setTheme]=useState<'dark'|'light'>(()=>localStorage.getItem('admin_theme')==='light'?'light':'dark');
 const localToggleTheme=()=>{const next=localTheme==='dark'?'light':'dark';setTheme(next);localStorage.setItem('admin_theme',next)};
 const theme = embeddedTheme ?? localTheme;
 const toggleTheme = onToggleTheme ?? localToggleTheme;
 const token = embeddedToken ?? localToken;
 const tenantSlug = embeddedTenantSlug ?? localTenantSlug;
 const resource = embeddedResource ?? localResource;
 const isSuperuser = embeddedSuperuser ?? localSuperuser;
 useEffect(()=>{if(embeddedResource){setEditing(null);setLocalResourceClean()}},[embeddedResource]);
 function setLocalResourceClean(){if(embeddedResource)setResource(embeddedResource)}
 const headers=useMemo(()=>({Authorization:`Bearer ${token}`,'Content-Type':'application/json','X-Tenant-Slug':tenantSlug}),[token,tenantSlug]);
 async function login(e:React.FormEvent){e.preventDefault();setError('');try{const r=await fetch(`${API}/auth/token/`,{method:'POST',headers:{'Content-Type':'application/json','X-Tenant-Slug':tenantSlug},body:JSON.stringify({username,password})});if(!r.ok)throw new Error('Invalid credentials or API unavailable');const d=await r.json();localStorage.setItem(tokenKeyFor(tenantSlug),d.access);localStorage.setItem('college_admin_token',d.access);if(d.refresh)localStorage.setItem('college_admin_refresh_token',d.refresh);localStorage.setItem('college_tenant_slug',tenantSlug);localStorage.setItem('college_is_superuser',d.is_superuser?'1':'0');setIsSuperuser(Boolean(d.is_superuser));if(!d.is_superuser&&Array.isArray(d.tenant?.permissions?.resources)){setAllowedResources(d.tenant.permissions.resources);sessionStorage.setItem('college_allowed_resources',JSON.stringify(d.tenant.permissions.resources))}else{setAllowedResources(null);sessionStorage.removeItem('college_allowed_resources')}setPermsLoaded(true);if(!d.is_superuser&&d.tenant?.permissions?.actions){setActionPerms(d.tenant.permissions.actions)}else{setActionPerms(null)}setToken(d.access)}catch(e:any){setError(e.message)}}
 async function load(){
  if(!token)return;
  setBusy(true);
  try{
   const [list,summary,tCfg]=await Promise.all([
    fetch(`${API}/${resource}/`,{headers,cache:'no-store'}),
    fetch(`${API}/dashboard/`,{headers,cache:'no-store'}),
    fetch(`${API}/tenant-config/`,{headers,cache:'no-store'}).catch(()=>null)
   ]);
   if(tCfg&&tCfg.ok){
    const tc=await tCfg.json();
    setTenantCfg(tc);
    if(!isSuperuser){
     const resList=Array.isArray(tc?.permissions?.resources)?tc.permissions.resources:[];
     setAllowedResources(resList);
     sessionStorage.setItem('college_allowed_resources',JSON.stringify(resList));
    }else{
     setAllowedResources(null);
     sessionStorage.removeItem('college_allowed_resources');
    }
    setPermsLoaded(true);
    if(!isSuperuser){
     setActionPerms(tc?.permissions?.actions&&typeof tc.permissions.actions==='object'?tc.permissions.actions:{});
    }else{
     setActionPerms(null);
    }
   }else if(!isSuperuser){
    setAllowedResources([]);
    setActionPerms({});
    setPermsLoaded(true);
   }
   if(list.status===401||summary.status===401){if(!isEmbedded)logout();return}
   if(!list.ok)throw new Error('Could not load records');
   const d=await list.json();
   setRows(Array.isArray(d)?d:(d.results||[]));
   if(summary.ok)setStats(await summary.json());
   const relResources=Array.from(new Set(configs[resource].fields.map(f=>f.relation).filter(Boolean))) as Resource[];
   await Promise.all(relResources.map(async rk=>{
    const r=await fetch(`${API}/${rk}/`,{headers}).catch(()=>null);
    if(r&&r.ok){
     const rd=await r.json();
     const rList=Array.isArray(rd)?rd:(rd.results||[]);
     setRelatedData(prev=>({...prev,[rk]:rList.map((x:any)=>({id:x.id,slug:x.slug,label:x.title||x.name||x.slug,title:x.title||x.name||x.slug,link:x.link??'',sort_order:x.sort_order??0,is_active:x.is_active!==false}))}));
    }
   }));
  }catch(e:any){setError(e.message)}finally{setBusy(false)}
 }
 useEffect(()=>{load()},[resource,token,tenantSlug]);
 function logout(){localStorage.removeItem(tokenKeyFor(tenantSlug));localStorage.removeItem('college_admin_token');localStorage.removeItem('college_is_superuser');sessionStorage.removeItem('college_allowed_resources');setAllowedResources(null);setPermsLoaded(false);setToken('');setRows([])}
 function openNew(){
  setEditingResource(null);
  setEditing({});
  setSlugTouched(false);
  const initial:Row={};
  configs[resource].fields.forEach(f=>{
   if(f.relation){
    initial[f.name]=f.required?(relatedData[f.relation]?.[0]?.id??''):'';
   }else{
    initial[f.name]=f.type==='checkbox'?true:(f.name==='date'?new Date().toISOString().slice(0,10):'');
   }
  });
  if(resource==='pages'&&selectedMenuSection){initial.section=selectedMenuSection}
  setForm(initial);
 }
 const slugLookupResources = new Set<Resource>(['pages', 'menu-sections', 'departments', 'hostels', 'hostel-room-types', 'hostel-fee-heads']);
 function defaultPageContentFor(slug: string, title: string): string {
  if (slug === 'home') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'home-hero', type: 'hero', title: 'Learning Today. Leading Tomorrow.', subtitle: 'Explore opportunities, discover knowledge, shape your future.', image: 'https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=1800&q=85', buttonText: 'Explore Academics', link: '/academics/departments' },
     { id: 'home-quick', type: 'cards', title: 'Quick Access', cards: [{ title: 'Admissions', text: '/admission/ug' }, { title: 'Academic Calendar', text: '/academics/calendar' }, { title: 'Examination', text: '/examination' }, { title: 'Library', text: '/library' }, { title: 'Student Login', text: '/examination/student-login' }, { title: 'Notices', text: '/notices' }] },
     { id: 'home-about-img', type: 'image', image: 'https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=1800&q=85', caption: 'About Our College', align: 'center' },
     { id: 'home-about', type: 'text', text: 'Our College is committed to providing quality higher education, fostering research and innovation, and nurturing the talent of our students. With a rich academic heritage and a dynamic learning environment, we strive for excellence in education.' },
     { id: 'home-stats', type: 'stats', stats: [{ value: '5,000+', label: 'Students' }, { value: '120+', label: 'Faculty' }, { value: '18', label: 'Departments' }, { value: '50 Years', label: 'of Excellence' }] },
     { id: 'home-dept-head', type: 'heading', title: 'Explore Our Departments' },
     { id: 'home-dept-sub', type: 'text', text: 'Discover academic programmes designed to help you build your future.' },
     { id: 'home-contact', type: 'quote', title: 'Start your journey with us.', subtitle: 'Have a question about admissions, academics or campus life? Our team is here to help.' },
     { id: 'home-contact-btn', type: 'button', buttonText: 'Contact Us', link: '/contact' },
     { id: 'home-gallery', type: 'cards', title: 'Life at Our College', cards: [{ title: 'Students studying together', text: '', image: 'https://images.unsplash.com/photo-1523580494863-6f3031224c94?auto=format&fit=crop&w=700&q=80' }, { title: 'Students on campus', text: '', image: 'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=700&q=80' }, { title: 'College students', text: '', image: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=700&q=80' }] }
    ]
   });
  }
  if (slug === 'vision-mission' || slug === 'vision') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'vm-vision', type: 'text', title: 'Our Vision', text: 'To be a premier institution of higher learning that nurtures intellectual curiosity, ethical leadership, and inclusive excellence for societal transformation.' },
     { id: 'vm-mission', type: 'list', title: 'Our Mission', items: ['Deliver accessible, high-quality education across diverse disciplines.', 'Foster a culture of research, innovation, and critical inquiry.', 'Empower students with skills, values, and social responsibility.', 'Build strong community, industry, and academic partnerships.'] }
    ]
   });
  }
  if (slug === 'administration' || slug === 'administration-overview') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'b1', type: 'hero', title: title || 'Administration', subtitle: 'Guiding the college with vision, integrity and academic leadership.', image: '', buttonText: 'Contact the Administration', link: '/contact' },
     { id: 'b2', type: 'quote', title: 'Guided by integrity, committed to excellence.', subtitle: 'Our administrative commitment' },
     { id: 'b3', type: 'heading', title: 'About Administration' },
     { id: 'b4', type: 'text', text: 'The Administration oversees the academic, financial, and operational governance of the college, working with the Governing Body and statutory committees to ensure that teaching, research, and student welfare remain at the centre of every decision.' },
     { id: 'b5', type: 'cards', title: 'Leadership & Key Officers', cards: [
      { title: 'Chancellor', text: 'Head of the institution. Presides over convocation and confers degrees and honours on behalf of the college.' },
      { title: 'Principal / Vice-Chancellor', text: 'Chief academic and executive officer. Leads academic planning, quality assurance and institutional development.' },
      { title: 'Registrar', text: 'Custodian of records and the seal. Oversees admissions records, statutory compliance and official correspondence.' },
      { title: 'Controller of Examinations', text: 'Responsible for the conduct of examinations, evaluation, and the publication of results.' },
      { title: 'Finance Officer', text: 'Manages the budget, accounts and audits, and advises the Governing Body on financial matters.' },
      { title: 'Dean of Student Welfare', text: 'Supports students through counselling, scholarships, discipline and extracurricular life.' }
     ] },
     { id: 'b6', type: 'list', title: 'Statutory Bodies', items: ['Governing Body', 'Academic Council', 'Finance Committee', 'Planning and Evaluation Board', 'Internal Quality Assurance Cell (IQAC)', 'Grievance Redressal Cell', 'Internal Complaints Committee', 'Anti-Ragging Committee'] },
     { id: 'b7', type: 'list', title: 'Key Offices', items: ['Office of the Registrar', 'Examination Section', 'Accounts Section', 'Admission Cell', 'Student Welfare Office', 'Central Library', 'Estate and Maintenance'] },
     { id: 'b8', type: 'button', buttonText: 'Browse latest notices', link: '/notices' }
    ]
   });
  }
  if (slug === 'academics' || slug === 'academics-overview') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'a1', type: 'hero', title: 'Academics at Our College', subtitle: 'Programmes, departments and learning support designed to help every student succeed.', image: '', buttonText: 'Explore Departments', link: '/academics/departments' },
     { id: 'a3', type: 'stats', stats: [{ value: '5,000+', label: 'Students' }, { value: '120+', label: 'Faculty' }, { value: '18', label: 'Departments' }, { value: '50 Years', label: 'of Excellence' }] },
     { id: 'a4', type: 'heading', title: 'Academic Overview' },
     { id: 'a5', type: 'text', text: 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. Our departments offer a supportive environment with a strong focus on teaching, learning and research, backed by a central library, an examination portal and dedicated student support.' },
     { id: 'a6', type: 'cards', title: 'Programmes & Levels', cards: [
      { title: 'Undergraduate (UG)', text: 'Foundation programmes that build subject knowledge, critical thinking and practical skills across the faculties.' },
      { title: 'Postgraduate (PG)', text: 'Advanced study with deeper specialisation, seminars and project work in your chosen discipline.' },
      { title: 'Doctoral (PhD)', text: 'Supervised research programmes for scholars who want to contribute original work to their field.' },
      { title: 'Research & Innovation', text: 'Departments and faculty encourage inquiry, publications and collaboration beyond the classroom.' }
     ] },
     { id: 'a2', type: 'quote', title: 'Knowledge, character and curiosity.', subtitle: 'Our academic approach' },
     { id: 'a7', type: 'list', title: 'Academic Highlights', items: ['Semester-based curriculum with internal assessment', 'Experienced faculty across 18 departments', 'Central library with books, journals and N-LIST e-resources', 'Online examination portal for admit cards and results', 'Academic calendar published every session'] },
     { id: 'a8', type: 'list', title: 'Quick Links', items: ['Academic Calendar', 'Faculties and Departments', 'Examination and Results', 'Central Library', 'Latest Notices'] },
     { id: 'a9', type: 'button', buttonText: 'Browse latest notices', link: '/notices' }
    ]
   });
  }
  if (slug === 'admission' || slug === 'admission-overview') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'd1', type: 'hero', title: 'Admissions at Our College', subtitle: 'Begin your journey with us. Find out how to apply, what you need, and where to get help.', image: '', buttonText: 'Apply for UG Admission', link: '/admission/ug' },
     { id: 'd2', type: 'heading', title: 'Admission Overview' },
     { id: 'd3', type: 'text', text: 'Our College welcomes students from every background who are ready to learn, grow and contribute. Admission notices, eligibility details, important dates and downloadable forms are published through the college notice board, so please check it regularly during the admission period.' },
     { id: 'd4', type: 'cards', title: 'How to Apply', cards: [
      { title: 'Check the notice', text: 'Read the latest admission notice for eligibility, programmes, seats and important dates.' },
      { title: 'Fill in the application', text: 'Complete the application form with accurate personal and academic details.' },
      { title: 'Submit your documents', text: 'Upload or submit the required documents and verify them against the checklist.' },
      { title: 'Confirm your admission', text: 'Complete the fee payment and verification steps to confirm your seat.' }
     ] },
     { id: 'd5', type: 'quote', title: 'Your journey begins here.', subtitle: 'Admissions open to all eligible candidates' },
     { id: 'd6', type: 'list', title: 'Documents Checklist', items: ['Previous qualification mark sheet and certificate', 'Proof of identity', 'Recent passport-size photographs', 'Transfer or migration certificate, if applicable', 'Any other document mentioned in the admission notice'] },
     { id: 'd7', type: 'list', title: 'Quick Links', items: ['UG Admission', 'PG Admission', 'PhD Admission', 'Admission Notices', 'Contact Admission Cell'] },
     { id: 'd8', type: 'button', buttonText: 'View admission notices', link: '/notices' }
    ]
   });
  }
  if (slug === 'examination' || slug === 'examination-overview') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'e1', type: 'hero', title: 'Examination at Our College', subtitle: 'Schedules, admit cards, internal assessment and results, all in one place.', image: '', buttonText: 'Student Login', link: '/examination/student-login' },
     { id: 'e2', type: 'heading', title: 'Examination Overview' },
     { id: 'e3', type: 'text', text: 'The Examination Section conducts examinations and evaluation in a fair, transparent and timely manner. Routines, circulars, forms and results are published through the college notice board and the examination portal, so students are encouraged to check both regularly.' },
     { id: 'e4', type: 'cards', title: 'Examination Process', cards: [
      { title: 'Check the schedule', text: 'Read the examination notice and routine for dates, papers and centres.' },
      { title: 'Submit forms and download admit card', text: 'Complete the examination form and download your admit card from the portal.' },
      { title: 'Appear for the examination', text: 'Carry your admit card and a valid ID, and follow the examination rules.' },
      { title: 'View your results', text: 'Check internal assessment and semester results on the student portal once published.' }
     ] },
     { id: 'e5', type: 'quote', title: 'Fair, transparent and timely.', subtitle: 'Our examination commitment' },
     { id: 'e6', type: 'list', title: 'Student Services', items: ['Download admit cards and examination forms', 'View internal assessment marks', 'View semester results', 'Access library and academic portal services', 'Read examination notifications'] },
     { id: 'e7', type: 'list', title: 'Quick Links', items: ['Student Login', 'Online Exams and Results', 'Examination Rules', 'Examination Notifications', 'Download Forms'] },
     { id: 'e8', type: 'button', buttonText: 'View exam notifications', link: '/examination/notifications' }
    ]
   });
  }
  if (slug === 'naac') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'n1', type: 'hero', title: 'NAAC Accreditation', subtitle: 'Our commitment to quality, accountability and continuous improvement in higher education.', image: '', buttonText: 'Visit IQAC', link: '/iqac' },
     { id: 'n2', type: 'heading', title: 'About NAAC' },
     { id: 'n3', type: 'text', text: 'The National Assessment and Accreditation Council (NAAC) assesses and accredits higher education institutions in India. Our College takes part in this process to review its strengths, identify areas for growth and keep improving the learning experience for every student. Reports, certificates and data related to accreditation are published on this page.' },
     { id: 'n4', type: 'cards', title: 'The Seven NAAC Criteria', cards: [
      { title: 'Curricular Aspects', text: 'Curriculum design, development and enrichment, with feedback from stakeholders.' },
      { title: 'Teaching-Learning and Evaluation', text: 'Student enrolment, teaching methods, faculty quality and evaluation processes.' },
      { title: 'Research, Innovations and Extension', text: 'Research promotion, publications, consultancy and community outreach.' },
      { title: 'Infrastructure and Learning Resources', text: 'Physical facilities, library, IT infrastructure and their upkeep.' },
      { title: 'Student Support and Progression', text: 'Scholarships, mentoring, placement support and student progression.' },
      { title: 'Governance, Leadership and Management', text: 'Vision, strategic planning, institutional leadership and financial management.' },
      { title: 'Institutional Values and Best Practices', text: 'Inclusivity, environmental awareness, ethics and distinctive practices.' }
     ] },
     { id: 'n5', type: 'quote', title: 'Quality is a continuous journey.', subtitle: 'Our approach to accreditation' },
     { id: 'n6', type: 'list', title: 'Why Accreditation Matters', items: ['Benchmarks the quality of teaching and learning', 'Encourages regular self-review and improvement', 'Builds trust with students, parents and employers', 'Supports institutional recognition and development'] },
     { id: 'n7', type: 'list', title: 'Quick Links', items: ['IQAC', 'Annual Quality Assurance Report (AQAR)', 'Self Study Report (SSR)', 'Latest Notices', 'Contact IQAC'] },
     { id: 'n8', type: 'documents', title: 'NAAC Documents', documentsCategory: 'naac' },
     { id: 'n9', type: 'button', buttonText: 'Browse latest notices', link: '/notices' }
    ]
   });
  }
  if (slug === 'iqac') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'q1', type: 'hero', title: 'Internal Quality Assurance Cell', subtitle: 'Building a culture of quality, accountability and continuous improvement across the college.', image: '', buttonText: 'About NAAC', link: '/naac' },
     { id: 'q2', type: 'heading', title: 'About IQAC' },
     { id: 'q3', type: 'text', text: "The Internal Quality Assurance Cell (IQAC) is the college's body for planning, monitoring and improving the quality of academic and administrative work. It works with faculty, staff, students and management to set quality benchmarks, review progress and prepare the reports required for accreditation." },
     { id: 'q4', type: 'cards', title: 'Core Functions', cards: [
      { title: 'Quality Benchmarks', text: 'Develops and applies benchmarks for academic and administrative performance.' },
      { title: 'Monitoring and Review', text: 'Reviews teaching, learning and evaluation processes and recommends improvements.' },
      { title: 'Learning Resources', text: 'Promotes the best use of facilities, technology and learning resources for students.' },
      { title: 'Reporting and Documentation', text: 'Prepares the Annual Quality Assurance Report (AQAR) and maintains quality records.' }
     ] },
     { id: 'q5', type: 'quote', title: 'Improving quality, every year.', subtitle: 'The IQAC commitment' },
     { id: 'q6', type: 'list', title: 'IQAC Composition', items: ['Chairperson: the head of the institution', 'Senior teachers and faculty representatives', 'Representative of the management', 'Administrative officers', 'Representatives of students, alumni and employers', 'IQAC Coordinator'] },
     { id: 'q7', type: 'list', title: 'Quick Links', items: ['NAAC Accreditation', 'Annual Quality Assurance Report (AQAR)', 'Minutes of IQAC Meetings', 'Best Practices', 'Latest Notices'] },
     { id: 'q8', type: 'documents', title: 'IQAC Documents', documentsCategory: 'iqac' },
     { id: 'q9', type: 'button', buttonText: 'Browse latest notices', link: '/notices' }
    ]
   });
  }
  if (slug === 'research') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'r1', type: 'hero', title: 'Research & Development', subtitle: 'Encouraging curiosity, innovation and original work among our faculty and students.', image: '', buttonText: 'Explore Departments', link: '/academics/departments' },
     { id: 'r2', type: 'heading', title: 'About R&D' },
     { id: 'r3', type: 'text', text: 'Research and development is a core part of academic life at Our College. Faculty members and students are encouraged to ask questions, test ideas and share their findings through projects, publications and collaboration. This section brings together our research policies, publications and support services.' },
     { id: 'r4', type: 'cards', title: 'Focus Areas', cards: [
      { title: 'Faculty Research', text: 'Ongoing research by faculty across departments, supported by guidance and academic resources.' },
      { title: 'Student Projects', text: 'Project work, dissertations and innovation activities that build research skills early.' },
      { title: 'Publications and Patents', text: 'Papers, books, conference presentations and intellectual property from our community.' },
      { title: 'Collaboration and Funding', text: 'Partnerships with institutions and agencies, and support for research grants.' }
     ] },
     { id: 'r5', type: 'quote', title: 'Curiosity drives discovery.', subtitle: 'Our research spirit' },
     { id: 'r6', type: 'list', title: 'Research Support', items: ['Central library with journals and N-LIST e-resources', 'Laboratories and departmental facilities', 'Guidance from faculty supervisors', 'Research ethics and academic integrity guidelines'] },
     { id: 'r7', type: 'list', title: 'Quick Links', items: ['Research Publications', 'PhD Admission', 'Central Library', 'Faculties and Departments', 'Latest Notices'] },
     { id: 'r8', type: 'documents', title: 'Research Documents', documentsCategory: 'research' },
     { id: 'r9', type: 'button', buttonText: 'Browse latest notices', link: '/notices' }
    ]
   });
  }
  if (slug === 'alumni' || slug === 'alumni-cell') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'al1', type: 'hero', title: 'Alumni Cell', subtitle: 'Keeping our graduates connected to the college and to each other.', image: '', buttonText: 'Get in touch', link: '/contact' },
     { id: 'al2', type: 'heading', title: 'About the Alumni Cell' },
     { id: 'al3', type: 'text', text: 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. The Alumni Cell keeps former students in touch with the college and with one another, and gives current students a way to learn from those who came before them.' },
     { id: 'al4', type: 'cards', title: 'What We Do', cards: [
      { title: 'Stay Connected', text: 'A single place for alumni to update their details and hear from the college.' },
      { title: 'Mentoring', text: 'Alumni guiding current students on studies, careers and further education.' },
      { title: 'Events and Meets', text: 'Reunions, talks and interaction sessions announced through the notice board.' },
      { title: 'Giving Back', text: 'Ways for alumni to support the college and its students.' }
     ] },
     { id: 'al5', type: 'timeline', title: 'How to Get Involved', timeline: [
      { year: '01', title: 'Register', text: 'Share your details with the Alumni Cell.' },
      { year: '02', title: 'Connect', text: 'Receive updates and invitations to events.' },
      { year: '03', title: 'Contribute', text: 'Mentor, speak or support in a way that suits you.' }
     ] },
     { id: 'al6', type: 'list', title: 'Alumni Services', items: ['Alumni registration and records', 'Certificates and document requests through the college office', 'Invitations to college events', 'Access to the Central Library as permitted'] },
     { id: 'al7', type: 'button', buttonText: 'Contact the Alumni Cell', link: '/contact' }
    ]
   });
  }
  if (slug === 'nirf') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'nf1', type: 'hero', title: 'NIRF', subtitle: 'National Institutional Ranking Framework: our data, reports and submissions in one place.', image: '', buttonText: 'View documents', link: '#documents' },
     { id: 'nf2', type: 'heading', title: 'About NIRF' },
     { id: 'nf3', type: 'text', text: 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to NIRF, the framework used in India to rank higher education institutions.' },
     { id: 'nf4', type: 'list', title: 'The Five Parameters', items: [
      'TLR - Teaching, Learning and Resources: Faculty, student strength, resources and teaching quality.',
      'RPP - Research and Professional Practice: Publications, patents, projects and professional practice.',
      'GO - Graduation Outcomes: Examination results, progression to higher studies and placement.',
      'OI - Outreach and Inclusivity: Diversity, access and support for all sections of students.',
      'PR - Perception: How the institution is seen by peers, employers and the public.'
     ] },
     { id: 'nf5', type: 'documents', title: 'NIRF Documents', documentsCategory: 'nirf' },
     { id: 'nf6', type: 'button', buttonText: 'Browse latest notices', link: '/notices' }
    ]
   });
  }
  if (slug === 'opac') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'op1', type: 'hero', title: 'OPAC', subtitle: 'Online Public Access Catalogue: search the Central Library collection from anywhere.', image: '', buttonText: 'Open Library LMS', link: '/lms' },
     { id: 'op2', type: 'heading', title: 'About OPAC' },
     { id: 'op3', type: 'text', text: 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to OPAC, the online catalogue of the Central Library.' },
     { id: 'op4', type: 'cards', title: 'Search By', cards: [
      { title: 'Title', text: 'Find a book when you know its name.' },
      { title: 'Author', text: 'Browse everything written by an author.' },
      { title: 'Subject', text: 'Explore books on a topic or course.' },
      { title: 'Keyword', text: 'Search across the catalogue record.' }
     ] },
     { id: 'op5', type: 'timeline', title: 'How to Use OPAC', timeline: [
      { year: '01', title: 'Search', text: 'Enter a title, author, subject or keyword.' },
      { year: '02', title: 'Check', text: 'See details and availability of the book.' },
      { year: '03', title: 'Borrow', text: 'Visit the library or log in to manage your account.' }
     ] },
     { id: 'op6', type: 'list', title: 'Library Services', items: ['Search library books, journals and N-LIST e-resources', 'View issued books, due dates, reservations and fine status', 'Library notices and updates'] },
     { id: 'op7', type: 'button', buttonText: 'Library Login', link: '/lms/login' }
    ]
   });
  }
  if (slug === 'rti') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'rt1', type: 'hero', title: 'Right to Information', subtitle: 'Information about how to request records from Our College under the RTI Act, 2005.', image: '', buttonText: 'View RTI documents', link: '#documents' },
     { id: 'rt2', type: 'heading', title: 'About RTI' },
     { id: 'rt3', type: 'text', text: 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to RTI, the Right to Information Act, 2005, which allows citizens to request information from public authorities.' },
     { id: 'rt4', type: 'cards', title: 'Key Roles', cards: [
      { title: 'Public Information Officer', text: 'Receives RTI applications and provides the information requested.' },
      { title: 'First Appellate Authority', text: 'Hears appeals when an applicant is not satisfied with the reply.' },
      { title: 'Applicant', text: 'Any citizen who submits a request for information.' }
     ] },
     { id: 'rt5', type: 'timeline', title: 'How to File an RTI Request', timeline: [
      { year: 'Step 1', title: 'Write', text: 'State clearly the information you need.' },
      { year: 'Step 2', title: 'Submit', text: 'Send the application with the prescribed fee to the Public Information Officer.' },
      { year: 'Step 3', title: 'Receive', text: 'Get a reply within the time set by the Act.' },
      { year: 'Step 4', title: 'Appeal', text: 'If unsatisfied, appeal to the First Appellate Authority.' }
     ] },
     { id: 'rt6', type: 'documents', title: 'RTI Documents', documentsCategory: 'rti' },
     { id: 'rt7', type: 'button', buttonText: 'Contact the college office', link: '/contact' }
    ]
   });
  }
  if (slug === 'facilities') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'fa1', type: 'hero', title: 'Campus Facilities', subtitle: 'The spaces and services that support learning and campus life at Our College.', image: '', buttonText: 'Explore Hostel', link: '/hostel' },
     { id: 'fa2', type: 'heading', title: 'About Our Facilities' },
     { id: 'fa3', type: 'text', text: 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to facilities.' },
     { id: 'fa4', type: 'cards', title: 'On Campus', cards: [
      { title: 'Central Library', text: 'Books, journals and N-LIST e-resources for students and staff.' },
      { title: 'Hostel', text: 'Accommodation for students, with details on rooms, mess and fees.' },
      { title: 'Laboratories', text: 'Departmental labs for practical work and projects.' },
      { title: 'Computer Centre', text: 'Computing resources for coursework and research.' },
      { title: 'Sports and Games', text: 'Space and equipment for sports and fitness.' },
      { title: 'Canteen', text: 'A place on campus for meals and refreshments.' }
     ] },
     { id: 'fa5', type: 'list', title: 'Good to Know', items: ['Library services are available through the Central Library portal', 'Hostel details, fees and notices are on the Hostel page', 'Facility timings and rules are shared through college notices'] },
     { id: 'fa6', type: 'button', buttonText: 'Contact the college office', link: '/contact' }
    ]
   });
  }
  if (slug === 'centralized-facilities') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'cf1', type: 'hero', title: 'Centralized Facilities', subtitle: 'Shared resources that serve every department and student of Our College.', image: '', buttonText: 'Open Central Library', link: '/lms' },
     { id: 'cf2', type: 'heading', title: 'About Centralized Facilities' },
     { id: 'cf3', type: 'text', text: 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to centralized facilities, which are shared across departments rather than belonging to a single one.' },
     { id: 'cf4', type: 'cards', title: 'Shared Across Departments', cards: [
      { title: 'Central Library', text: 'Books, journals and N-LIST e-resources open to every department.' },
      { title: 'Central Computer Facility', text: 'Shared computing resources for students and staff.' },
      { title: 'Seminar Hall', text: 'A common venue for lectures, seminars and college events.' },
      { title: 'Central Instrumentation', text: 'Shared equipment that departments use for practical and research work.' },
      { title: 'Language Lab', text: 'A common space for communication and language skills.' },
      { title: 'Common Room and Reading Area', text: 'Quiet shared spaces for study and discussion.' }
     ] },
     { id: 'cf5', type: 'timeline', title: 'Using Central Facilities', timeline: [
      { year: '01', title: 'Check', text: 'Read the notice or rules for the facility.' },
      { year: '02', title: 'Request', text: 'Ask the facility in-charge or your department for access.' },
      { year: '03', title: 'Use', text: 'Follow the timings and guidelines shared by the college.' }
     ] },
     { id: 'cf6', type: 'button', buttonText: 'Contact the college office', link: '/contact' }
    ]
   });
  }
  if (slug === 'sports' || slug === 'sports-council') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'sp1', type: 'hero', title: 'Sports Council', subtitle: 'Building teamwork, fitness and sportsmanship across Our College.', image: '', buttonText: 'See notices', link: '/notices' },
     { id: 'sp2', type: 'heading', title: 'About the Sports Council' },
     { id: 'sp3', type: 'text', text: 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. The Sports Council brings together students and staff to organise sports activities and support those who want to play.' },
     { id: 'sp4', type: 'cards', title: 'What We Do', cards: [
      { title: 'Events and Tournaments', text: 'Inter-department and inter-college competitions through the year.', image: '' },
      { title: 'Training and Coaching', text: 'Practice sessions and guidance for students who want to compete.', image: '' },
      { title: 'Sports Facilities', text: 'Grounds, courts and equipment for students to use.', image: '' },
      { title: 'Fitness and Wellbeing', text: 'Encouraging an active, healthy campus life.', image: '' }
     ] },
     { id: 'sp5', type: 'heading', title: 'Photo Gallery' },
     { id: 'sp6', type: 'image', image: '', caption: 'Annual sports day' },
     { id: 'sp7', type: 'image', image: '', caption: 'Team practice' },
     { id: 'sp8', type: 'image', image: '', caption: 'Inter-college match' },
     { id: 'sp9', type: 'image', image: '', caption: 'Prize distribution' },
     { id: 'sp10', type: 'image', image: '', caption: 'Campus ground' },
     { id: 'sp11', type: 'button', buttonText: 'Contact the Sports Council', link: '/contact' }
    ]
   });
  }
  if (slug === 'samarth' || slug === 'samarth-portal') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'sm1', type: 'hero', title: 'Samarth Portal', subtitle: 'One online portal for student services at Our College.', image: '', buttonText: 'Go to Samarth Portal', link: '#' },
     { id: 'sm2', type: 'heading', title: 'About Samarth Portal' },
     { id: 'sm3', type: 'text', text: 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to the Samarth Portal, the online platform used for student and college services.' },
     { id: 'sm4', type: 'cards', title: 'Services', cards: [
      { title: 'Admission', text: 'Apply and track your admission online, where the college has enabled it.' },
      { title: 'Fee Payment', text: 'Pay college fees online and view payment status.' },
      { title: 'Examination', text: 'Access examination-related services and information.' },
      { title: 'Student Records', text: 'View and update your student profile and records.' }
     ] },
     { id: 'sm5', type: 'heading', title: 'Portal Preview' },
     { id: 'sm6', type: 'image', image: '', caption: 'Samarth Portal screen' },
     { id: 'sm7', type: 'timeline', title: 'How to Get Started', timeline: [
      { year: '01', title: 'Open the portal', text: 'Use the Samarth Portal link provided by the college.' },
      { year: '02', title: 'Sign in', text: 'Log in with the credentials given to you by the college.' },
      { year: '03', title: 'Use the services', text: 'Choose the service you need and follow the on-screen steps.' }
     ] },
     { id: 'sm8', type: 'button', buttonText: 'Need help? Contact the college office', link: '/contact' }
    ]
   });
  }
  if (slug === 'library') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'lib1', type: 'hero', title: 'Central Library Portal', subtitle: 'Access the book catalogue, issue & return circulation, member accounts, and digital e-resources for Our College.', image: '', buttonText: 'Login', link: '/lms/login' },
     { id: 'lib2', type: 'list', title: 'Library Login', items: ['Search library books, journals & N-LIST e-resources', 'View issued books, due dates, reservations & fine status', 'Manage book catalogue, circulation & members (as permitted)'] }
    ]
   });
  }
  if (slug === 'hostel' || slug === 'hostel-overview') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'hos1', type: 'hero', title: 'Hostel', subtitle: 'Browse hostel accommodation, amenities, room types, weekly mess menus, fee structures and admission-related notices.', image: '', buttonText: 'Fee Structure', link: '/hostel/fees' }
    ]
   });
  }
  if (slug === 'overview' || slug === 'about') {
   return JSON.stringify({
    version: 1,
    template: 'custom',
    blocks: [
     { id: 'ab-hero', type: 'hero', title: 'Learning that shapes the whole student', subtitle: 'Our College is dedicated to academic excellence, inclusive learning and the holistic development of every student.', image: '', buttonText: 'Our mission', link: '#mission' },
     { id: 'ab-promises', type: 'cards', title: 'Our promise to students', cards: [
      { title: 'Academic excellence', text: 'Strong teaching and results you can rely on.' },
      { title: 'Inclusive learning', text: 'A campus where everyone belongs.' },
      { title: 'Holistic development', text: 'Growth in the classroom and beyond.' }
     ] },
     { id: 'ab-stats', type: 'stats', stats: [{ value: '94%', label: 'Succeeded students' }, { value: '126', label: 'Current teachers' }, { value: '2,345+', label: 'New students' }, { value: '32', label: 'Awards' }] },
     { id: 'ab-mv', type: 'cards', title: 'A college built around its students', cards: [
      { title: 'Our mission', text: 'To deliver excellent, inclusive education that prepares students to succeed in their careers and serve their communities.' },
      { title: 'Our vision', text: 'To be a college where every student grows in knowledge, character and confidence, and leaves ready to lead.' }
     ] },
     { id: 'ab-pillars', type: 'cards', title: 'What we stand for', cards: [
      { title: 'Academic excellence', text: 'Rigorous teaching and committed faculty, with a focus on results that last beyond graduation.' },
      { title: 'Inclusive learning', text: 'A welcoming community where students from every background are supported to learn and succeed.' },
      { title: 'Holistic development', text: 'Sports, arts, leadership and service sit alongside the classroom, so students grow in every way.' }
     ] },
     { id: 'ab-cta', type: 'quote', title: 'Ready to join Our College?', subtitle: 'Admissions are open. Talk to our team about programmes, fees and the next steps.' }
    ]
   });
  }
  return JSON.stringify({
   version: 1,
   template: 'custom',
   blocks: [
    { id: 'sec-head', type: 'heading', title: title || 'Page Overview' },
    { id: 'sec-text', type: 'text', text: `Our College is dedicated to academic excellence, inclusive learning and the holistic development of students. This section provides information and resources related to ${(title || slug || 'this page').toLowerCase()}.` }
   ]
  });
 }
 async function openEdit(row:Row,targetRes?:Resource){const activeRes=targetRes||resource;setEditingResource(targetRes||null);let sourceRow=row;if(targetRes==='menu-sections'){const key=row.slug??row.id;if(key){try{const r=await fetch(`${API}/menu-sections/${key}/`,{headers});if(r.ok)sourceRow=await r.json()}catch{}}}setEditing(sourceRow);setSlugTouched(Boolean(sourceRow.slug));const copy={...sourceRow};if(activeRes==='menu-sections'&&!copy.title&&copy.label)copy.title=copy.label;if(activeRes==='pages'){const rawC=String(copy.content||'').trim();const s=String(copy.slug||'');const sec=String(copy.section||'');const isGenericPlaceholder=rawC.includes('"id":"sec-head"')&&rawC.includes('"id":"sec-text"')&&!rawC.includes('"type":"hero"');if(!rawC||isGenericPlaceholder||(!rawC.startsWith('{')&&(sec==='about'||sec==='administration'||sec==='academics'||sec==='admission'||sec==='examination'||sec==='naac'||sec==='iqac'||sec==='research'||sec==='alumni'||sec==='nirf'||sec==='opac'||sec==='rti'||sec==='facilities'||sec==='centralized-facilities'||sec==='sports'||sec==='sports-council'||sec==='samarth'||sec==='samarth-portal'||sec==='library'||sec==='hostel'||s==='about'||s==='administration'||s==='administration-overview'||s==='academics'||s==='academics-overview'||s==='admission'||s==='admission-overview'||s==='examination'||s==='examination-overview'||s==='naac'||s==='iqac'||s==='research'||s==='alumni'||s==='alumni-cell'||s==='nirf'||s==='opac'||s==='rti'||s==='facilities'||s==='centralized-facilities'||s==='sports'||s==='sports-council'||s==='samarth'||s==='samarth-portal'||s==='library'||s==='hostel'||s==='hostel-overview'||s==='home'||s==='vision-mission'||s==='vision'||s==='overview'))){copy.content=defaultPageContentFor(sec==='about'?'about':sec==='administration'?'administration':sec==='academics'?'academics':sec==='admission'?'admission':sec==='examination'?'examination':sec==='naac'?'naac':sec==='iqac'?'iqac':sec==='research'?'research':sec==='alumni'?'alumni':sec==='nirf'?'nirf':sec==='opac'?'opac':sec==='rti'?'rti':sec==='facilities'?'facilities':sec==='centralized-facilities'?'centralized-facilities':(sec==='sports'||sec==='sports-council')?'sports':(sec==='samarth'||sec==='samarth-portal')?'samarth':sec==='library'?'library':sec==='hostel'?'hostel':s,String(copy.title||''))}}if(activeRes==='departments'&&Array.isArray(copy.programmes))copy.programmes=copy.programmes.join(', ');if(activeRes==='hostels'&&Array.isArray(copy.facilities))copy.facilities=copy.facilities.join(', ');setForm(copy)}
 async function save(e?:React.FormEvent, publishOverride?:boolean){e?.preventDefault();setBusy(true);try{const activeRes=editingResource||resource;const payload={...form};if(publishOverride!==undefined)payload.is_published=publishOverride;if(activeRes==='departments')payload.programmes=String(payload.programmes||'').split(',').map((x:string)=>x.trim()).filter(Boolean);if(activeRes==='hostels')payload.facilities=String(payload.facilities||'').split(',').map((x:string)=>x.trim()).filter(Boolean);if(activeRes==='menu-sections'){payload.sort_order=payload.sort_order!==undefined&&payload.sort_order!==''?Number(payload.sort_order):0;if(!payload.slug&&payload.title){payload.slug=String(payload.title).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')}}if(activeRes==='pages'){if(!payload.slug&&payload.title){payload.slug=String(payload.title).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')}}if(activeRes==='hostel-fees'&&(payload.room_type===''||payload.room_type===undefined))payload.room_type=null;if(activeRes==='hostel-notices'&&(payload.hostel===''||payload.hostel===undefined))payload.hostel=null;const slugLookupResources=new Set<Resource>(['pages','menu-sections','departments','hostels','hostel-room-types','hostel-fee-heads']);
const isEdit=Boolean(editing?.id||editing?.slug);const key=slugLookupResources.has(activeRes)?(editing?.slug??editing?.id):(editing?.id??editing?.slug);const url=isEdit?`${API}/${activeRes}/${key}/`:`${API}/${activeRes}/`;const hasFile=configs[activeRes].fields.some(f=>f.type==='file');let body:BodyInit;let reqHeaders:Record<string,string>;if(hasFile){const fd=new FormData();Object.entries(payload).forEach(([k,v])=>{const fieldCfg=configs[activeRes].fields.find(f=>f.name===k);if(fieldCfg?.type==='file'){if(v instanceof File)fd.append(k,v)}else if(v!==null&&v!==undefined){fd.append(k,String(v))}});body=fd;reqHeaders={Authorization:headers.Authorization,'X-Tenant-Slug':headers['X-Tenant-Slug']}}else{body=JSON.stringify(payload);reqHeaders=headers}const r=await fetch(url,{method:isEdit?'PATCH':'POST',headers:reqHeaders,body});if(!r.ok){const d=await r.json();throw new Error(typeof d==='object'?JSON.stringify(d):String(d))}setEditing(null);setEditingResource(null);await load()}catch(e:any){setError(e.message)}finally{setBusy(false)}}
 async function syncContentPages(){
  setSyncing(true); setError(''); setSyncMsg('');
  try{
   const [pRes, sRes] = await Promise.all([
    fetch(`${API}/pages/`, {headers, cache:'no-store'}),
    fetch(`${API}/menu-sections/`, {headers, cache:'no-store'})
   ]);
   if(!pRes.ok) throw new Error('Failed to fetch pages for sync');
   const pJson = await pRes.json();
   const sJson = sRes.ok ? await sRes.json() : [];
   const curPages: Row[] = Array.isArray(pJson) ? pJson : (pJson.results || []);
   const curSecs: Row[] = Array.isArray(sJson) ? sJson : (sJson.results || []);
   let updatedCount = 0; let createdCount = 0;

   const standalonePages = [
    { slug: 'home', title: 'Home', section: 'home', meta_description: 'Official Home Page' },
    { slug: 'library', title: 'Central Library Portal', section: 'library', meta_description: 'Central Library Management System' },
    { slug: 'hostel', title: 'Hostel', section: 'hostel', meta_description: 'Hostel Accommodation & Overview' },
    { slug: 'nirf', title: 'NIRF', section: 'more', meta_description: 'National Institutional Ranking Framework' },
    { slug: 'opac', title: 'OPAC', section: 'more', meta_description: 'Online Public Access Catalogue' },
    { slug: 'rti', title: 'RTI', section: 'more', meta_description: 'Right to Information Act, 2005' },
    { slug: 'facilities', title: 'Facilities', section: 'more', meta_description: 'Campus Facilities' },
    { slug: 'centralized-facilities', title: 'Centralized Facilities', section: 'more', meta_description: 'Shared Campus Facilities' },
    { slug: 'sports', title: 'Sports Council', section: 'more', meta_description: 'Sports Council' },
    { slug: 'samarth-portal', title: 'Samarth Portal', section: 'more', meta_description: 'Samarth Portal' },
   ];
   const standaloneSlugs = new Set(standalonePages.map(sp => sp.slug));

   for(const sp of standalonePages){
    const exists = curPages.some(p => p.slug === sp.slug || (sp.slug === 'home' && p.section === 'home'));
    if(!exists){
     const r = await fetch(`${API}/pages/`, {
      method:'POST', headers,
      body: JSON.stringify({ title:sp.title, slug:sp.slug, section:sp.section, show_in_dropdown:false, content:defaultPageContentFor(sp.slug,sp.title), meta_description:sp.meta_description, is_published:true })
     });
     if(r.ok) createdCount++;
    }
   }

   const activeSecSlugs = new Set(curSecs.map(s => String(s.slug || '')));
   for(const p of curPages){
    const s = String(p.slug || '');
    const sec = String(p.section || '');
    if(sec && !activeSecSlugs.has(sec) && sec !== 'more' && sec !== 'home' && !standaloneSlugs.has(s) && !standaloneSlugs.has(sec)){
     const dr = await fetch(`${API}/pages/${encodeURIComponent(s)}/`, { method:'DELETE', headers });
     if(dr.ok) updatedCount++;
     continue;
    }
    const rawC = String(p.content || '').trim();
    const isGenericPlaceholder = rawC.includes('"id":"sec-head"') && rawC.includes('"id":"sec-text"') && !rawC.includes('"type":"hero"');
    if(!rawC || !rawC.startsWith('{') || isGenericPlaceholder){
     const nextContent = defaultPageContentFor(sec === 'about' ? 'about' : sec === 'administration' ? 'administration' : sec === 'academics' ? 'academics' : sec === 'admission' ? 'admission' : sec === 'examination' ? 'examination' : sec === 'naac' ? 'naac' : sec === 'iqac' ? 'iqac' : sec === 'research' ? 'research' : sec === 'alumni' ? 'alumni' : sec === 'nirf' ? 'nirf' : sec === 'opac' ? 'opac' : sec === 'rti' ? 'rti' : sec === 'facilities' ? 'facilities' : sec === 'centralized-facilities' ? 'centralized-facilities' : (sec === 'sports' || sec === 'sports-council') ? 'sports' : (sec === 'samarth' || sec === 'samarth-portal') ? 'samarth' : sec === 'library' ? 'library' : sec === 'hostel' ? 'hostel' : s, String(p.title || s));
     const r = await fetch(`${API}/pages/${encodeURIComponent(s)}/`, {
      method:'PATCH', headers, body: JSON.stringify({ content: nextContent })
     });
     if(r.ok) updatedCount++;
    }
   }

   for(const sec of curSecs){
    const secSlug = String(sec.slug || '');
    if(!secSlug || secSlug === 'notices' || secSlug === 'home') continue;
    const exists = curPages.some(p => p.section === secSlug);
    if(!exists){
     const secTitle = String(sec.title || sec.label || secSlug);
     const r = await fetch(`${API}/pages/`, {
      method:'POST', headers,
      body: JSON.stringify({ title:secTitle, slug:secSlug, section:secSlug, show_in_dropdown:false, content:defaultPageContentFor(secSlug, secTitle), meta_description:'', is_published:true })
     });
     if(r.ok) createdCount++;
    }
   }

   await load();
   if(createdCount === 0 && updatedCount === 0){
    setSyncMsg('All content pages are already synced and up to date.');
   }else{
    setSyncMsg(`Synced content: ${createdCount} created, ${updatedCount} updated.`);
   }
  }catch(e:any){
   setError(e.message || 'Sync failed');
  }finally{
   setSyncing(false);
  }
 }
 async function openBranding(){
  setBrandModal(true);
  try{
    const r=await fetch(`${API}/pages/site-branding/`,{headers});
    if(r.ok){const d=await r.json();const parsed=d.content?JSON.parse(d.content):{};setBrandForm({logoUrl:parsed.logoUrl||'',naacImageUrl:parsed.naacImageUrl||'',rightImage1Url:parsed.rightImage1Url||'',rightImage2Url:parsed.rightImage2Url||''})}
  }catch{}
 }
 async function uploadBrandImg(file:File, key:'logoUrl'|'naacImageUrl'|'rightImage1Url'|'rightImage2Url'){
  setBrandBusy(true);
  try{
    const fd=new FormData();fd.append('image',file);
    const r=await fetch(`${API}/upload-image/`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'X-Tenant-Slug':tenantSlug},body:fd});
    if(!r.ok)throw new Error('Upload failed');
    const d=await r.json();
    if(d?.url)setBrandForm(f=>({...f,[key]:d.url}));
  }catch(err:any){setError(err.message||'Upload failed')}
  finally{setBrandBusy(false)}
 }
 async function saveBranding(e:React.FormEvent){
  e.preventDefault();setBrandBusy(true);
  try{
    const payload={title:'Site Branding',slug:'site-branding',section:'general',show_in_dropdown:false,is_published:true,content:JSON.stringify(brandForm)};
    const check=await fetch(`${API}/pages/site-branding/`,{headers});
    const method=check.ok?'PATCH':'POST';
    const url=check.ok?`${API}/pages/site-branding/`:`${API}/pages/`;
    const r=await fetch(url,{method,headers,body:JSON.stringify(payload)});
    if(!r.ok)throw new Error('Could not save header logos');
    setBrandModal(false);
  }catch(err:any){setError(err.message||'Save failed')}
  finally{setBrandBusy(false)}
 }
 async function remove(row:Row){if(!confirm('Delete this record? This cannot be undone.'))return;const slugLookup=new Set<Resource>(['pages','menu-sections','departments','hostels','hostel-room-types','hostel-fee-heads']);const key=slugLookup.has(resource)?(row.slug??row.id):(row.id??row.slug);const r=await fetch(`${API}/${resource}/${key}/`,{method:'DELETE',headers});if(!r.ok){setError('Delete failed');return}load()}
 async function toggleStatus(row:Row){
  const field=configs[resource].statusField;
  if(!field)return;
  const nextActive=!Boolean(row[field]);
  const payload={[field]:nextActive};
  const key = (resource==='pages'||resource==='menu-sections') ? (row.slug ?? row.id) : (row.id ?? row.slug);
  try {
    const r = await fetch(`${API}/${resource}/${key}/`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(payload)
    });
    if(!r.ok){
      const d = await r.json();
      throw new Error(typeof d==='object' ? JSON.stringify(d) : String(d));
    }
    setRows(prev => prev.map(r => ((r.id ?? r.slug) === key ? { ...r, [field]: nextActive } : r)));
  } catch(e:any){
    setError(e.message);
  }
 }
 if(!token&&!isEmbedded)return <div className="admin-login"><form onSubmit={login} className="login-card"><div className="admin-mark">OC</div><p className="eyebrow">COLLEGE CONTENT MANAGEMENT</p><h1>Admin sign in</h1><p className="muted">Sign in with an account assigned to this college or company.</p>{error&&<div className="admin-error">{error}</div>}<label>College / company ID<input value={tenantSlug} onChange={e=>setTenantSlug(e.target.value.toLowerCase())} required placeholder="e.g. our-college" autoComplete="organization"/></label><label>Username<input value={username} onChange={e=>setUsername(e.target.value)} required autoComplete="username"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label><button className="admin-primary">Sign in</button><a href="/super-admin" className="back-site" style={{color:'#1f3a6e',fontWeight:700}}>Super Admin Portal →</a><a href="/" className="back-site">← Back to college website</a></form></div>;
 const getResKey=(k:Resource)=>k.startsWith('hostel')?'hostels':k;
 const curKey=getResKey(resource);
 const curAct=isSuperuser?{read:true,create:true,edit:true,delete:true}:(actionPerms?.[curKey]||{read:false,create:false,edit:false,delete:false});
 const canCreate=curAct.create!==false&&(resource!=='pages'||isSuperuser);
 const canEdit=curAct.edit!==false;
 const canDelete=curAct.delete!==false;
 const visibleKeys=(Object.keys(configs) as Resource[]).filter(k=>{
  if(k==='menu-sections')return false;
  if(isSuperuser)return true;
  if(!permsLoaded||!allowedResources)return false;
  const rk=getResKey(k);
  if(!allowedResources.includes(rk))return false;
  if(actionPerms&&actionPerms[rk]&&actionPerms[rk].read===false)return false;
  return true;
 });
 const rbacStore = useCollegeRbacStore(tenantSlug);
 const maxUsers = Number(tenantCfg?.permissions?.config?.limits?.max_users) || 40;
 const requireApproval = Boolean(tenantCfg?.permissions?.config?.security?.require_publish_approval);
 const cfg=configs[resource];
 const activeTitle = !isEmbedded && adminView==='dashboard' ? 'Dashboard' : !isEmbedded && adminView==='people' ? 'Users & roles' : !isEmbedded && adminView==='activity' ? 'Activity log' : cfg.label;
 const activeEyebrow = isEmbedded ? `MASTER BASE FORMAT (${tenantSlug})` : adminView==='people' ? 'ACCESS CONTROL' : 'CONTENT WORKSPACE';
 const workspace = <main className="admin-main"><header className="admin-top"><div><span className="eyebrow">{activeEyebrow}</span><h1>{activeTitle}</h1></div><div className="admin-actions"><button type="button" className="admin-icon" onClick={toggleTheme} title={theme==='dark'?'Switch to Light Mode':'Switch to Dark Mode'}>{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}</button>{isSuperuser&&resource==='pages'&&(isEmbedded||adminView==='resource')?<button type="button" className="admin-secondary" onClick={syncContentPages} disabled={syncing} title="Sync missing or outdated website content into CMS"><RefreshCw size={15} className={syncing?'spin':''}/> {syncing?'Syncing…':'Sync Pages'}</button>:<button className="admin-icon" onClick={load} title="Refresh"><RefreshCw size={17}/></button>}{canEdit&&<button type="button" className="admin-secondary" onClick={openBranding}><Image size={15}/> Header & Logos</button>}{(isEmbedded||adminView==='resource')&&resource!=='contact-messages'&&canCreate&&(resource!=='pages'||selectedMenuSection)&&<button className="admin-primary" onClick={openNew}><Plus size={17}/> {resource==='pages'?'Add & Design Page':resource==='menu-sections'?'Add Menu Bar':`Add ${cfg.label.slice(0,-1)}`}</button>}{!isEmbedded&&<AdminProfileMenu name={isSuperuser?'Super Admin':'College Admin'} role={tenantSlug} onLogout={logout}/>}</div></header>
 {lockedNotice&&<div className="ca-note">{lockedNotice}</div>}
 {!isEmbedded && adminView==='dashboard' ? (
  <CollegeAdminDashboard isSuperuser={isSuperuser} allowedResources={allowedResources} actionPerms={actionPerms} stats={stats} roles={rbacStore.roles} users={rbacStore.users} maxUsers={maxUsers} requireApproval={requireApproval}/>
 ) : !isEmbedded && adminView==='people' ? (
  <CollegeAdminPeople isSuperuser={isSuperuser} allowedResources={allowedResources} actionPerms={actionPerms} roles={rbacStore.roles} setRoles={rbacStore.setRoles} users={rbacStore.users} setUsers={rbacStore.setUsers} addLog={rbacStore.addLog} maxUsers={maxUsers} requireApproval={requireApproval}/>
 ) : !isEmbedded && adminView==='activity' ? (
  <CollegeAdminActivity log={rbacStore.log}/>
 ) : (
  <>
 <section className="stats-grid">{[['Notices',stats.notices,Bell],['Departments',stats.departments,BookOpen],['Content pages',stats.pages,FileText],['Menu Bar Items',stats.menu_sections,Compass],['Unread messages',stats.unread_messages,Mail],['Hostels',stats.hostels,Home],['Hostel Notices',stats.hostel_notices,Bell]].map(([label,value,Icon]:any)=><div className="stat-card" key={label}><div className="stat-icon"><Icon size={18}/></div><span>{label}</span><strong>{value??'—'}</strong></div>)}</section>
 {!isEmbedded&&<AdminCharts title="College CMS & Portal Overview"/>}
 {error&&<div className="admin-error inline-error">{error}<button onClick={()=>setError('')}><X size={15}/></button></div>}
{syncMsg&&<div className="admin-error inline-error" style={{background:'#ecfdf5',color:'#065f46',borderColor:'#a7f3d0'}}>{syncMsg}<button type="button" onClick={()=>setSyncMsg('')}><X size={15}/></button></div>}
 <section className="data-card"><div className="data-heading"><div>{resource==='pages'&&selectedMenuSection&&<button type="button" className="admin-back-btn" onClick={()=>{if(selectedSubGroup){setSelectedSubGroup(null);setPageNum(1)}else{setSelectedMenuSection(null);setPageNum(1)}}}>{selectedSubGroup?`← Back to ${relatedData['menu-sections']?.find(s=>s.slug===selectedMenuSection)?.label||selectedMenuSection}`:'← All Menu Sections'}</button>}<h2>{resource==='pages'&&selectedSubGroup?selectedSubGroup:resource==='pages'&&selectedMenuSection?(relatedData['menu-sections']?.find(s=>s.slug===selectedMenuSection)?.label||selectedMenuSection):cfg.label}</h2><p>{resource==='contact-messages'?'Enquiries submitted through the public contact form.':resource==='menu-sections'?'Manage top navigation bar items (Home, About Us, Academics, etc.).':resource==='pages'&&!selectedMenuSection?'Click a menu bar section to view, edit, or add its sub-pages.':resource==='pages'&&selectedMenuSection?'Manage sub-pages and dropdown pages under this menu section.':'Create, edit, publish or remove website content.'}</p></div><span className="record-count">{resource==='pages'&&!selectedMenuSection?(relatedData['menu-sections']?.length||0):resource==='pages'&&selectedMenuSection?rows.filter(r=>r.section===selectedMenuSection).length:rows.length} records</span></div>{busy?<div className="admin-empty"><Activity className="spin"/> Loading records…</div>:resource==='pages'&&!selectedMenuSection?(()=>{const allSecs=(relatedData['menu-sections']||[]).filter(sec=>{const secSlug=String(sec.slug||sec.id);const secPages=rows.filter(r=>r.section===secSlug&&r.slug!=='site-branding');const hasDraft=secPages.some(r=>r.is_published===false);const statusMatch=secStatusFilter==='all'||(secStatusFilter==='draft'?hasDraft:!hasDraft);const qMatch=!secQuery.trim()||sec.label.toLowerCase().includes(secQuery.trim().toLowerCase())||secSlug.toLowerCase().includes(secQuery.trim().toLowerCase());return statusMatch&&qMatch});const totalPages=Math.max(1,Math.ceil(allSecs.length/10));const curPage=Math.min(pageNum,totalPages);const pagedSecs=allSecs.slice((curPage-1)*10,curPage*10);return <><div className="sa-tools"><input type="text" placeholder="Search sections" value={secQuery} onChange={e=>{setSecQuery(e.target.value);setPageNum(1)}}/><div className="sa-seg">{(['all','published','draft'] as const).map(f=><button type="button" key={f} className={secStatusFilter===f?'on':''} onClick={()=>{setSecStatusFilter(f);setPageNum(1)}}>{f[0].toUpperCase()+f.slice(1)}</button>)}</div></div><div className="menu-section-grid">{pagedSecs.map(sec=>{const secSlug=String(sec.slug||sec.id);const secPages=rows.filter(r=>r.section===secSlug&&r.slug!=='site-branding');const count=secPages.length;const hasDraft=secPages.some(r=>r.is_published===false);return <div role="button" tabIndex={0} className={`menu-section-card${sec.is_active===false?' is-hidden-sec':''}`} key={secSlug} onClick={()=>{setSelectedMenuSection(secSlug);setSelectedSubGroup(null);setPageNum(1)}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelectedMenuSection(secSlug);setSelectedSubGroup(null);setPageNum(1)}}}><div><div style={{display:'flex',alignItems:'center',gap:8}}><span className={`sa-dot${hasDraft?' d':''}`}/><b>{sec.label}</b></div><small>/{secSlug} · {count===0?'No sub-pages yet':`${count} ${count===1?'page':'pages'}`}{sec.is_active===false?' · hidden in menu':''}</small></div><div className="menu-section-actions">{count>0&&<span className="menu-section-count">View pages →</span>}{canEdit&&<button type="button" className="menu-section-content-btn" onClick={e=>{e.stopPropagation();const direct=secPages.find(r=>r.show_in_dropdown===false||r.slug===secSlug)||(secPages.length===1?secPages[0]:null);if(direct){openEdit(direct)}else if(secPages.length===0){setEditingResource(null);setEditing({});setSlugTouched(true);setForm({title:sec.label||secSlug,slug:secSlug,section:secSlug,show_in_dropdown:false,content:defaultPageContentFor(secSlug,sec.label||secSlug),meta_description:'',is_published:true})}else{setSelectedMenuSection(secSlug);setSelectedSubGroup(null);setPageNum(1)}}} aria-label={`Edit content for ${sec.label}`} title="Edit page content"><Pencil size={13}/> Edit Content</button>}</div></div>})}</div>{totalPages>1&&<div className="admin-pagination"><span>Showing {(curPage-1)*10+1}–{Math.min(curPage*10,allSecs.length)} of {allSecs.length}</span><div><button type="button" disabled={curPage===1} onClick={()=>setPageNum(curPage-1)}>Previous</button>{Array.from({length:totalPages},(_,i)=>i+1).map(n=><button type="button" key={n} className={n===curPage?'active':''} onClick={()=>setPageNum(n)}>{n}</button>)}<button type="button" disabled={curPage===totalPages} onClick={()=>setPageNum(curPage+1)}>Next</button></div></div>}</>})():resource==='pages'&&selectedMenuSection==='administration'&&!selectedSubGroup?(()=>{const adminRows=rows.filter(r=>r.section==='administration');const adminGroupMap:Record<string,string[]>={Administrator:['chancellor','vice-chancellor','chairperson-pg-council','registrar','deans','comptroller-of-finance','controller-of-examinations'],'Statutory Bodies':['the-syndicate','academic-council','college-development-council']};const getSubGroup=(slug:string)=>Object.keys(adminGroupMap).find(g=>adminGroupMap[g].includes(slug))||'Direct Pages';return <div className="menu-section-grid">{['Administrator','Statutory Bodies','Direct Pages'].map(grp=>{const count=adminRows.filter(r=>getSubGroup(String(r.slug||''))===grp).length;if(!count)return null;return <button type="button" className="menu-section-card" key={grp} onClick={()=>{setSelectedSubGroup(grp);setPageNum(1)}}><div><b>{grp}</b><small>Parent sub-page group</small></div><span className="menu-section-count">{count} {count===1?'page':'pages'} →</span></button>})}</div>})():resource==='contact-messages'?<div className="message-list">{rows.map(row=><article className="message-row" key={row.id}><div><b>{row.subject}</b><p>{row.message}</p><small>{row.name} · {row.email} · {new Date(row.created_at).toLocaleString()}</small></div><span className={row.is_read?'read-tag':'unread-tag'}>{row.is_read?'Read':'Unread'}</span></article>)}</div>:<div className="table-wrap">{(()=>{const adminGroupMap:Record<string,string[]>={Administrator:['chancellor','vice-chancellor','chairperson-pg-council','registrar','deans','comptroller-of-finance','controller-of-examinations'],'Statutory Bodies':['the-syndicate','academic-council','college-development-council']};const getSubGroup=(slug:string)=>Object.keys(adminGroupMap).find(g=>adminGroupMap[g].includes(slug))||'Direct Pages';const visibleRows=(resource==='pages'?rows.filter(r=>r.slug!=='site-branding'&&(!selectedMenuSection||(r.section===selectedMenuSection&&(!selectedSubGroup||getSubGroup(String(r.slug||''))===selectedSubGroup)))).sort((a,b)=>{const secs=relatedData['menu-sections']||[];const ai=secs.findIndex(s=>s.slug===a.section||String(s.id)===String(a.section));const bi=secs.findIndex(s=>s.slug===b.section||String(s.id)===String(b.section));const ao=ai===-1?9999:ai;const bo=bi===-1?9999:bi;if(ao!==bo)return ao-bo;if((a.show_in_dropdown===false)!==(b.show_in_dropdown===false))return a.show_in_dropdown===false?-1:1;return String(a.title||'').localeCompare(String(b.title||''))}):rows);const totalPages=Math.max(1,Math.ceil(visibleRows.length/10));const curPage=Math.min(pageNum,totalPages);const pagedRows=visibleRows.slice((curPage-1)*10,curPage*10);const col2Label=resource==='pages'?'Menu Section (Parent)':resource==='menu-sections'?'Order & Status':'Category / Section';return <><table className="admin-table"><thead><tr><th>Title / Name</th><th>{col2Label}</th><th>Status & Visibility</th><th>Updated</th><th></th></tr></thead><tbody>{pagedRows.map(row=>{const statusField=cfg.statusField;const isActive=Boolean(statusField&&row[statusField]);return <tr key={row.id??row.slug}><td data-label="Title / Name"><b>{row.title||row.name}</b><small>{row.slug||row.description||row.link||''}</small></td><td data-label={col2Label}>{resource==='pages'?`${selectedMenuSection==='administration'?getSubGroup(String(row.slug||'')):(relatedData['menu-sections']?.find(s=>s.id===Number(row.section)||s.slug===row.section)?.label||row.section||'General')} · ${row.show_in_dropdown===false?'Direct':'Dropdown'}`:resource==='menu-sections'?`Order: ${row.sort_order ?? 0}`:(row.category||row.notice_type||row.section||row.faculty||row.fee_type||row.day||'—')}</td><td data-label="Status & Visibility">{statusField?<button type="button" disabled={!canEdit} className={`status-toggle-btn ${isActive?'is-active':'is-inactive'}`} onClick={()=>canEdit&&toggleStatus(row)} title={canEdit?`Click to ${isActive?'hide from':'show on'} website`:'Edit permission disabled'}><span className="toggle-switch-slider"><span className="toggle-switch-thumb"/></span><span className="toggle-label-text">{resource==='menu-sections'?(isActive?'Visible in Bar':'Hidden from Bar'):(isActive?'Visible':'Hidden')}</span></button>:'—'}</td><td data-label="Updated">{row.updated_at?new Date(row.updated_at).toLocaleDateString():'—'}</td><td className="row-actions" data-label="Actions">{canEdit&&<button type="button" className="row-edit-pill" onClick={()=>openEdit(row)} aria-label="Edit" title="Edit content & settings"><Pencil size={14}/> Edit</button>}{canDelete&&<button type="button" onClick={()=>remove(row)} aria-label="Delete" title="Delete"><Trash2 size={16}/></button>}</td></tr>})}</tbody></table>{totalPages>1&&<div className="admin-pagination"><span>Showing {(curPage-1)*10+1}–{Math.min(curPage*10,visibleRows.length)} of {visibleRows.length}</span><div><button type="button" disabled={curPage===1} onClick={()=>setPageNum(curPage-1)}>Previous</button>{Array.from({length:totalPages},(_,i)=>i+1).map(n=><button type="button" key={n} className={n===curPage?'active':''} onClick={()=>setPageNum(n)}>{n}</button>)}<button type="button" disabled={curPage===totalPages} onClick={()=>setPageNum(curPage+1)}>Next</button></div></div>}</>})()}{!(resource==='pages'&&selectedMenuSection?rows.filter(r=>r.section===selectedMenuSection):rows).length&&<div className="admin-empty">No records yet. Add your first item.{canCreate&&resource==='pages'&&selectedMenuSection&&<div style={{marginTop:12}}><button type="button" className="admin-primary" onClick={openNew}><Plus size={16}/> Add &amp; Design Page</button></div>}</div>}</div>}</section>
 {brandModal&&<div className="modal-backdrop" onClick={()=>setBrandModal(false)}><form className="edit-modal" onSubmit={saveBranding} onClick={e=>e.stopPropagation()}><div className="modal-title"><div><span className="eyebrow">HEADER BRANDING</span><h2>Logo & Right-Side Images</h2></div><button type="button" className="admin-icon" onClick={()=>setBrandModal(false)} aria-label="Close"><X/></button></div><div className="brand-field"><label>College Logo (Left) <small className="muted">(Recommended: 150 × 150 px, 1:1 PNG/SVG)</small></label><div className="img-upload-row"><input value={brandForm.logoUrl} onChange={e=>setBrandForm({...brandForm,logoUrl:e.target.value})} placeholder="/logo.png or uploaded URL"/><label className="upload-btn">Upload<input type="file" accept="image/*" hidden onChange={e=>{const f=e.target.files?.[0];if(f)setAdminCropJob({file:f,aspect:'slot',w:150,h:150,label:'College Logo',onDone:cf=>uploadBrandImg(cf,'logoUrl')});e.target.value=''}}/></label></div>{brandForm.logoUrl&&<img src={brandForm.logoUrl} alt="Logo preview" className="block-img-preview"/>}</div><div className="brand-field"><label>NAAC / Accreditation Image <small className="muted">(Recommended: 150 × 150 px, 1:1 PNG)</small></label><div className="img-upload-row"><input value={brandForm.naacImageUrl} onChange={e=>setBrandForm({...brandForm,naacImageUrl:e.target.value})} placeholder="Leave blank for default A+ badge"/><label className="upload-btn">Upload<input type="file" accept="image/*" hidden onChange={e=>{const f=e.target.files?.[0];if(f)setAdminCropJob({file:f,aspect:'slot',w:150,h:150,label:'NAAC Badge',onDone:cf=>uploadBrandImg(cf,'naacImageUrl')});e.target.value=''}}/></label></div>{brandForm.naacImageUrl&&<img src={brandForm.naacImageUrl} alt="NAAC preview" className="block-img-preview"/>}</div><div className="brand-field"><label>Header-Side Image 1 <small className="muted">(Recommended: 240 × 120 px, 2:1 PNG)</small></label><div className="img-upload-row"><input value={brandForm.rightImage1Url} onChange={e=>setBrandForm({...brandForm,rightImage1Url:e.target.value})} placeholder="Leave blank for default badge"/><label className="upload-btn">Upload<input type="file" accept="image/*" hidden onChange={e=>{const f=e.target.files?.[0];if(f)setAdminCropJob({file:f,aspect:'slot',w:240,h:120,label:'Header-Side Image 1',onDone:cf=>uploadBrandImg(cf,'rightImage1Url')});e.target.value=''}}/></label></div>{brandForm.rightImage1Url&&<img src={brandForm.rightImage1Url} alt="Right 1 preview" className="block-img-preview"/>}</div><div className="brand-field"><label>Header-Side Image 2 <small className="muted">(Recommended: 120 × 120 px, 1:1 PNG)</small></label><div className="img-upload-row"><input value={brandForm.rightImage2Url} onChange={e=>setBrandForm({...brandForm,rightImage2Url:e.target.value})} placeholder="Leave blank for default badge"/><label className="upload-btn">Upload<input type="file" accept="image/*" hidden onChange={e=>{const f=e.target.files?.[0];if(f)setAdminCropJob({file:f,aspect:'slot',w:120,h:120,label:'Header-Side Image 2',onDone:cf=>uploadBrandImg(cf,'rightImage2Url')});e.target.value=''}}/></label></div>{brandForm.rightImage2Url&&<img src={brandForm.rightImage2Url} alt="Right 2 preview" className="block-img-preview"/>}</div><div className="modal-footer"><button type="button" className="admin-secondary" onClick={()=>setBrandModal(false)}>Cancel</button><button className="admin-primary" disabled={brandBusy}><Save size={16}/> {brandBusy?'Saving…':'Save Logos'}</button></div></form></div>}
 {editing!==null&&(()=>{const activeRes=editingResource||resource;const activeCfg=configs[activeRes];if(activeRes==='pages'){return <PageEditorModal form={form} allPages={rows.filter(r=>r.slug!=='site-branding')} menuSections={relatedData['menu-sections']||[]} tenantSlug={tenantSlug} apiBase={API} token={token} busy={busy} onChangeForm={patch=>setForm(prev=>({...prev,...patch}))} onSelectPage={row=>openEdit(row,'pages')} onSave={pub=>save(undefined,pub)} onRefresh={load} onClose={()=>{setEditing(null);setEditingResource(null)}}/>}return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget){setEditing(null);setEditingResource(null)}}}><form className="edit-modal" onSubmit={save}><div className="modal-title"><div><span className="eyebrow">CONTENT EDITOR</span><h2>{editing.id||editing.slug?'Edit':'Create'} {activeCfg.label.slice(0,-1)}</h2></div><button type="button" className="admin-icon" onClick={()=>{setEditing(null);setEditingResource(null)}}><X/></button></div>{activeCfg.fields.map(f=>f.relation?<label key={f.name}><span>{f.label}{f.required?' *':''}</span><select value={form[f.name]??''} onChange={e=>setForm({...form,[f.name]:e.target.value})} required={f.required}><option value="">-- Select {configs[f.relation].label} --</option>{(relatedData[f.relation]||[]).map(r=>{const val=f.relation==='menu-sections'?(r.slug||r.id):r.id;return <option key={r.id} value={val}>{r.label}</option>})}</select></label>:<label className={f.type==='checkbox'?'check-field':''} key={f.name}>{f.type==='checkbox'?<><input type="checkbox" checked={Boolean(form[f.name])} onChange={e=>setForm({...form,[f.name]:e.target.checked})}/>{f.label}</>:<>{f.label}{f.type==='textarea'?<textarea rows={4} required={f.required} value={form[f.name]??''} onChange={e=>setForm({...form,[f.name]:e.target.value})}/>:f.type==='select'?<select value={form[f.name]??''} onChange={e=>setForm({...form,[f.name]:e.target.value})}>{f.options?.map(o=><option key={o}>{o}</option>)}</select>:f.type==='file'?<>{typeof form[f.name]==='string'&&form[f.name]&&<a href={form[f.name]} target="_blank" rel="noreferrer">Current file ↗</a>}<input type="file" required={f.required&&!(editing?.id||editing?.slug)} onChange={e=>{const file=e.target.files?.[0]||null;if(file&&file.type.startsWith('image/')){setAdminCropJob({file,aspect:'landscape',onDone:cf=>setForm(prev=>({...prev,[f.name]:cf}))})}else{setForm({...form,[f.name]:file})}}}/></>:<input type={f.type||'text'} required={f.required} value={form[f.name]??''} onChange={e=>{const val=e.target.value;if(f.name==='slug'){setSlugTouched(val.length>0);setForm({...form,slug:val})}else if((f.name==='title'||f.name==='name')&&!slugTouched&&!editing?.id&&!editing?.slug&&activeCfg.fields.some(x=>x.name==='slug')){const autoSlug=val.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');setForm({...form,[f.name]:val,slug:autoSlug})}else{setForm({...form,[f.name]:val})}}}/>}</>}</label>)}<div className="modal-footer"><button type="button" className="admin-secondary" onClick={()=>{setEditing(null);setEditingResource(null)}}>Cancel</button><button className="admin-primary" disabled={busy}><Save size={16}/> Save changes</button></div></form></div>})()}
 {adminCropJob&&<ImageCropModal file={adminCropJob.file} defaultAspect={adminCropJob.aspect} targetWidth={adminCropJob.w} targetHeight={adminCropJob.h} slotLabel={adminCropJob.label} onCancel={()=>setAdminCropJob(null)} onConfirm={cf=>{const job=adminCropJob;setAdminCropJob(null);job.onDone(cf)}}/>}
 </>
 )}
 </main>;
 if(isEmbedded) return workspace;
 return <div className={`admin-shell college-admin-shell ${theme==='dark'?'admin-theme-dark':'admin-theme-light'}`} data-theme={theme}><aside className="admin-sidebar"><div className="admin-brand"><div className="admin-mark">{(tenantSlug||'OC').slice(0,2).toUpperCase()}</div><div><b>College CMS</b><small>ADMINISTRATION</small></div></div><button type="button" className={`side-link ${adminView==='dashboard'?'active':''}`} onClick={()=>{setAdminView('dashboard');setLockedNotice('');setEditing(null)}}><LayoutDashboard size={18}/>Dashboard</button><div className="side-caption">CONTENT MANAGEMENT</div>{(Object.keys(configs) as Resource[]).filter(k=>k!=='menu-sections'&&!k.startsWith('hostel')).map(k=>{const I=configs[k].icon;const unlocked=visibleKeys.includes(k);return <button type="button" key={k} className={`side-link ${adminView==='resource'&&resource===k?'active':''} ${unlocked?'':'lock'}`} onClick={()=>{if(!unlocked){setLockedNotice(`${configs[k].label} is not enabled for this college. Ask the platform administrator.`);return}setLockedNotice('');setAdminView('resource');setResource(k);setEditing(null)}}><I size={18}/>{configs[k].label}{!unlocked&&<Lock size={13} style={{marginLeft:'auto'}}/>}</button>})}<div className="side-caption">HOSTEL</div>{(Object.keys(configs) as Resource[]).filter(k=>k.startsWith('hostel')).map(k=>{const I=configs[k].icon;const unlocked=visibleKeys.includes(k);return <button type="button" key={k} className={`side-link ${adminView==='resource'&&resource===k?'active':''} ${unlocked?'':'lock'}`} onClick={()=>{if(!unlocked){setLockedNotice(`${configs[k].label} is not enabled for this college. Ask the platform administrator.`);return}setLockedNotice('');setAdminView('resource');setResource(k);setEditing(null)}}><I size={18}/>{configs[k].label}{!unlocked&&<Lock size={13} style={{marginLeft:'auto'}}/>}</button>})}<div className="side-caption">ACCESS</div><button type="button" className={`side-link ${adminView==='people'?'active':''}`} onClick={()=>{setAdminView('people');setLockedNotice('');setEditing(null)}}><Users size={18}/>Users &amp; roles<span className="side-cnt">{rbacStore.users.filter(u=>u.active).length}</span></button><button type="button" className={`side-link ${adminView==='activity'?'active':''}`} onClick={()=>{setAdminView('activity');setLockedNotice('');setEditing(null)}}><Clock size={18}/>Activity log</button><div className="side-bottom">{isSuperuser&&<a href="/super-admin" className="side-link"><Shield size={18}/>Super Admin</a>}{(isSuperuser||(permsLoaded&&allowedResources?.includes('erp')))&&<a href={tenantPath('/portal')} className="side-link"><Users size={18}/>College ERP Portal</a>}{(isSuperuser||(permsLoaded&&allowedResources?.includes('library')))&&<a href={tenantPath('/lms/dashboard')} className="side-link"><BookOpen size={18}/>Library LMS</a>}<a href={tenantPath('/')} className="side-link">← View website</a></div></aside>{workspace}</div>
}
