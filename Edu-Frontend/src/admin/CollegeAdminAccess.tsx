import { useEffect, useState } from 'react';
import type { ActionPerm } from './Admin';

export interface RoleDef {
  id: string;
  name: string;
  sys?: boolean;
  desc: string;
  scope: string;
  login: { web: boolean; erp: boolean; lms: boolean };
  approver: boolean;
  needsApproval: boolean;
  perms: Record<string, [number, number, number, number]>;
}

export interface StaffUser {
  id: number;
  name: string;
  user: string;
  email: string;
  role: string;
  active: boolean;
  last: string;
}

export interface ActivityEntry {
  t: string;
  at: string;
}

const ACT = ['Read', 'Create', 'Edit', 'Delete'];
const GROUPS = ['Website', 'Hostel', 'ERP portal', 'Library LMS'] as const;

const PERMS: { k: string; n: string; g: (typeof GROUPS)[number]; m?: string }[] = [
  { k: 'menu-sections', n: 'Menu bar', g: 'Website' },
  { k: 'pages', n: 'Content pages', g: 'Website' },
  { k: 'departments', n: 'Departments', g: 'Website' },
  { k: 'notices', n: 'Notices', g: 'Website' },
  { k: 'gallery', n: 'Gallery', g: 'Website' },
  { k: 'documents', n: 'Documents', g: 'Website' },
  { k: 'contact-messages', n: 'Contact messages', g: 'Website' },
  { k: 'hostels', n: 'Hostels, rooms, fees & mess', g: 'Hostel' },
  { k: 'erp.students', n: 'Students & admissions', g: 'ERP portal', m: 'erp' },
  { k: 'erp.attendance', n: 'Attendance', g: 'ERP portal', m: 'erp' },
  { k: 'erp.exams', n: 'Exams & results', g: 'ERP portal', m: 'erp' },
  { k: 'erp.fees', n: 'Fees & accounts', g: 'ERP portal', m: 'erp' },
  { k: 'erp.staff', n: 'Staff & HR', g: 'ERP portal', m: 'erp' },
  { k: 'lms.catalogue', n: 'Catalogue', g: 'Library LMS', m: 'library' },
  { k: 'lms.members', n: 'Members', g: 'Library LMS', m: 'library' },
  { k: 'lms.circulation', n: 'Issue & return', g: 'Library LMS', m: 'library' },
  { k: 'lms.reports', n: 'Reports', g: 'Library LMS', m: 'library' },
];

const LV: Record<'off' | 'view' | 'manage' | 'full', [number, number, number, number]> = {
  off: [0, 0, 0, 0],
  view: [1, 0, 0, 0],
  manage: [1, 1, 1, 0],
  full: [1, 1, 1, 1],
};

const P = (o: Record<string, keyof typeof LV>): Record<string, [number, number, number, number]> =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...LV[v]]]));

