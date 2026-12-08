import { useEffect, useState } from 'react';
import { Award, BookOpen, Building2, ClipboardList, KeyRound, LogOut, Moon, Plus, RefreshCw, Shield, Sun, Users, Activity, Check, Wallet } from 'lucide-react';
import AccountsPayrollModule from './AccountsPayrollModule';
import ExaminationModule from './ExaminationModule';
import OperationsModule from './OperationsModule';
import AdminCharts from '../admin/AdminCharts';
import AdminProfileMenu from '../admin/AdminProfileMenu';
import { getActiveTenantSlug, tenantPath } from '../utils/tenant';
import '../admin/admin.css';

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

type ErpUser = {
  id: number;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  role: string;
  department: string;
  designation: string;
  is_active: boolean;
};

type RoleInfo = { key: string; label: string };

const DEMO_ROLES = [
  { username: 'superadmin', label: 'Super Admin' },
  { username: 'principal', label: 'College Admin' },
  { username: 'examctrl', label: 'Exam Controller' },
  { username: 'accounts', label: 'Accounts Officer' },
  { username: 'faculty1', label: 'Faculty' },
  { username: 'office1', label: 'Office Staff' },
  { username: 'warden1', label: 'Hostel Warden' },
  { username: 'placement1', label: 'Placement Officer' },
  { username: 'student1', label: 'Student' },
];

const FUNCTION_LABELS: Record<string, string> = {
  users_roles: 'Users and roles',
  system_audit: 'System settings and audit logs',
  courses_subjects: 'Courses and subjects',
  admissions: 'Admissions',
  student_profiles: 'Student profiles',
  student_attendance: 'Student attendance',
  timetable: 'Timetable',
  study_material: 'Study material & assignments',
  exam_schedule: 'Exam schedule & hall tickets',
  internal_marks: 'Internal marks',
  external_marks: 'External marks & results',
  fee_structure: 'Fee structure',
  fee_payments: 'Fee payments & receipts',
  payroll: 'Payroll & payslips',
  expenses: 'Expenses & financial reports',
  staff_records: 'Staff records',
  staff_leave: 'Staff leave',
  notices: 'Notices',
  certificates: 'Certificates',
  hostel_rooms: 'Hostel rooms & attendance',
  hostel_fees: 'Hostel fees',
  placement: 'Placement drives & records',
  library_books: 'Library: Books & Catalog',
  library_circulation: 'Library: Issue & Return',
  library_members: 'Library: Members & Fines',
};

