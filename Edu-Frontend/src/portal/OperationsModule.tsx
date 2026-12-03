import { useEffect, useState } from 'react';
import { Briefcase, Building2, CalendarCheck, ClipboardCheck, Plus, RefreshCw } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

type Props = {
  user: { id: number; username: string; full_name: string; role: string };
  headers: Record<string, string>;
  permissions: Record<string, string>;
  subjects: any[];
  users: any[];
};

export default function OperationsModule({ user, headers, permissions, subjects, users }: Props) {
  const [subTab, setSubTab] = useState<'attendance' | 'leave' | 'hostel' | 'placement'>(
    user.role === 'hostel_warden' ? 'hostel' : user.role === 'placement_officer' ? 'placement' : 'attendance'
  );
  const [attendance, setAttendance] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [hostels, setHostels] = useState<any[]>([]);
  const [drives, setDrives] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const isStudent = user.role === 'student';
  const canMarkAttendance = ['F', 'E'].includes(permissions.student_attendance || '-');
  const canReviewLeave = ['super_admin', 'college_admin'].includes(user.role);
  const canManageHostel = ['F', 'E'].includes(permissions.hostel_rooms || '-');
  const canManagePlacement = ['F', 'E'].includes(permissions.placement || '-');

  const [attForm, setAttForm] = useState({ student: '', subject: subjects[0]?.id || '', date: '2026-12-03', status: 'present' });
  const [leaveForm, setLeaveForm] = useState({ leave_type: 'Casual Leave', start_date: '2026-12-05', end_date: '2026-12-06', reason: '' });
  const [hostelForm, setHostelForm] = useState({ student: '', hostel_name: 'Kaveri Hostel', room_number: 'A-101', bed_number: 'B1', monthly_fee: 4500 });
  const [driveForm, setDriveForm] = useState({ company_name: '', role_title: '', package_lpa: '6.5 LPA', drive_date: '2026-12-20', eligibility: 'CGPA >= 6.5' });

  async function loadAll() {
    const sq = isStudent ? `?student=${user.id}` : '';
    const lq = !canReviewLeave && !isStudent ? `?staff=${user.id}` : '';
    const [aRes, lRes, hRes, dRes] = await Promise.all([
      fetch(`${API}/erp/attendance/${sq}`, { headers }),
      fetch(`${API}/erp/staff-leaves/${lq}`, { headers }),
      fetch(`${API}/erp/hostel-allocations/${sq}`, { headers }),
      fetch(`${API}/erp/placement-drives/`, { headers }),
    ]);
    if (aRes.ok) setAttendance(await aRes.json());
    if (lRes.ok) setLeaves(await lRes.json());
    if (hRes.ok) setHostels(await hRes.json());
    if (dRes.ok) setDrives(await dRes.json());
  }

  useEffect(() => {
    loadAll();
  }, [user.id]);

  async function markAttendance(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/erp/attendance/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...attForm, marked_by: user.username }),
    });
    if (res.ok) { setMsg('Attendance marked.'); loadAll(); }
    else setMsg('Attendance already marked for this student/subject/date.');
  }

  async function submitLeave(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/erp/staff-leaves/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...leaveForm, staff: user.id }),
    });
    if (res.ok) { setMsg('Leave request submitted.'); setLeaveForm({ ...leaveForm, reason: '' }); loadAll(); }
  }

  async function reviewLeave(id: number, statusVal: 'approved' | 'rejected') {
    const res = await fetch(`${API}/erp/staff-leaves/${id}/review/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ status: statusVal, actor_username: user.username, actor_role: user.role }),
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.detail || 'Action blocked.'); return; }
    setMsg(`Leave ${statusVal}.`);
    loadAll();
  }

  async function allocateHostel(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/erp/hostel-allocations/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...hostelForm, allocated_by: user.username }),
    });
    if (res.ok) { setMsg('Hostel room allocated.'); loadAll(); }
  }

  async function createDrive(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/erp/placement-drives/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...driveForm, created_by: user.username }),
    });
    if (res.ok) { setMsg('Placement drive created.'); setDriveForm({ ...driveForm, company_name: '', role_title: '' }); loadAll(); }
  }

  async function applyDrive(id: number) {
    const res = await fetch(`${API}/erp/placement-drives/${id}/apply/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ student_id: user.id }),
    });
    if (res.ok) { setMsg('Applied to placement drive.'); loadAll(); }
  }

  const students = users.filter((u) => u.role === 'student');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className={`btn ${subTab === 'attendance' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('attendance')}>
            <CalendarCheck size={15} /> Attendance
          </button>
          {!isStudent && (
            <button type="button" className={`btn ${subTab === 'leave' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('leave')}>
              <ClipboardCheck size={15} /> Staff Leave
            </button>
          )}
          <button type="button" className={`btn ${subTab === 'hostel' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('hostel')}>
            <Building2 size={15} /> Hostel
          </button>
          <button type="button" className={`btn ${subTab === 'placement' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('placement')}>
            <Briefcase size={15} /> Placement
          </button>
        </div>
        <button type="button" className="btn btn-ghost" onClick={loadAll}><RefreshCw size={15} /> Refresh</button>
      </div>

      {msg && <div style={{ padding: '0.6rem 0.9rem', background: '#eff6ff', color: '#1d4ed8', borderRadius: 8, fontSize: '0.9rem' }}>{msg}</div>}

      {subTab === 'attendance' && (
        <div className="admin-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ marginTop: 0 }}>Student Attendance</h3>
          {canMarkAttendance && (
            <form onSubmit={markAttendance} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
              <select className="input" value={attForm.student} onChange={(e) => setAttForm({ ...attForm, student: e.target.value })} required>
                <option value="">Select Student</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.username})</option>)}
              </select>
              <select className="input" value={attForm.subject} onChange={(e) => setAttForm({ ...attForm, subject: Number(e.target.value) })} required>
                <option value="">Select Subject</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}
              </select>
              <input className="input" type="date" value={attForm.date} onChange={(e) => setAttForm({ ...attForm, date: e.target.value })} required />
              <select className="input" value={attForm.status} onChange={(e) => setAttForm({ ...attForm, status: e.target.value })}>
                <option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option>
              </select>
              <button type="submit" className="btn btn-primary">Mark Attendance</button>
            </form>
          )}
          <table className="admin-table">
            <thead><tr><th>Date</th><th>Student</th><th>Subject</th><th>Status</th><th>Marked By</th></tr></thead>
            <tbody>
              {attendance.map((a) => (
                <tr key={a.id}><td>{a.date}</td><td>{a.student_name}</td><td>{a.subject_code}</td><td><span className="badge">{a.status}</span></td><td>{a.marked_by}</td></tr>
              ))}
              {attendance.length === 0 && <tr><td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>No attendance records.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'leave' && !isStudent && (
        <div className="admin-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ marginTop: 0 }}>Staff Leave Requests (No Self-Approval)</h3>
          <form onSubmit={submitLeave} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
            <input className="input" placeholder="Leave Type" value={leaveForm.leave_type} onChange={(e) => setLeaveForm({ ...leaveForm, leave_type: e.target.value })} required />
            <input className="input" type="date" value={leaveForm.start_date} onChange={(e) => setLeaveForm({ ...leaveForm, start_date: e.target.value })} required />
            <input className="input" type="date" value={leaveForm.end_date} onChange={(e) => setLeaveForm({ ...leaveForm, end_date: e.target.value })} required />
            <input className="input" placeholder="Reason" value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Apply Leave</button>
          </form>
          <table className="admin-table">
            <thead><tr><th>Staff</th><th>Type</th><th>Dates</th><th>Reason</th><th>Status</th>{canReviewLeave && <th>Action</th>}</tr></thead>
            <tbody>
              {leaves.map((l) => (
                <tr key={l.id}>
                  <td>{l.staff_name} ({l.staff_role})</td>
                  <td>{l.leave_type}</td>
                  <td>{l.start_date} → {l.end_date}</td>
                  <td>{l.reason}</td>
                  <td><span className="badge">{l.status}</span></td>
                  {canReviewLeave && (
                    <td style={{ display: 'flex', gap: '0.4rem' }}>
                      {l.status === 'pending' && l.staff_username !== user.username && (
                        <>
                          <button type="button" className="btn btn-primary" onClick={() => reviewLeave(l.id, 'approved')}>Approve</button>
                          <button type="button" className="btn btn-ghost" onClick={() => reviewLeave(l.id, 'rejected')}>Reject</button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {leaves.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>No leave requests.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'hostel' && (
        <div className="admin-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ marginTop: 0 }}>Hostel Room Allocations</h3>
          {canManageHostel && (
            <form onSubmit={allocateHostel} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
              <select className="input" value={hostelForm.student} onChange={(e) => setHostelForm({ ...hostelForm, student: e.target.value })} required>
                <option value="">Select Student</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.username})</option>)}
              </select>
              <input className="input" placeholder="Hostel Name" value={hostelForm.hostel_name} onChange={(e) => setHostelForm({ ...hostelForm, hostel_name: e.target.value })} required />
              <input className="input" placeholder="Room #" value={hostelForm.room_number} onChange={(e) => setHostelForm({ ...hostelForm, room_number: e.target.value })} required />
              <input className="input" type="number" placeholder="Monthly Fee" value={hostelForm.monthly_fee} onChange={(e) => setHostelForm({ ...hostelForm, monthly_fee: Number(e.target.value) })} required />
              <button type="submit" className="btn btn-primary"><Plus size={15} /> Allocate</button>
            </form>
          )}
          <table className="admin-table">
            <thead><tr><th>Student</th><th>Hostel</th><th>Room</th><th>Monthly Fee</th><th>Status</th></tr></thead>
            <tbody>
              {hostels.map((h) => (
                <tr key={h.id}><td>{h.student_name}</td><td>{h.hostel_name}</td><td>{h.room_number}</td><td>₹{h.monthly_fee}</td><td><span className="badge">{h.status}</span></td></tr>
              ))}
              {hostels.length === 0 && <tr><td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>No hostel allocations.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'placement' && (
        <div className="admin-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ marginTop: 0 }}>Placement Drives</h3>
          {canManagePlacement && (
            <form onSubmit={createDrive} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
              <input className="input" placeholder="Company" value={driveForm.company_name} onChange={(e) => setDriveForm({ ...driveForm, company_name: e.target.value })} required />
              <input className="input" placeholder="Role" value={driveForm.role_title} onChange={(e) => setDriveForm({ ...driveForm, role_title: e.target.value })} required />
              <input className="input" placeholder="Package" value={driveForm.package_lpa} onChange={(e) => setDriveForm({ ...driveForm, package_lpa: e.target.value })} />
              <input className="input" type="date" value={driveForm.drive_date} onChange={(e) => setDriveForm({ ...driveForm, drive_date: e.target.value })} required />
              <button type="submit" className="btn btn-primary"><Plus size={15} /> Add Drive</button>
            </form>
          )}
          <table className="admin-table">
            <thead><tr><th>Company</th><th>Role</th><th>Package</th><th>Date</th><th>Applicants</th>{isStudent && <th>Action</th>}</tr></thead>
            <tbody>
              {drives.map((d) => {
                const applied = (d.applicant_ids || []).includes(user.id);
                return (
                  <tr key={d.id}>
                    <td><strong>{d.company_name}</strong></td>
                    <td>{d.role_title}</td>
                    <td>{d.package_lpa || '—'}</td>
                    <td>{d.drive_date}</td>
                    <td>{d.applicant_count}</td>
                    {isStudent && (
                      <td>
                        {applied ? <span className="badge">Applied</span> : <button type="button" className="btn btn-primary" onClick={() => applyDrive(d.id)}>Apply</button>}
                      </td>
                    )}
                  </tr>
                );
              })}
              {drives.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>No placement drives scheduled.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