const DEFAULT_ROLES: RoleDef[] = [
  {
    id: 'principal', name: 'Principal', sys: true,
    desc: 'Oversees the college. Sees everything, approves what goes live.',
    scope: 'All records', login: { web: true, erp: true, lms: true }, approver: true, needsApproval: false,
    perms: P({ 'menu-sections': 'view', pages: 'manage', departments: 'view', notices: 'manage', gallery: 'view', documents: 'view', 'contact-messages': 'view', hostels: 'view', 'erp.students': 'view', 'erp.attendance': 'view', 'erp.exams': 'view', 'erp.fees': 'view', 'erp.staff': 'view', 'lms.reports': 'view' }),
  },
  {
    id: 'staff', name: 'Staff (teaching)', sys: true,
    desc: 'Faculty. Marks attendance and exam marks for own classes, posts notices.',
    scope: 'Own department', login: { web: true, erp: true, lms: true }, approver: false, needsApproval: true,
    perms: P({ notices: 'manage', documents: 'manage', 'erp.students': 'view', 'erp.attendance': 'manage', 'erp.exams': 'manage', 'lms.catalogue': 'view', 'lms.circulation': 'view' }),
  },
  {
    id: 'accountant', name: 'Accountant', sys: true,
    desc: 'Fees, receipts and hostel charges. No access to marks or content.',
    scope: 'All records', login: { web: false, erp: true, lms: false }, approver: false, needsApproval: false,
    perms: P({ 'erp.students': 'view', 'erp.fees': 'manage', hostels: 'manage' }),
  },
  {
    id: 'student', name: 'Student', sys: true,
    desc: 'Signs in to the ERP and library. Sees only their own records.',
    scope: 'Own records only', login: { web: false, erp: true, lms: true }, approver: false, needsApproval: false,
    perms: P({ 'erp.students': 'view', 'erp.attendance': 'view', 'erp.exams': 'view', 'erp.fees': 'view', 'lms.catalogue': 'view', 'lms.circulation': 'view' }),
  },
  {
    id: 'librarian', name: 'Librarian',
    desc: 'Runs the library: catalogue, members, issue and return.',
    scope: 'All records', login: { web: false, erp: false, lms: true }, approver: false, needsApproval: false,
    perms: P({ notices: 'view', 'lms.catalogue': 'manage', 'lms.members': 'manage', 'lms.circulation': 'manage', 'lms.reports': 'view' }),
  },
  {
    id: 'warden', name: 'Hostel warden',
    desc: 'Manages hostels, rooms, mess menu and hostel notices.',
    scope: 'All records', login: { web: true, erp: true, lms: false }, approver: false, needsApproval: true,
    perms: P({ hostels: 'manage', notices: 'view', 'erp.students': 'view' }),
  },
  {
    id: 'editor', name: 'Content editor',
    desc: 'Edits website pages, gallery and documents. Changes wait for approval when required.',
    scope: 'All records', login: { web: true, erp: false, lms: false }, approver: false, needsApproval: true,
    perms: P({ pages: 'manage', gallery: 'manage', documents: 'manage', notices: 'manage', departments: 'view' }),
  },
];

const DEFAULT_USERS: StaffUser[] = [
  { id: 1, name: 'College Admin', user: 'admin', email: '', role: 'admin', active: true, last: 'Today' },
  { id: 2, name: 'Sample - Principal', user: 'principal', email: '', role: 'principal', active: true, last: 'Never' },
  { id: 3, name: 'Sample - Accounts', user: 'accounts', email: '', role: 'accountant', active: true, last: 'Never' },
  { id: 4, name: 'Sample - Faculty 1', user: 'faculty1', email: '', role: 'staff', active: true, last: 'Never' },
  { id: 5, name: 'Sample - Librarian', user: 'librarian', email: '', role: 'librarian', active: false, last: 'Never' },
];

export function useCollegeRbacStore(tenantSlug: string) {
  const storageKey = `college_rbac_${tenantSlug || 'our-college'}`;
  const [roles, setRoles] = useState<RoleDef[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed?.roles) ? parsed.roles : DEFAULT_ROLES;
    } catch {
      return DEFAULT_ROLES;
    }
  });
  const [users, setUsers] = useState<StaffUser[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed?.users) ? parsed.users : DEFAULT_USERS;
    } catch {
      return DEFAULT_USERS;
    }
  });
  const [log, setLog] = useState<ActivityEntry[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed?.log) ? parsed.log : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ roles, users, log: log.slice(0, 50) }));
    } catch {}
  }, [storageKey, roles, users, log]);

  const addLog = (t: string) => {
    const at = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setLog((prev) => [{ t, at }, ...prev]);
  };

  return { roles, setRoles, users, setUsers, log, addLog };
}

function levelName(a: [number, number, number, number]): [string, string] {
  const s = a.join('');
  if (s === '0000') return ['—', ''];
  if (s === '1000') return ['View', 'v'];
  if (s === '1110') return ['Add & edit', 'e'];
  if (s === '1111') return ['Full', 'f'];
  return ['Custom', 'e'];
}