export default function ErpPortal() {
  const tenantSlug = getActiveTenantSlug();
  const [collegeName, setCollegeName] = useState(() =>
    tenantSlug === 'our-college' ? 'Our College' : tenantSlug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
  );
  const [token, setToken] = useState(() => localStorage.getItem(`erp_token_${tenantSlug}`) || '');
  const [user, setUser] = useState<ErpUser | null>(() => {
    try { return JSON.parse(localStorage.getItem(`erp_user_${tenantSlug}`) || 'null'); } catch { return null; }
  });
  const [perms, setPerms] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(`erp_perms_${tenantSlug}`) || '{}'); } catch { return {}; }
  });

  useEffect(() => {
    fetch(`${API}/tenant-config/`, { headers: { 'X-Tenant-Slug': tenantSlug } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.name) setCollegeName(d.name); })
      .catch(() => {});
  }, [tenantSlug]);

  const [username, setUsername] = useState('superadmin');
  const [password, setPassword] = useState('erp123');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'dashboard' | 'users' | 'rbac' | 'audit' | 'courses' | 'examination' | 'accounts' | 'operations'>('dashboard');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (localStorage.getItem('admin_theme') === 'light' ? 'light' : 'dark'));
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('admin_theme', next);
  };

  const [users, setUsers] = useState<ErpUser[]>([]);
  const [roles, setRoles] = useState<RoleInfo[]>([]);
  const [matrix, setMatrix] = useState<Record<string, Record<string, string>>>({});
  const [logs, setLogs] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [newUser, setNewUser] = useState({ username: '', full_name: '', role: 'faculty', department: '', designation: '', password: 'erp123' });
  const [newCourse, setNewCourse] = useState({ code: '', name: '', stream: 'Science', level: 'UG', intake_seats: 60 });

  const headers = { 'Content-Type': 'application/json', 'X-Tenant-Slug': tenantSlug, ...(token ? { Authorization: `Bearer ${token}` } : {}) };

  async function loadAll() {
    try {
      const [uRes, rRes, aRes, cRes] = await Promise.all([
        fetch(`${API}/erp/users/`, { headers }),
        fetch(`${API}/erp/rbac-matrix/`, { headers }),
        fetch(`${API}/erp/audit-logs/`, { headers }),
        fetch(`${API}/erp/courses/`, { headers }),
      ]);
      if (uRes.ok) setUsers(await uRes.json());
      if (rRes.ok) { const d = await rRes.json(); setRoles(d.roles || []); setMatrix(d.matrix || {}); }
      if (aRes.ok) setLogs(await aRes.json());
      if (cRes.ok) setCourses(await cRes.json());
    } catch { /* ignore */ }
  }

  useEffect(() => { if (token) void loadAll(); }, [token]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const r = await fetch(`${API}/erp/auth/login/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-Slug': tenantSlug },
        body: JSON.stringify({ username, password }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'Login failed');
      localStorage.setItem(`erp_token_${tenantSlug}`, d.access);
      localStorage.setItem(`erp_user_${tenantSlug}`, JSON.stringify(d.user));
      localStorage.setItem(`erp_perms_${tenantSlug}`, JSON.stringify(d.permissions || {}));
      localStorage.setItem('erp_token', d.access);
      localStorage.setItem('erp_user', JSON.stringify(d.user));
      localStorage.setItem('erp_perms', JSON.stringify(d.permissions || {}));
      setToken(d.access);
      setUser(d.user);
      setPerms(d.permissions || {});
      setTab('dashboard');
    } catch (err: any) {
      setError(err.message || 'Login failed');
    }
  }

  function logout() {
    localStorage.removeItem(`erp_token_${tenantSlug}`);
    localStorage.removeItem(`erp_user_${tenantSlug}`);
    localStorage.removeItem(`erp_perms_${tenantSlug}`);
    localStorage.removeItem('erp_token');
    localStorage.removeItem('erp_user');
    localStorage.removeItem('erp_perms');
    setToken('');
    setUser(null);
    setPerms({});
  }

  const can = (fn: string, levels: string[] = ['F', 'E', 'V', 'O']) => levels.includes(perms[fn] || '-');

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const r = await fetch(`${API}/erp/users/`, { method: 'POST', headers, body: JSON.stringify(newUser) });
    if (!r.ok) { setError('Could not create user (username may already exist)'); return; }
    setNewUser({ username: '', full_name: '', role: 'faculty', department: '', designation: '', password: 'erp123' });
    setNotice('User created.');
    await loadAll();
  }

  async function toggleUserActive(u: ErpUser) {
    await fetch(`${API}/erp/users/${u.id}/`, { method: 'PATCH', headers, body: JSON.stringify({ is_active: !u.is_active }) });
    await loadAll();
  }

  async function updateRbac(role: string, function_key: string, access_level: string) {
    await fetch(`${API}/erp/rbac-matrix/`, { method: 'POST', headers, body: JSON.stringify({ role, function_key, access_level }) });
    setNotice(`Updated ${role} → ${function_key} = ${access_level}`);
    await loadAll();
  }

  async function createCourse(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch(`${API}/erp/courses/`, { method: 'POST', headers, body: JSON.stringify(newCourse) });
    if (r.ok) {
      setNewCourse({ code: '', name: '', stream: 'Science', level: 'UG', intake_seats: 60 });
      setNotice('Course added.');
      await loadAll();
    }
  }

  if (!token || !user) {
    return (
      <div className={`admin-login ${theme === 'dark' ? 'admin-theme-dark' : 'admin-theme-light'}`}>
        <form onSubmit={login} className="login-card" style={{ maxWidth: 480 }}>
          <div className="admin-mark">ERP</div>
          <p className="eyebrow">COLLEGE MANAGEMENT SYSTEM</p>
          <h1>Role-Based Portal Login</h1>
          <p className="muted">Sign in with any of the 9 college roles ({tenantSlug}).</p>
          {error && <div className="admin-error">{error}</div>}
          <label>Username<input value={username} onChange={e => setUsername(e.target.value)} required /></label>
          <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
          <button className="admin-primary">Sign in to Portal</button>
          <div style={{ marginTop: 14, borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
            <small className="muted" style={{ display: 'block', marginBottom: 8 }}>Quick Demo Role Fill (password: <code>erp123</code>):</small>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {DEMO_ROLES.map(r => (
                <button type="button" key={r.username} onClick={() => { setUsername(r.username); setPassword('erp123'); }}
                  style={{ fontSize: 11, padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', background: username === r.username ? '#8C1116' : '#fff', color: username === r.username ? '#fff' : '#1e293b', cursor: 'pointer' }}>
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <a href="/" className="back-site">← Back to college website</a>
        </form>
      </div>
    );
  }

  return (
    <div className={`admin-shell ${theme === 'dark' ? 'admin-theme-dark' : 'admin-theme-light'}`}>
      <aside className="admin-sidebar">
        <div className="admin-brand"><div className="admin-mark">ERP</div><div><b>{user.full_name}</b><small>{user.role.replace('_', ' ').toUpperCase()}</small></div></div>
        <div className="side-caption">ROLE WORKSPACE</div>
        <button className={`side-link ${tab === 'dashboard' ? 'active' : ''}`} onClick={() => setTab('dashboard')}><ClipboardList size={18} />Dashboard</button>
        {can('users_roles') && <button className={`side-link ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}><Users size={18} />Users & Roles</button>}
        {can('users_roles') && <button className={`side-link ${tab === 'rbac' ? 'active' : ''}`} onClick={() => setTab('rbac')}><Shield size={18} />RBAC Matrix</button>}
        {can('system_audit') && <button className={`side-link ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}><Activity size={18} />Audit Logs</button>}
        {can('courses_subjects') && <button className={`side-link ${tab === 'courses' ? 'active' : ''}`} onClick={() => setTab('courses')}><BookOpen size={18} />Courses & Subjects</button>}
        {(can('exam_schedule') || can('internal_marks') || can('external_marks')) && (
          <button className={`side-link ${tab === 'examination' ? 'active' : ''}`} onClick={() => setTab('examination')}><Award size={18} />Examination & Results</button>
        )}
        {(can('fee_structure') || can('fee_payments') || can('payroll') || can('expenses')) && (
          <button className={`side-link ${tab === 'accounts' ? 'active' : ''}`} onClick={() => setTab('accounts')}><Wallet size={18} />Accounts & Payroll</button>
        )}
        {(can('student_attendance') || can('staff_leave') || can('hostel_rooms') || can('placement')) && (
          <button className={`side-link ${tab === 'operations' ? 'active' : ''}`} onClick={() => setTab('operations')}><Building2 size={18} />Attendance, Hostel & Placement</button>
        )}
        {(can('library_books') || can('library_circulation') || can('library_members')) && (
          <a href={tenantPath('/lms')} className="side-link"><BookOpen size={18} />Library LMS</a>
        )}
        <div className="side-bottom">
          <a href="/lms/dashboard" className="side-link"><BookOpen size={18} />Library LMS</a>
          <a href="/" className="side-link">← View website</a>
          <button className="side-link" onClick={logout}><LogOut size={18} />Sign out</button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-top">
          <div><span className="eyebrow">COLLEGE ERP · {user.role.replace('_', ' ').toUpperCase()}</span><h1>{tab === 'dashboard' ? 'Role Dashboard' : tab === 'users' ? 'Users & Roles' : tab === 'rbac' ? 'Role-Based Access Matrix' : tab === 'audit' ? 'System Audit Logs' : tab === 'examination' ? 'Examination & Student Portal' : tab === 'accounts' ? 'Accounts & Payroll' : tab === 'operations' ? 'Attendance, Leave, Hostel & Placement' : 'Courses & Subjects'}</h1></div>
          <div className="admin-actions"><button type="button" className="admin-icon" onClick={toggleTheme} title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button><button className="admin-icon" onClick={loadAll} title="Refresh"><RefreshCw size={17} /></button><AdminProfileMenu name={user.full_name} role={user.role.replace('_', ' ')} onLogout={logout} /></div>
        </header>

        {error && <div className="admin-error inline-error">{error}<button onClick={() => setError('')}>✕</button></div>}
        {notice && <div style={{ background: '#ecfdf5', color: '#065f46', padding: '10px 14px', borderRadius: 8, marginBottom: 14, display: 'flex', justifyContent: 'space-between' }}><span><Check size={14} style={{ display: 'inline', marginRight: 6 }} />{notice}</span><button onClick={() => setNotice('')} style={{ border: 0, background: 'none' }}>✕</button></div>}

        {tab === 'dashboard' && (
          <>
            <section className="stats-grid">
              <div className="stat-card"><span>Role</span><strong>{user.role.replace('_', ' ')}</strong></div>
              <div className="stat-card"><span>Active ERP Users</span><strong>{users.filter(u => u.is_active).length}</strong></div>
              <div className="stat-card"><span>Courses</span><strong>{courses.length}</strong></div>
              <div className="stat-card"><span>Audit Events</span><strong>{logs.length}</strong></div>
            </section>
            <AdminCharts title="ERP & Academic Overview" />
            <section className="data-card" style={{ padding: 20 }}>
              <h2 style={{ marginTop: 0 }}>Your Role Permissions (F = Full, E = Edit, V = View, O = Own)</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
                {Object.entries(perms).filter(([, lvl]) => lvl !== '-').map(([fn, lvl]) => (
                  <div key={fn} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13 }}>{FUNCTION_LABELS[fn] || fn}</span>
                    <b style={{ background: lvl === 'F' ? '#8C1116' : lvl === 'E' ? '#0f766e' : '#1f3a6e', color: '#fff', fontSize: 11, padding: '2px 8px', borderRadius: 12 }}>{lvl}</b>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {tab === 'users' && (
          <section className="data-card" style={{ padding: 20 }}>
            {can('users_roles', ['F']) && (
              <form onSubmit={createUser} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 20, paddingBottom: 16, borderBottom: '1px solid #e2e8f0' }}>
                <input placeholder="Username *" required value={newUser.username} onChange={e => setNewUser({ ...newUser, username: e.target.value })} />
                <input placeholder="Full Name *" required value={newUser.full_name} onChange={e => setNewUser({ ...newUser, full_name: e.target.value })} />
                <select value={newUser.role} onChange={e => setNewUser({ ...newUser, role: e.target.value })}>
                  {roles.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
                </select>
                <input placeholder="Department" value={newUser.department} onChange={e => setNewUser({ ...newUser, department: e.target.value })} />
                <input placeholder="Password" value={newUser.password} onChange={e => setNewUser({ ...newUser, password: e.target.value })} />
                <button className="admin-primary"><Plus size={15} /> Add User</button>
              </form>
            )}
            <table className="admin-table">
              <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Department</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td><b>{u.full_name}</b></td>
                    <td>{u.username}</td>
                    <td>{u.role.replace('_', ' ')}</td>
                    <td>{u.department || '—'}</td>
                    <td>{u.is_active ? 'Active' : 'Deactivated'}</td>
                    <td>{can('users_roles', ['F']) && <button type="button" onClick={() => toggleUserActive(u)} className="admin-secondary">{u.is_active ? 'Deactivate' : 'Activate'}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {tab === 'rbac' && (
          <section className="data-card" style={{ padding: 16, overflowX: 'auto' }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Function</th>
                  {roles.map(r => <th key={r.key}>{r.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {Object.keys(FUNCTION_LABELS).map(fn => (
                  <tr key={fn}>
                    <td><b>{FUNCTION_LABELS[fn]}</b></td>
                    {roles.map(r => {
                      const val = matrix[fn]?.[r.key] || '-';
                      return (
                        <td key={r.key}>
                          <select disabled={!can('users_roles', ['F'])} value={val} onChange={e => updateRbac(r.key, fn, e.target.value)} style={{ padding: '4px 6px', fontSize: 12 }}>
                            {['F', 'E', 'V', 'O', '-'].map(opt => <option key={opt} value={opt}>{opt}</option>)}
                          </select>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {tab === 'audit' && (
          <section className="data-card" style={{ padding: 16 }}>
            <table className="admin-table">
              <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Module</th><th>Target</th><th>Detail</th></tr></thead>
              <tbody>
                {logs.map(l => (
                  <tr key={l.id}>
                    <td>{new Date(l.created_at).toLocaleString()}</td>
                    <td><b>{l.actor_username}</b> ({l.actor_role})</td>
                    <td>{l.action}</td>
                    <td>{l.module}</td>
                    <td>{l.target}</td>
                    <td>{l.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {tab === 'operations' && (
          <OperationsModule
            user={user}
            headers={headers}
            permissions={perms}
            subjects={courses.flatMap((c: any) => c.subjects || [])}
            users={users}
          />
        )}

        {tab === 'accounts' && (
          <AccountsPayrollModule
            user={user}
            headers={headers}
            permissions={perms}
            courses={courses}
            users={users}
          />
        )}

        {tab === 'examination' && (
          <ExaminationModule
            user={user}
            headers={headers}
            permissions={perms}
            courses={courses}
            subjects={courses.flatMap((c: any) => c.subjects || [])}
            users={users}
          />
        )}

        {tab === 'courses' && (
          <section className="data-card" style={{ padding: 20 }}>
            {can('courses_subjects', ['F', 'E']) && (
              <form onSubmit={createCourse} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 20, paddingBottom: 16, borderBottom: '1px solid #e2e8f0' }}>
                <input placeholder="Code (e.g. BSC-PHY) *" required value={newCourse.code} onChange={e => setNewCourse({ ...newCourse, code: e.target.value })} />
                <input placeholder="Course Name *" required value={newCourse.name} onChange={e => setNewCourse({ ...newCourse, name: e.target.value })} />
                <select value={newCourse.stream} onChange={e => setNewCourse({ ...newCourse, stream: e.target.value })}><option>Arts</option><option>Science</option><option>Commerce</option></select>
                <select value={newCourse.level} onChange={e => setNewCourse({ ...newCourse, level: e.target.value })}><option>UG</option><option>PG</option><option>PhD</option></select>
                <button className="admin-primary"><Plus size={15} /> Add Course</button>
              </form>
            )}
            <table className="admin-table">
              <thead><tr><th>Code</th><th>Course Name</th><th>Level</th><th>Stream</th><th>Seats</th></tr></thead>
              <tbody>
                {courses.map(c => (
                  <tr key={c.id}><td><b>{c.code}</b></td><td>{c.name}</td><td>{c.level}</td><td>{c.stream}</td><td>{c.intake_seats}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>
    </div>
  );
}
