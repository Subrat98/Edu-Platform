import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Settings, ShieldCheck, User, X } from 'lucide-react';

type Props = {
  name: string;
  role: string;
  onLogout: () => void;
};

export default function AdminProfileMenu({ name, role, onLogout }: Props) {
  const [open, setOpen] = useState(false);
  const [modal, setModal] = useState<'profile' | 'settings' | null>(null);
  const [savedMsg, setSavedMsg] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  const [firstName, setFirstName] = useState(() => name.split(' ')[0] || name);
  const [lastName, setLastName] = useState(() => name.split(' ').slice(1).join(' ') || '');
  const [email, setEmail] = useState('admin@ourcollege.ac.in');
  const [bio, setBio] = useState('Managing college administration and academic operations.');
  const [location, setLocation] = useState('Cuttack, Odisha');
  const [language, setLanguage] = useState('English');
  const [notif, setNotif] = useState({ email: true, push: true, digest: false });
  const [pwd, setPwd] = useState({ current: '', next: '', confirm: '' });

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const displayName = `${firstName} ${lastName}`.trim() || name;
  const initials = (displayName || 'AD')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="admin-secondary"
        style={{ padding: '6px 10px', gap: 8, borderRadius: 10 }}
        aria-expanded={open}
      >
        <span
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            background: 'linear-gradient(135deg, #6366f1, #14b8a6)',
            color: '#fff',
            display: 'grid',
            placeItems: 'center',
            fontSize: 11,
            fontWeight: 800,
          }}
        >
          {initials}
        </span>
        <span style={{ textAlign: 'left', lineHeight: 1.15 }}>
          <span style={{ display: 'block', fontSize: 12, fontWeight: 700 }}>{displayName}</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, opacity: 0.75 }}>
            <ShieldCheck size={11} /> {role}
          </span>
        </span>
        <ChevronDown size={14} style={{ opacity: 0.7 }} />
      </button>

      {open && (
        <div
          className="data-card"
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 6px)',
            minWidth: 180,
            padding: '8px',
            zIndex: 60,
            boxShadow: '0 12px 32px rgba(0,0,0,0.22)',
          }}
        >
          <div style={{ padding: '6px 8px 8px', borderBottom: '1px solid rgba(148,163,184,0.2)', marginBottom: 4 }}>
            <div style={{ fontSize: 12, fontWeight: 700 }}>{displayName}</div>
            <div style={{ fontSize: 11, opacity: 0.7 }}>{email}</div>
          </div>
          <button
            type="button"
            onClick={() => { setOpen(false); setSavedMsg(''); setModal('profile'); }}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '8px',
              border: 0, borderRadius: 6, background: 'transparent', color: 'inherit',
              fontSize: 12, fontWeight: 500, cursor: 'pointer',
            }}
          >
            <User size={14} /> My Profile
          </button>
          <button
            type="button"
            onClick={() => { setOpen(false); setSavedMsg(''); setModal('settings'); }}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '8px',
              border: 0, borderRadius: 6, background: 'transparent', color: 'inherit',
              fontSize: 12, fontWeight: 500, cursor: 'pointer', marginBottom: 4,
            }}
          >
            <Settings size={14} /> Account Settings
          </button>
          <button
            type="button"
            onClick={() => { setOpen(false); onLogout(); }}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '8px',
              border: 0, borderRadius: 6, background: 'transparent', color: '#ef4444',
              fontSize: 12, fontWeight: 600, cursor: 'pointer',
            }}
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      )}

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="edit-modal" style={{ maxWidth: 820, width: '95%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">
              <div>
                <span className="eyebrow">USER · {modal === 'profile' ? 'PROFILE' : 'SETTINGS'}</span>
                <h2>{modal === 'profile' ? 'User Profile' : 'User Settings'}</h2>
              </div>
              <button type="button" className="admin-icon" onClick={() => setModal(null)} aria-label="Close"><X size={16} /></button>
            </div>

            {savedMsg && (
              <div style={{ marginTop: 12, padding: '8px 12px', borderRadius: 8, background: 'rgba(16,185,129,0.15)', color: '#10b981', fontSize: 12, fontWeight: 600 }}>
                {savedMsg}
              </div>
            )}

            {modal === 'profile' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 18, paddingTop: 16 }}>
                <div className="data-card" style={{ padding: 20, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'rgba(99,102,241,0.18)', color: '#6366f1', display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 800 }}>
                    {initials}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{displayName}</div>
                  <div className="muted">{email}</div>
                  <div className="muted">{role}</div>
                  <button type="button" className="admin-secondary" style={{ width: '100%', marginTop: 8 }} onClick={() => setSavedMsg('Avatar synced with profile initials.')}>
                    Change Avatar
                  </button>
                </div>

                <form
                  className="data-card"
                  style={{ padding: 20, display: 'grid', gap: 10 }}
                  onSubmit={(e) => { e.preventDefault(); setSavedMsg('Profile changes saved.'); }}
                >
                  <strong style={{ fontSize: 14 }}>Bio &amp; Info</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <label style={{ marginTop: 0 }}>First Name<input className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} /></label>
                    <label style={{ marginTop: 0 }}>Last Name<input className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} /></label>
                  </div>
                  <label style={{ marginTop: 0 }}>Email<input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
                  <label style={{ marginTop: 0 }}>Bio<input className="input" value={bio} onChange={(e) => setBio(e.target.value)} /></label>
                  <label style={{ marginTop: 0 }}>Location<input className="input" value={location} onChange={(e) => setLocation(e.target.value)} /></label>
                  <div><button type="submit" className="admin-primary">Save Changes</button></div>
                </form>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 16, paddingTop: 16 }}>
                <form className="data-card" style={{ padding: 18, display: 'grid', gap: 10 }} onSubmit={(e) => { e.preventDefault(); setSavedMsg('General settings updated.'); }}>
                  <strong style={{ fontSize: 14 }}>General</strong>
                  <label style={{ marginTop: 0 }}>Display Name<input className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} /></label>
                  <label style={{ marginTop: 0 }}>Email<input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
                  <label style={{ marginTop: 0 }}>Language<input className="input" value={language} onChange={(e) => setLanguage(e.target.value)} /></label>
                  <div><button type="submit" className="admin-primary">Update Profile</button></div>
                </form>

                <div className="data-card" style={{ padding: 18, display: 'grid', gap: 10 }}>
                  <strong style={{ fontSize: 14 }}>Notifications</strong>
                  {[
                    ['email', 'Email notifications'],
                    ['push', 'Push notifications'],
                    ['digest', 'Weekly digest'],
                  ].map(([k, label]) => {
                    const key = k as keyof typeof notif;
                    return (
                      <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                        <span>{label}</span>
                        <button type="button" className="admin-secondary" style={{ padding: '4px 10px' }} onClick={() => setNotif({ ...notif, [key]: !notif[key] })}>
                          {notif[key] ? 'Enabled' : 'Disabled'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <form
                  className="data-card"
                  style={{ padding: 18, display: 'grid', gap: 10 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!pwd.next || pwd.next !== pwd.confirm) { setSavedMsg('New passwords do not match.'); return; }
                    setPwd({ current: '', next: '', confirm: '' });
                    setSavedMsg('Password updated.');
                  }}
                >
                  <strong style={{ fontSize: 14 }}>Security</strong>
                  <label style={{ marginTop: 0 }}>Current Password<input className="input" type="password" value={pwd.current} onChange={(e) => setPwd({ ...pwd, current: e.target.value })} /></label>
                  <label style={{ marginTop: 0 }}>New Password<input className="input" type="password" value={pwd.next} onChange={(e) => setPwd({ ...pwd, next: e.target.value })} /></label>
                  <label style={{ marginTop: 0 }}>Confirm Password<input className="input" type="password" value={pwd.confirm} onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })} /></label>
                  <div><button type="submit" className="admin-primary">Change Password</button></div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