export function CollegeAdminDashboard({
  isSuperuser,
  allowedResources,
  actionPerms,
  stats,
  roles,
  users,
  maxUsers = 40,
  requireApproval = false,
}: {
  isSuperuser: boolean;
  allowedResources: string[] | null;
  actionPerms: Record<string, ActionPerm> | null;
  stats: Record<string, any>;
  roles: RoleDef[];
  users: StaffUser[];
  maxUsers?: number;
  requireApproval?: boolean;
}) {
  function ceiling(k: string): [number, number, number, number] {
    const def = PERMS.find((p) => p.k === k);
    const modKey = def?.m || k;
    if (isSuperuser) return [1, 1, 1, 1];
    if (allowedResources && !allowedResources.includes(modKey)) return [0, 0, 0, 0];
    const act = actionPerms?.[modKey];
    if (!act) return allowedResources?.includes(modKey) ? [1, 1, 1, 0] : [0, 0, 0, 0];
    return [act.read ? 1 : 0, act.create ? 1 : 0, act.edit ? 1 : 0, act.delete ? 1 : 0];
  }

  const activeUsers = users.filter((u) => u.active).length;
  const usedPct = Math.min(100, Math.round((activeUsers / Math.max(1, maxUsers)) * 100));
  const enabledModCount = new Set(PERMS.filter((p) => ceiling(p.k)[0] === 1).map((p) => p.m || p.k)).size;

  return (
    <>
      <div className="ca-stats">
        <div className="ca-stat"><span>Staff accounts</span><strong>{activeUsers} / {maxUsers}</strong></div>
        <div className="ca-stat"><span>Roles</span><strong>{roles.length}</strong></div>
        <div className="ca-stat"><span>Features enabled</span><strong>{enabledModCount}</strong></div>
        {ceiling('contact-messages')[0] === 1 && (
          <div className="ca-stat"><span>Unread messages</span><strong>{stats.unread_messages ?? 0}</strong></div>
        )}
      </div>
      <div className="ca-grid2">
        <div className="ca-card ca-pad">
          <h2 style={{ fontSize: 17 }}>What this college can use</h2>
          <p className="ca-sub">Set by the platform administrator. Roles below can never go beyond this.</p>
          <div className="tw" style={{ marginTop: 10 }}>
            <table className="ca-mx">
              <thead><tr><th>Feature</th><th>Level</th></tr></thead>
              <tbody>
                {GROUPS.map((gr) => (
                  <>
                    <tr className="gr" key={`gr-${gr}`}><td colSpan={2}>{gr.toUpperCase()}</td></tr>
                    {PERMS.filter((p) => p.g === gr).map((p) => {
                      const [t, cls] = levelName(ceiling(p.k));
                      return (
                        <tr key={p.k}>
                          <td>{p.n}</td>
                          <td><span className={`ca-cell ${cls}`}>{t === '—' ? 'Not enabled' : t}</span></td>
                        </tr>
                      );
                    })}
                  </>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
          <div className="ca-card ca-pad">
            <h2 style={{ fontSize: 17 }}>Staff accounts</h2>
            <p className="ca-sub">{activeUsers} of {maxUsers} used</p>
            <div className="ca-bar"><i style={{ width: `${usedPct}%` }} /></div>
            {usedPct >= 80 && (
              <div className="ca-note" style={{ margin: '12px 0 0' }}>Almost at your limit. Ask the platform administrator to raise it.</div>
            )}
          </div>
          <div className="ca-card ca-pad">
            <h2 style={{ fontSize: 17 }}>Publishing</h2>
            <p className="ca-sub">
              {requireApproval
                ? 'Edits by roles marked "needs approval" wait for the Principal (or you) before going live.'
                : 'Edits go live as soon as they are saved.'}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

export function CollegeAdminPeople({
  isSuperuser,
  allowedResources,
  actionPerms,
  roles,
  setRoles,
  users,
  setUsers,
  addLog,
  maxUsers = 40,
  requireApproval = false,
}: {
  isSuperuser: boolean;
  allowedResources: string[] | null;
  actionPerms: Record<string, ActionPerm> | null;
  roles: RoleDef[];
  setRoles: React.Dispatch<React.SetStateAction<RoleDef[]>>;
  users: StaffUser[];
  setUsers: React.Dispatch<React.SetStateAction<StaffUser[]>>;
  addLog: (t: string) => void;
  maxUsers?: number;
  requireApproval?: boolean;
}) {
  const [tab, setTab] = useState<'users' | 'roles' | 'compare'>('users');
  const [roleSel, setRoleSel] = useState(roles[0]?.id || 'principal');
  const [draft, setDraft] = useState<RoleDef | null>(null);
  const [userModal, setUserModal] = useState<{ open: boolean; edit?: StaffUser }>({ open: false });
  const [uForm, setUForm] = useState({ name: '', user: '', email: '', role: 'staff', pass: '', force: true });
  const [uErr, setUErr] = useState('');
  const [newRoleOpen, setNewRoleOpen] = useState(false);
  const [rForm, setRForm] = useState({ name: '', copy: '' });
  const [rErr, setRErr] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const toast = (m: string) => {
    setToastMsg(m);
    setTimeout(() => setToastMsg((prev) => (prev === m ? '' : prev)), 2500);
  };

  function ceiling(k: string): [number, number, number, number] {
    const def = PERMS.find((p) => p.k === k);
    const modKey = def?.m || k;
    if (isSuperuser) return [1, 1, 1, 1];
    if (allowedResources && !allowedResources.includes(modKey)) return [0, 0, 0, 0];
    const act = actionPerms?.[modKey];
    if (!act) return allowedResources?.includes(modKey) ? [1, 1, 1, 0] : [0, 0, 0, 0];
    return [act.read ? 1 : 0, act.create ? 1 : 0, act.edit ? 1 : 0, act.delete ? 1 : 0];
  }

  function effective(roleId: string, k: string): [number, number, number, number] {
    const c = ceiling(k);
    if (roleId === 'admin') return c;
    const r = roles.find((x) => x.id === roleId);
    const p = r?.perms[k] || [0, 0, 0, 0];
    return p.map((v, i) => (v && c[i] ? 1 : 0)) as [number, number, number, number];
  }

  const activeUsers = users.filter((u) => u.active).length;
  const full = activeUsers >= maxUsers;
  const roleLabel = (id: string) => (id === 'admin' ? 'College admin' : roles.find((r) => r.id === id)?.name || 'Unknown');
  const userCount = (rid: string) => users.filter((u) => u.role === rid).length;

  const activeRole = draft || roles.find((r) => r.id === roleSel) || roles[0];
  const ensureDraft = () => (draft ? { ...draft } : JSON.parse(JSON.stringify(activeRole)) as RoleDef);

  function saveUser() {
    const name = uForm.name.trim();
    const email = uForm.email.trim();
    if (!name) { setUErr('Enter the full name.'); return; }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setUErr('Enter a valid email.'); return; }
    if (userModal.edit) {
      setUsers((prev) => prev.map((u) => (u.id === userModal.edit!.id ? { ...u, name, email, role: uForm.role } : u)));
      addLog(`Updated user ${userModal.edit.user} (${roleLabel(uForm.role)})`);
    } else {
      const uname = uForm.user.trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,30}$/.test(uname)) { setUErr('Username: 3-30 letters, numbers, dot, dash or underscore.'); return; }
      if (users.some((x) => x.user === uname)) { setUErr('This username is already taken.'); return; }
      if (uForm.pass.length < 8) { setUErr('Password must be at least 8 characters.'); return; }
      if (full) { setUErr('Account limit reached.'); return; }
      const nextId = Math.max(0, ...users.map((u) => u.id)) + 1;
      setUsers((prev) => [...prev, { id: nextId, name, user: uname, email, role: uForm.role, active: true, last: 'Never' }]);
      addLog(`Created user ${uname} as ${roleLabel(uForm.role)}`);
    }
    setUserModal({ open: false });
    toast('Saved');
  }

  return (
    <>
      <div className="ca-tabs">
        {([['users', 'Users'], ['roles', 'Roles & permissions'], ['compare', 'Compare roles']] as const).map(([k, l]) => (
          <button type="button" key={k} className={`ca-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'users' && (
        <>
          <div className="ca-info"><b>Students</b> are not added here. They are created from ERP admissions and receive the <b>Student</b> role automatically, so they only ever see their own records.</div>
          <div className="ca-card">
            <div className="ca-head">
              <div>
                <h2>Staff accounts</h2>
                <p className="ca-sub">{activeUsers} of {maxUsers} accounts in use</p>
              </div>
              <button
                type="button"
                className="ca-btn solid"
                disabled={full}
                onClick={() => {
                  setUErr('');
                  setUForm({ name: '', user: '', email: '', role: 'staff', pass: '', force: true });
                  setUserModal({ open: true });
                }}
              >
                + Add user
              </button>
            </div>
            <div className="tw">
              <table className="ca-mx" style={{ textAlign: 'left' }}>
                <thead>
                  <tr>
                    <th>Name</th><th>Username</th><th>Role</th><th>Status</th><th>Last sign-in</th><th style={{ width: 250 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td style={{ textAlign: 'left' }}><b>{u.name}</b>{u.email && <><br /><small style={{ color: 'var(--muted)' }}>{u.email}</small></>}</td>
                      <td style={{ textAlign: 'left' }}>{u.user}</td>
                      <td style={{ textAlign: 'left' }}><span className="ca-pill g">{roleLabel(u.role)}</span></td>
                      <td style={{ textAlign: 'left' }}><span className={`ca-pill ${u.active ? '' : 'w'}`}>{u.active ? 'Active' : 'Disabled'}</span></td>
                      <td style={{ textAlign: 'left' }}>{u.last}</td>
                      <td style={{ textAlign: 'left' }}>
                        {u.role === 'admin' ? (
                          <span style={{ color: 'var(--muted)', fontSize: 12 }}>Owner account</span>
                        ) : (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="ca-btn sm"
                              onClick={() => {
                                setUErr('');
                                setUForm({ name: u.name, user: u.user, email: u.email, role: u.role, pass: '', force: false });
                                setUserModal({ open: true, edit: u });
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="ca-btn sm"
                              onClick={() => {
                                addLog(`Password reset for ${u.user}`);
                                toast(`Reset link prepared for ${u.email || u.user}`);
                              }}
                            >
                              Reset password
                            </button>
                            <button
                              type="button"
                              className="ca-btn sm"
                              onClick={() => {
                                if (!u.active && full) { toast('Account limit reached'); return; }
                                setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, active: !x.active } : x)));
                                addLog(`${u.active ? 'Disabled' : 'Enabled'} ${u.user}`);
                              }}
                            >
                              {u.active ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              className="ca-btn sm danger"
                              onClick={() => {
                                if (confirm(`Delete ${u.user}? They will no longer be able to sign in.`)) {
                                  setUsers((prev) => prev.filter((x) => x.id !== u.id));
                                  addLog(`Deleted user ${u.user}`);
                                }
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'roles' && activeRole && (
        <div className="ca-rolegrid">
          <div className="ca-card ca-pad" style={{ padding: 10 }}>
            {roles.map((x) => (
              <button
                type="button"
                key={x.id}
                className={`ca-rl ${x.id === roleSel ? 'on' : ''}`}
                onClick={() => {
                  if (draft && !confirm('Discard unsaved changes to this role?')) return;
                  setDraft(null);
                  setRoleSel(x.id);
                }}
              >
                <b>{x.name} <span className="ca-pill g">{userCount(x.id)}</span></b>
                <small>{x.scope}</small>
              </button>
            ))}
            <button type="button" className="ca-btn" style={{ width: '100%', marginTop: 8 }} onClick={() => { setRErr(''); setRForm({ name: '', copy: '' }); setNewRoleOpen(true); }}>
              + New role
            </button>
          </div>
          <div className="ca-card">
            <div className="ca-head">
              <div>
                <h2>{activeRole.name} {draft && <span className="ca-pill w">Unsaved changes</span>}</h2>
                <p className="ca-sub">{activeRole.desc}</p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {activeRole.sys ? (
                  <button
                    type="button"
                    className="ca-btn sm"
                    onClick={() => {
                      const def = DEFAULT_ROLES.find((x) => x.id === roleSel);
                      if (!def) return;
                      setRoles((prev) => prev.map((x) => (x.id === roleSel ? JSON.parse(JSON.stringify(def)) : x)));
                      setDraft(null);
                      addLog(`Reset role ${def.name} to default`);
                      toast('Reset to default');
                    }}
                  >
                    Reset to default
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ca-btn sm danger"
                    onClick={() => {
                      const n = userCount(activeRole.id);
                      if (n) { toast(`Move the ${n} user(s) with this role to another role first`); return; }
                      if (confirm(`Delete the role "${activeRole.name}"?`)) {
                        setRoles((prev) => prev.filter((x) => x.id !== activeRole.id));
                        setRoleSel(roles[0].id);
                        setDraft(null);
                        addLog(`Deleted role ${activeRole.name}`);
                      }
                    }}
                  >
                    Delete role
                  </button>
                )}
                <button
                  type="button"
                  className="ca-btn solid"
                  disabled={!draft}
                  onClick={() => {
                    if (!draft || !draft.name.trim()) { toast('Role name is required'); return; }
                    setRoles((prev) => prev.map((x) => (x.id === draft.id ? draft : x)));
                    setDraft(null);
                    addLog(`Changed permissions of role ${draft.name} (${userCount(draft.id)} users affected)`);
                    toast('Role saved');
                  }}
                >
                  Save changes
                </button>
              </div>
            </div>
            <div className="ca-pad">
              <div className="ca-two">
                <label className="ca-f">
                  Role name
                  <input value={activeRole.name} onChange={(e) => { const d = ensureDraft(); d.name = e.target.value; setDraft(d); }} />
                </label>
                <label className="ca-f">
                  Which records can they see
                  <select value={activeRole.scope} onChange={(e) => { const d = ensureDraft(); d.scope = e.target.value; setDraft(d); }}>
                    {['All records', 'Own department', 'Own records only'].map((o) => <option key={o}>{o}</option>)}
                  </select>
                </label>
              </div>
              <label className="ca-f">
                Description
                <input value={activeRole.desc} onChange={(e) => { const d = ensureDraft(); d.desc = e.target.value; setDraft(d); }} />
              </label>

              <b style={{ color: 'var(--m)', fontSize: 13 }}>Can sign in to</b>
              <div className="ca-chk">
                {([['web', 'Website admin'], ['erp', 'ERP portal'], ['lms', 'Library LMS']] as const).map(([k, l]) => {
                  const off = (k === 'erp' && !ceiling('erp.students')[0]) || (k === 'lms' && !ceiling('lms.catalogue')[0]);
                  return (
                    <label key={k} style={off ? { opacity: 0.4 } : undefined}>
                      <input
                        type="checkbox"
                        checked={Boolean(activeRole.login[k]) && !off}
                        disabled={off}
                        onChange={(e) => { const d = ensureDraft(); d.login[k] = e.target.checked; setDraft(d); }}
                      />
                      {l}{off ? ' (not enabled)' : ''}
                    </label>
                  );
                })}
              </div>

              <b style={{ color: 'var(--m)', fontSize: 13 }}>Publishing</b>
              <div className="ca-chk">
                <label>
                  <input type="checkbox" checked={activeRole.approver} onChange={(e) => { const d = ensureDraft(); d.approver = e.target.checked; setDraft(d); }} />
                  Can approve edits made by others
                </label>
                <label>
                  <input type="checkbox" checked={activeRole.needsApproval} onChange={(e) => { const d = ensureDraft(); d.needsApproval = e.target.checked; setDraft(d); }} />
                  Edits need approval first{requireApproval ? '' : ' (approval is off for this college)'}
                </label>
              </div>

              <div className="tw">
                <table className="ca-mx">
                  <thead><tr><th>What they can do</th>{ACT.map((a) => <th key={a}>{a}</th>)}</tr></thead>
                  <tbody>
                    {GROUPS.map((gr) => {
                      const rows = PERMS.filter((p) => p.g === gr);
                      const gOn = rows.some((p) => ceiling(p.k)[0]);
                      return (
                        <>
                          <tr className="gr" key={`rgr-${gr}`}><td colSpan={5}>{gr.toUpperCase()}{gOn ? '' : ' — not enabled for this college'}</td></tr>
                          {gOn && rows.map((p) => {
                            const c = ceiling(p.k);
                            const a = activeRole.perms[p.k] || [0, 0, 0, 0];
                            return (
                              <tr key={p.k}>
                                <td>{p.n}</td>
                                {ACT.map((_, i) => {
                                  const dis = !c[i];
                                  return (
                                    <td key={i} className={dis ? 'lockc' : ''}>
                                      <input
                                        type="checkbox"
                                        checked={Boolean(a[i]) && !dis}
                                        disabled={dis}
                                        title={dis ? 'Not allowed by the platform administrator' : undefined}
                                        onChange={(e) => {
                                          const d = ensureDraft();
                                          const nextA = [...(d.perms[p.k] || [0, 0, 0, 0])] as [number, number, number, number];
                                          nextA[i] = e.target.checked ? 1 : 0;
                                          if (i > 0 && e.target.checked) nextA[0] = 1;
                                          if (i === 0 && !e.target.checked) nextA.fill(0);
                                          d.perms[p.k] = nextA;
                                          setDraft(d);
                                        }}
                                      />
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="ca-sub" style={{ marginTop: 10 }}>Greyed boxes are not allowed for this college by the platform administrator. Create, Edit and Delete include Read.</p>
            </div>
          </div>
        </div>
      )}

      {tab === 'compare' && (
        <div className="ca-card">
          <div className="ca-head">
            <div>
              <h2>Compare roles</h2>
              <p className="ca-sub">The access each role really has, after the platform limits are applied.</p>
            </div>
          </div>
          <div className="tw">
            <table className="ca-mx">
              <thead><tr><th>Feature</th>{roles.map((r) => <th key={r.id} style={{ width: 96 }}>{r.name}</th>)}</tr></thead>
              <tbody>
                {GROUPS.map((gr) => {
                  const rows = PERMS.filter((p) => p.g === gr && ceiling(p.k)[0]);
                  if (!rows.length) return null;
                  return (
                    <>
                      <tr className="gr" key={`cgr-${gr}`}><td colSpan={roles.length + 1}>{gr.toUpperCase()}</td></tr>
                      {rows.map((p) => (
                        <tr key={p.k}>
                          <td>{p.n}</td>
                          {roles.map((r) => {
                            const [t, cls] = levelName(effective(r.id, p.k));
                            return <td key={r.id}><span className={`ca-cell ${cls}`}>{t}</span></td>;
                          })}
                        </tr>
                      ))}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {userModal.open && (
        <div className="ca-modalbg" onMouseDown={(e) => { if (e.target === e.currentTarget) setUserModal({ open: false }); }}>
          <div className="ca-modal">
            <h2>{userModal.edit ? 'Edit user' : 'Add user'}</h2>
            <div className="ca-two">
              <label className="ca-f">Full name *<input value={uForm.name} onChange={(e) => setUForm({ ...uForm, name: e.target.value })} /></label>
              <label className="ca-f">Username *<input value={uForm.user} disabled={Boolean(userModal.edit)} onChange={(e) => setUForm({ ...uForm, user: e.target.value })} /></label>
            </div>
            <div className="ca-two">
              <label className="ca-f">Email<input type="email" value={uForm.email} onChange={(e) => setUForm({ ...uForm, email: e.target.value })} /></label>
              <label className="ca-f">
                Role *
                <select value={uForm.role} onChange={(e) => setUForm({ ...uForm, role: e.target.value })}>
                  {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
            </div>
            {!userModal.edit && (
              <>
                <label className="ca-f">Temporary password *<input type="password" placeholder="At least 8 characters" value={uForm.pass} onChange={(e) => setUForm({ ...uForm, pass: e.target.value })} /></label>
                <div className="ca-chk">
                  <label><input type="checkbox" checked={uForm.force} onChange={(e) => setUForm({ ...uForm, force: e.target.checked })} /> Ask for a new password at first sign-in</label>
                </div>
              </>
            )}
            {uErr && <div style={{ color: 'var(--bad)', fontSize: 12, marginBottom: 8 }}>{uErr}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button type="button" className="ca-btn" onClick={() => setUserModal({ open: false })}>Cancel</button>
              <button type="button" className="ca-btn solid" onClick={saveUser}>{userModal.edit ? 'Save' : 'Create user'}</button>
            </div>
          </div>
        </div>
      )}

      {newRoleOpen && (
        <div className="ca-modalbg" onMouseDown={(e) => { if (e.target === e.currentTarget) setNewRoleOpen(false); }}>
          <div className="ca-modal">
            <h2>New role</h2>
            <label className="ca-f">Role name *<input placeholder="e.g. Exam controller" value={rForm.name} onChange={(e) => setRForm({ ...rForm, name: e.target.value })} /></label>
            <label className="ca-f">
              Start from
              <select value={rForm.copy} onChange={(e) => setRForm({ ...rForm, copy: e.target.value })}>
                <option value="">Empty (no access)</option>
                {roles.map((r) => <option key={r.id} value={r.id}>Copy of {r.name}</option>)}
              </select>
            </label>
            {rErr && <div style={{ color: 'var(--bad)', fontSize: 12, marginBottom: 8 }}>{rErr}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button type="button" className="ca-btn" onClick={() => setNewRoleOpen(false)}>Cancel</button>
              <button
                type="button"
                className="ca-btn solid"
                onClick={() => {
                  const name = rForm.name.trim();
                  if (!name) { setRErr('Enter a role name.'); return; }
                  if (roles.some((r) => r.name.toLowerCase() === name.toLowerCase())) { setRErr('A role with this name exists.'); return; }
                  const src = roles.find((r) => r.id === rForm.copy);
                  const base: Omit<RoleDef, 'id' | 'name' | 'sys'> = src
                    ? JSON.parse(JSON.stringify({ desc: src.desc, scope: src.scope, login: src.login, approver: src.approver, needsApproval: src.needsApproval, perms: src.perms }))
                    : { desc: 'Custom role', scope: 'All records', login: { web: false, erp: false, lms: false }, approver: false, needsApproval: true, perms: {} };
                  const id = `r${Date.now()}`;
                  setRoles((prev) => [...prev, { ...base, id, name, sys: false }]);
                  setRoleSel(id);
                  setDraft(null);
                  addLog(`Created role ${name}`);
                  setNewRoleOpen(false);
                }}
              >
                Create role
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div style={{ position: 'fixed', bottom: 18, left: '50%', transform: 'translateX(-50%)', background: 'var(--m)', color: '#fff', padding: '10px 16px', borderRadius: 10, zIndex: 50 }}>
          {toastMsg}
        </div>
      )}
    </>
  );
}

export function CollegeAdminActivity({ log }: { log: ActivityEntry[] }) {
  return (
    <div className="ca-card">
      <div className="ca-head">
        <div>
          <h2>Activity log</h2>
          <p className="ca-sub">Changes to users and roles made in this session.</p>
        </div>
      </div>
      {log.length ? (
        <div className="tw">
          <table className="ca-mx">
            <tbody>
              {log.map((l, idx) => (
                <tr key={idx}>
                  <td style={{ width: 90, color: 'var(--muted)' }}>{l.at}</td>
                  <td style={{ textAlign: 'left' }}>{l.t}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ padding: '36px 18px', textAlign: 'center', color: 'var(--muted)' }}>Nothing yet. Add a user or change a role and it will show here.</div>
      )}
    </div>
  );
}
