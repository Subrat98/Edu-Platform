import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, FileText, Lock, Unlock, Award, RefreshCw, Plus } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

type Props = {
  user: { id: number; username: string; full_name: string; role: string };
  headers: Record<string, string>;
  permissions: Record<string, string>;
  courses: any[];
  subjects: any[];
  users: any[];
};

export default function ExaminationModule({ user, headers, permissions, courses, subjects, users }: Props) {
  const [subTab, setSubTab] = useState<'schedules' | 'forms' | 'marks' | 'results'>('schedules');
  const [schedules, setSchedules] = useState<any[]>([]);
  const [forms, setForms] = useState<any[]>([]);
  const [marks, setMarks] = useState<any[]>([]);
  const [revals, setRevals] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const isStudent = user.role === 'student';
  const canManageSchedule = ['F', 'E'].includes(permissions.exam_schedule || '-');
  const canEditMarks = ['F', 'E'].includes(permissions.internal_marks || '-') || ['F', 'E'].includes(permissions.external_marks || '-');
  const canLockOrApprove = ['super_admin', 'college_admin', 'exam_controller'].includes(user.role);

  const [schedForm, setSchedForm] = useState({
    exam_name: 'End Semester Exam Dec 2026',
    course: courses[0]?.id || '',
    subject: subjects[0]?.id || '',
    semester: 1,
    exam_date: '2026-12-15',
    start_time: '10:00 AM',
    end_time: '01:00 PM',
    room_number: 'Hall-101',
    invigilator_username: 'faculty1',
  });

  const [examFormInput, setExamFormInput] = useState({
    exam_name: 'End Semester Exam Dec 2026',
    course: courses[0]?.id || '',
    semester: 1,
  });

  const [markForm, setMarkForm] = useState({
    student: '',
    subject: subjects[0]?.id || '',
    exam_name: 'End Semester Exam Dec 2026',
    semester: 1,
    internal_marks: 20,
    external_marks: 55,
  });

  const [revalReason, setRevalReason] = useState<Record<number, string>>({});

  async function loadAll() {
    const q = isStudent ? `?student=${user.id}` : '';
    const [sRes, fRes, mRes, rvRes, rRes] = await Promise.all([
      fetch(`${API}/erp/exam-schedules/`, { headers }),
      fetch(`${API}/erp/exam-forms/${q}`, { headers }),
      fetch(`${API}/erp/exam-marks/${q}`, { headers }),
      fetch(`${API}/erp/exam-revaluations/${q}`, { headers }),
      fetch(`${API}/erp/exam-results/${q}`, { headers }),
    ]);
    if (sRes.ok) setSchedules(await sRes.json());
    if (fRes.ok) setForms(await fRes.json());
    if (mRes.ok) setMarks(await mRes.json());
    if (rvRes.ok) setRevals(await rvRes.json());
    if (rRes.ok) setResults(await rRes.json());
  }

  useEffect(() => {
    loadAll();
  }, [user.id]);

  async function createSchedule(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/erp/exam-schedules/`, {
      method: 'POST',
      headers,
      body: JSON.stringify(schedForm),
    });
    if (res.ok) {
      setMsg('Exam schedule added.');
      loadAll();
    }
  }

  async function submitExamForm(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/erp/exam-forms/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...examFormInput, student: user.id }),
    });
    if (res.ok) {
      setMsg('Exam form submitted.');
      loadAll();
    } else {
      setMsg('Could not submit exam form (may already exist for this semester).');
    }
  }

  async function reviewExamForm(id: number, action: 'approve' | 'reject') {
    const res = await fetch(`${API}/erp/exam-forms/${id}/${action}/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ actor_username: user.username, actor_role: user.role }),
    });
    if (res.ok) loadAll();
  }

  async function saveMark(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/erp/exam-marks/`, {
      method: 'POST',
      headers,
      body: JSON.stringify(markForm),
    });
    if (res.ok) {
      setMsg('Marks saved.');
      loadAll();
    } else {
      setMsg('Failed to save marks (check if record already exists).');
    }
  }

  async function toggleLock(id: number, isLocked: boolean) {
    const action = isLocked ? 'reopen' : 'lock';
    const res = await fetch(`${API}/erp/exam-marks/${id}/${action}/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ actor_username: user.username, actor_role: user.role }),
    });
    if (res.ok) loadAll();
  }

  async function requestReval(markId: number) {
    const reason = revalReason[markId] || 'Requesting answer script re-totalling';
    const res = await fetch(`${API}/erp/exam-revaluations/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ student: user.id, exam_mark: markId, reason }),
    });
    if (res.ok) {
      setMsg('Revaluation request submitted.');
      loadAll();
    }
  }

  async function resolveReval(id: number, statusVal: 'approved' | 'rejected') {
    const updated = statusVal === 'approved' ? prompt('Enter updated external marks (leave blank to keep unchanged):', '') : '';
    const res = await fetch(`${API}/erp/exam-revaluations/${id}/resolve/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        status: statusVal,
        updated_external_marks: updated || undefined,
        actor_username: user.username,
        actor_role: user.role,
      }),
    });
    if (res.ok) loadAll();
  }

  const students = users.filter((u) => u.role === 'student');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className={`btn ${subTab === 'schedules' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('schedules')}>
            <Calendar size={15} /> Schedules & Duties
          </button>
          <button type="button" className={`btn ${subTab === 'forms' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('forms')}>
            <FileText size={15} /> Exam Forms & Hall Tickets
          </button>
          {canEditMarks && (
            <button type="button" className={`btn ${subTab === 'marks' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('marks')}>
              <CheckCircle2 size={15} /> Marks Entry & Lock
            </button>
          )}
          <button type="button" className={`btn ${subTab === 'results' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('results')}>
            <Award size={15} /> Results (SGPA/CGPA) & Revaluation
          </button>
        </div>
        <button type="button" className="btn btn-ghost" onClick={loadAll}><RefreshCw size={15} /> Refresh</button>
      </div>

      {msg && <div style={{ padding: '0.6rem 0.9rem', background: '#eff6ff', color: '#1d4ed8', borderRadius: 8, fontSize: '0.9rem' }}>{msg}</div>}

      {subTab === 'schedules' && (
        <div className="admin-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ marginTop: 0 }}>Examination Schedule & Invigilator Duties</h3>
          {canManageSchedule && (
            <form onSubmit={createSchedule} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
              <input className="input" placeholder="Exam Name" value={schedForm.exam_name} onChange={(e) => setSchedForm({ ...schedForm, exam_name: e.target.value })} required />
              <select className="input" value={schedForm.course} onChange={(e) => setSchedForm({ ...schedForm, course: Number(e.target.value) })} required>
                <option value="">Course</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
              </select>
              <select className="input" value={schedForm.subject} onChange={(e) => setSchedForm({ ...schedForm, subject: Number(e.target.value) })} required>
                <option value="">Subject</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} - {s.name}</option>)}
              </select>
              <input className="input" type="date" value={schedForm.exam_date} onChange={(e) => setSchedForm({ ...schedForm, exam_date: e.target.value })} required />
              <input className="input" placeholder="Room" value={schedForm.room_number} onChange={(e) => setSchedForm({ ...schedForm, room_number: e.target.value })} required />
              <input className="input" placeholder="Invigilator" value={schedForm.invigilator_username} onChange={(e) => setSchedForm({ ...schedForm, invigilator_username: e.target.value })} />
              <button type="submit" className="btn btn-primary"><Plus size={15} /> Add Schedule</button>
            </form>
          )}
          <table className="admin-table">
            <thead>
              <tr><th>Exam</th><th>Course</th><th>Subject</th><th>Date & Time</th><th>Room</th><th>Invigilator</th></tr>
            </thead>
            <tbody>
              {schedules.map((s) => (
                <tr key={s.id}>
                  <td>{s.exam_name}</td>
                  <td>{s.course_code} (Sem {s.semester})</td>
                  <td>{s.subject_code} — {s.subject_name}</td>
                  <td>{s.exam_date} · {s.start_time} - {s.end_time}</td>
                  <td>{s.room_number}</td>
                  <td>{s.invigilator_username || '—'}</td>
                </tr>
              ))}
              {schedules.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>No exam schedules yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'forms' && (
        <div className="admin-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ marginTop: 0 }}>Exam Forms & Hall Tickets</h3>
          {isStudent && (
            <form onSubmit={submitExamForm} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
              <input className="input" placeholder="Exam Name" value={examFormInput.exam_name} onChange={(e) => setExamFormInput({ ...examFormInput, exam_name: e.target.value })} required />
              <select className="input" value={examFormInput.course} onChange={(e) => setExamFormInput({ ...examFormInput, course: Number(e.target.value) })}>
                <option value="">Select Course</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}
              </select>
              <input className="input" type="number" min={1} max={10} value={examFormInput.semester} onChange={(e) => setExamFormInput({ ...examFormInput, semester: Number(e.target.value) })} style={{ width: 90 }} />
              <button type="submit" className="btn btn-primary">Submit Exam Form</button>
            </form>
          )}
          <table className="admin-table">
            <thead>
              <tr><th>Student</th><th>Exam</th><th>Semester</th><th>Status</th><th>Hall Ticket</th>{canLockOrApprove && <th>Actions</th>}</tr>
            </thead>
            <tbody>
              {forms.map((f) => (
                <tr key={f.id}>
                  <td>{f.student_name} ({f.student_username})</td>
                  <td>{f.exam_name}</td>
                  <td>Sem {f.semester}</td>
                  <td><span className="badge">{f.status}</span></td>
                  <td><strong>{f.hall_ticket_number || 'Pending Approval'}</strong></td>
                  {canLockOrApprove && (
                    <td style={{ display: 'flex', gap: '0.4rem' }}>
                      {f.status !== 'approved' && <button type="button" className="btn btn-primary" onClick={() => reviewExamForm(f.id, 'approve')}>Approve</button>}
                      {f.status !== 'rejected' && <button type="button" className="btn btn-ghost" onClick={() => reviewExamForm(f.id, 'reject')}>Reject</button>}
                    </td>
                  )}
                </tr>
              ))}
              {forms.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>No exam forms submitted.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'marks' && canEditMarks && (
        <div className="admin-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ marginTop: 0 }}>Marks Entry & Lock Control</h3>
          <form onSubmit={saveMark} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
            <select className="input" value={markForm.student} onChange={(e) => setMarkForm({ ...markForm, student: e.target.value })} required>
              <option value="">Select Student</option>
              {students.map((st) => <option key={st.id} value={st.id}>{st.full_name} ({st.username})</option>)}
            </select>
            <select className="input" value={markForm.subject} onChange={(e) => setMarkForm({ ...markForm, subject: Number(e.target.value) })} required>
              <option value="">Select Subject</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} - {s.name}</option>)}
            </select>
            <input className="input" type="number" min={0} max={30} placeholder="Internal" value={markForm.internal_marks} onChange={(e) => setMarkForm({ ...markForm, internal_marks: Number(e.target.value) })} required />
            <input className="input" type="number" min={0} max={70} placeholder="External" value={markForm.external_marks} onChange={(e) => setMarkForm({ ...markForm, external_marks: Number(e.target.value) })} required />
            <button type="submit" className="btn btn-primary">Save Marks</button>
          </form>
          <table className="admin-table">
            <thead>
              <tr><th>Student</th><th>Subject</th><th>Internal</th><th>External</th><th>Total</th><th>Grade</th><th>Lock</th></tr>
            </thead>
            <tbody>
              {marks.map((m) => (
                <tr key={m.id}>
                  <td>{m.student_name}</td>
                  <td>{m.subject_code}</td>
                  <td>{m.internal_marks}</td>
                  <td>{m.external_marks}</td>
                  <td><strong>{m.total_marks}</strong></td>
                  <td><span className="badge">{m.grade} ({m.grade_point})</span></td>
                  <td>
                    {canLockOrApprove ? (
                      <button type="button" className="btn btn-ghost" onClick={() => toggleLock(m.id, m.is_locked)}>
                        {m.is_locked ? <><Lock size={14} /> Reopen</> : <><Unlock size={14} /> Lock</>}
                      </button>
                    ) : (
                      <span>{m.is_locked ? 'Locked' : 'Open'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'results' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="admin-card" style={{ padding: '1.25rem' }}>
            <h3 style={{ marginTop: 0 }}>Semester Results (SGPA / CGPA)</h3>
            {results.map((r) => (
              <div key={r.student_id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: '1rem', marginBottom: '0.8rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                  <strong>{r.student_name} ({r.student_username})</strong>
                  <span className="badge">CGPA: {r.cgpa} · Credits: {r.total_credits}</span>
                </div>
                {r.semesters.map((sem: any) => (
                  <div key={sem.semester} style={{ marginTop: '0.5rem' }}>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600, marginBottom: '0.35rem' }}>Semester {sem.semester} — SGPA: {sem.sgpa}</div>
                    <table className="admin-table">
                      <thead>
                        <tr><th>Subject</th><th>Internal</th><th>External</th><th>Total</th><th>Grade</th>{isStudent && <th>Revaluation</th>}</tr>
                      </thead>
                      <tbody>
                        {sem.subjects.map((sub: any) => (
                          <tr key={sub.mark_id}>
                            <td>{sub.subject_code} — {sub.subject_name}</td>
                            <td>{sub.internal_marks}</td>
                            <td>{sub.external_marks}</td>
                            <td>{sub.total_marks}</td>
                            <td><strong>{sub.grade}</strong></td>
                            {isStudent && (
                              <td style={{ display: 'flex', gap: '0.4rem' }}>
                                <input className="input" placeholder="Reason" value={revalReason[sub.mark_id] || ''} onChange={(e) => setRevalReason({ ...revalReason, [sub.mark_id]: e.target.value })} style={{ maxWidth: 180 }} />
                                <button type="button" className="btn btn-ghost" onClick={() => requestReval(sub.mark_id)}>Apply</button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            ))}
            {results.length === 0 && <p style={{ color: '#64748b' }}>No published marks/results yet.</p>}
          </div>

          <div className="admin-card" style={{ padding: '1.25rem' }}>
            <h3 style={{ marginTop: 0 }}>Revaluation Requests</h3>
            <table className="admin-table">
              <thead>
                <tr><th>Student</th><th>Subject</th><th>Current Total</th><th>Reason</th><th>Status</th>{canLockOrApprove && <th>Action</th>}</tr>
              </thead>
              <tbody>
                {revals.map((rv) => (
                  <tr key={rv.id}>
                    <td>{rv.student_name}</td>
                    <td>{rv.subject_code}</td>
                    <td>{rv.current_total}</td>
                    <td>{rv.reason}</td>
                    <td><span className="badge">{rv.status}</span></td>
                    {canLockOrApprove && (
                      <td style={{ display: 'flex', gap: '0.4rem' }}>
                        {rv.status === 'pending' && (
                          <>
                            <button type="button" className="btn btn-primary" onClick={() => resolveReval(rv.id, 'approved')}>Approve</button>
                            <button type="button" className="btn btn-ghost" onClick={() => resolveReval(rv.id, 'rejected')}>Reject</button>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {revals.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>No revaluation requests.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
