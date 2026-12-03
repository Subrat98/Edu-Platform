import { useEffect, useState } from 'react';
import { CreditCard, DollarSign, FileSpreadsheet, Plus, RefreshCw, Wallet } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

type Props = {
  user: { id: number; username: string; full_name: string; role: string };
  headers: Record<string, string>;
  permissions: Record<string, string>;
  courses: any[];
  users: any[];
};

export default function AccountsPayrollModule({ user, headers, permissions, courses, users }: Props) {
  const [subTab, setSubTab] = useState<'fees' | 'payments' | 'payroll' | 'expenses'>(
    user.role === 'student' ? 'payments' : ['F', 'E', 'V'].includes(permissions.fee_structure || '-') ? 'fees' : 'payroll'
  );
  const [structures, setStructures] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [payroll, setPayroll] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [msg, setMsg] = useState('');

  const isStudent = user.role === 'student';
  const canManageFees = ['F', 'E'].includes(permissions.fee_structure || '-') || ['F', 'E'].includes(permissions.fee_payments || '-');
  const canManagePayroll = ['F', 'E'].includes(permissions.payroll || '-');
  const canManageExpenses = ['F', 'E'].includes(permissions.expenses || '-');

  const [feeForm, setFeeForm] = useState({ course: courses[0]?.id || '', semester: 1, tuition_fee: 15000, exam_fee: 1500, library_fee: 500, other_fee: 500 });
  const [payForm, setPayForm] = useState({ student: '', fee_structure: '', amount_paid: 17500, fine_amount: 0, scholarship_discount: 0, payment_mode: 'upi', remarks: '' });
  const [payRollForm, setPayRollForm] = useState({ staff: '', month_year: 'Dec 2026', basic_salary: 45000, allowances: 5000, deductions: 2500 });
  const [expForm, setExpForm] = useState({ title: '', category: 'Operations', amount: 5000, expense_date: '2026-12-03', remarks: '' });

  async function loadAll() {
    const sq = isStudent ? `?student=${user.id}` : '';
    const pq = !canManagePayroll ? `?staff=${user.id}` : '';
    const [stRes, fpRes, prRes, exRes, sumRes] = await Promise.all([
      fetch(`${API}/erp/fee-structures/`, { headers }),
      fetch(`${API}/erp/fee-payments/${sq}`, { headers }),
      fetch(`${API}/erp/payroll/${pq}`, { headers }),
      fetch(`${API}/erp/expenses/`, { headers }),
      fetch(`${API}/erp/financial-summary/`, { headers }),
    ]);
    if (stRes.ok) setStructures(await stRes.json());
    if (fpRes.ok) setPayments(await fpRes.json());
    if (prRes.ok) setPayroll(await prRes.json());
    if (exRes.ok) setExpenses(await exRes.json());
    if (sumRes.ok) setSummary(await sumRes.json());
  }

  useEffect(() => {
    loadAll();
  }, [user.id]);

  async function createFeeStructure(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/erp/fee-structures/`, { method: 'POST', headers, body: JSON.stringify(feeForm) });
    if (res.ok) { setMsg('Fee structure saved.'); loadAll(); }
  }

  async function recordPayment(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/erp/fee-payments/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...payForm, fee_structure: payForm.fee_structure || null, collected_by: user.username }),
    });
    if (res.ok) { setMsg('Fee payment recorded & receipt generated.'); loadAll(); }
  }

  async function refundPayment(id: number) {
    const res = await fetch(`${API}/erp/fee-payments/${id}/refund/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ actor_username: user.username, actor_role: user.role }),
    });
    if (res.ok) { setMsg('Payment refunded.'); loadAll(); }
  }

  async function createPayroll(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/erp/payroll/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...payRollForm, processed_by: user.username }),
    });
    if (res.ok) { setMsg('Payroll record created.'); loadAll(); }
  }

  async function markPayrollPaid(id: number) {
    const res = await fetch(`${API}/erp/payroll/${id}/mark_paid/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ actor_username: user.username, actor_role: user.role }),
    });
    if (res.ok) loadAll();
  }

  async function createExpense(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/erp/expenses/`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...expForm, recorded_by: user.username }),
    });
    if (res.ok) { setMsg('Expense recorded.'); setExpForm({ ...expForm, title: '', remarks: '' }); loadAll(); }
  }

  const students = users.filter((u) => u.role === 'student');
  const staffList = users.filter((u) => u.role !== 'student');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {summary && !isStudent && (
        <div className="stats-grid">
          <div className="stat-card"><span className="stat-label">Fees Collected</span><strong>₹{summary.total_fees_collected.toLocaleString()}</strong></div>
          <div className="stat-card"><span className="stat-label">Payroll Paid</span><strong>₹{summary.total_payroll_paid.toLocaleString()}</strong></div>
          <div className="stat-card"><span className="stat-label">Expenses</span><strong>₹{summary.total_expenses.toLocaleString()}</strong></div>
          <div className="stat-card"><span className="stat-label">Net Balance</span><strong>₹{summary.net_balance.toLocaleString()}</strong></div>
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className={`btn ${subTab === 'fees' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('fees')}>
            <FileSpreadsheet size={15} /> Fee Structure
          </button>
          <button type="button" className={`btn ${subTab === 'payments' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('payments')}>
            <CreditCard size={15} /> Fee Payments & Receipts
          </button>
          {!isStudent && (
            <button type="button" className={`btn ${subTab === 'payroll' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('payroll')}>
              <Wallet size={15} /> Payroll & Payslips
            </button>
          )}
          {canManageExpenses && (
            <button type="button" className={`btn ${subTab === 'expenses' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setSubTab('expenses')}>
              <DollarSign size={15} /> Expenses
            </button>
          )}
        </div>
        <button type="button" className="btn btn-ghost" onClick={loadAll}><RefreshCw size={15} /> Refresh</button>
      </div>

      {msg && <div style={{ padding: '0.6rem 0.9rem', background: '#eff6ff', color: '#1d4ed8', borderRadius: 8, fontSize: '0.9rem' }}>{msg}</div>}

      {subTab === 'fees' && (
        <div className="admin-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ marginTop: 0 }}>Fee Structure</h3>
          {canManageFees && (
            <form onSubmit={createFeeStructure} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
              <select className="input" value={feeForm.course} onChange={(e) => setFeeForm({ ...feeForm, course: Number(e.target.value) })} required>
                <option value="">Course</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
              </select>
              <input className="input" type="number" min={1} placeholder="Sem" value={feeForm.semester} onChange={(e) => setFeeForm({ ...feeForm, semester: Number(e.target.value) })} required />
              <input className="input" type="number" placeholder="Tuition" value={feeForm.tuition_fee} onChange={(e) => setFeeForm({ ...feeForm, tuition_fee: Number(e.target.value) })} required />
              <input className="input" type="number" placeholder="Exam" value={feeForm.exam_fee} onChange={(e) => setFeeForm({ ...feeForm, exam_fee: Number(e.target.value) })} required />
              <input className="input" type="number" placeholder="Library" value={feeForm.library_fee} onChange={(e) => setFeeForm({ ...feeForm, library_fee: Number(e.target.value) })} required />
              <button type="submit" className="btn btn-primary"><Plus size={15} /> Add Structure</button>
            </form>
          )}
          <table className="admin-table">
            <thead><tr><th>Course</th><th>Semester</th><th>Tuition</th><th>Exam</th><th>Library</th><th>Other</th><th>Total</th></tr></thead>
            <tbody>
              {structures.map((s) => (
                <tr key={s.id}>
                  <td>{s.course_code} — {s.course_name}</td>
                  <td>Sem {s.semester}</td>
                  <td>₹{s.tuition_fee}</td>
                  <td>₹{s.exam_fee}</td>
                  <td>₹{s.library_fee}</td>
                  <td>₹{s.other_fee}</td>
                  <td><strong>₹{s.total_fee}</strong></td>
                </tr>
              ))}
              {structures.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', color: '#64748b' }}>No fee structures configured.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'payments' && (
        <div className="admin-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ marginTop: 0 }}>Fee Payments & Receipts</h3>
          {canManageFees && (
            <form onSubmit={recordPayment} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
              <select className="input" value={payForm.student} onChange={(e) => setPayForm({ ...payForm, student: e.target.value })} required>
                <option value="">Select Student</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.username})</option>)}
              </select>
              <input className="input" type="number" placeholder="Amount Paid" value={payForm.amount_paid} onChange={(e) => setPayForm({ ...payForm, amount_paid: Number(e.target.value) })} required />
              <select className="input" value={payForm.payment_mode} onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })}>
                <option value="upi">UPI</option><option value="card">Card</option><option value="netbanking">NetBanking</option><option value="cash">Cash</option><option value="dd">DD</option>
              </select>
              <input className="input" placeholder="Remarks" value={payForm.remarks} onChange={(e) => setPayForm({ ...payForm, remarks: e.target.value })} />
              <button type="submit" className="btn btn-primary">Collect & Receipt</button>
            </form>
          )}
          <table className="admin-table">
            <thead><tr><th>Receipt #</th><th>Student</th><th>Amount</th><th>Mode</th><th>Status</th>{canManageFees && <th>Action</th>}</tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.receipt_number}</strong></td>
                  <td>{p.student_name} ({p.student_username})</td>
                  <td>₹{p.amount_paid}</td>
                  <td>{p.payment_mode.toUpperCase()}</td>
                  <td><span className="badge">{p.status}</span></td>
                  {canManageFees && (
                    <td>{p.status !== 'refunded' && <button type="button" className="btn btn-ghost" onClick={() => refundPayment(p.id)}>Refund</button>}</td>
                  )}
                </tr>
              ))}
              {payments.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>No fee payments recorded.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'payroll' && !isStudent && (
        <div className="admin-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ marginTop: 0 }}>Payroll & Payslips</h3>
          {canManagePayroll && (
            <form onSubmit={createPayroll} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
              <select className="input" value={payRollForm.staff} onChange={(e) => setPayRollForm({ ...payRollForm, staff: e.target.value })} required>
                <option value="">Select Staff</option>
                {staffList.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.role})</option>)}
              </select>
              <input className="input" placeholder="Month Year" value={payRollForm.month_year} onChange={(e) => setPayRollForm({ ...payRollForm, month_year: e.target.value })} required />
              <input className="input" type="number" placeholder="Basic" value={payRollForm.basic_salary} onChange={(e) => setPayRollForm({ ...payRollForm, basic_salary: Number(e.target.value) })} required />
              <input className="input" type="number" placeholder="Allowances" value={payRollForm.allowances} onChange={(e) => setPayRollForm({ ...payRollForm, allowances: Number(e.target.value) })} />
              <input className="input" type="number" placeholder="Deductions" value={payRollForm.deductions} onChange={(e) => setPayRollForm({ ...payRollForm, deductions: Number(e.target.value) })} />
              <button type="submit" className="btn btn-primary">Generate Payslip</button>
            </form>
          )}
          <table className="admin-table">
            <thead><tr><th>Staff</th><th>Month</th><th>Basic</th><th>Net Salary</th><th>Status</th>{canManagePayroll && <th>Action</th>}</tr></thead>
            <tbody>
              {payroll.map((pr) => (
                <tr key={pr.id}>
                  <td>{pr.staff_name} ({pr.staff_role})</td>
                  <td>{pr.month_year}</td>
                  <td>₹{pr.basic_salary}</td>
                  <td><strong>₹{pr.net_salary}</strong></td>
                  <td><span className="badge">{pr.status}</span></td>
                  {canManagePayroll && (
                    <td>{pr.status !== 'paid' && <button type="button" className="btn btn-primary" onClick={() => markPayrollPaid(pr.id)}>Mark Paid</button>}</td>
                  )}
                </tr>
              ))}
              {payroll.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>No payroll records.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'expenses' && canManageExpenses && (
        <div className="admin-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ marginTop: 0 }}>Institutional Expenses</h3>
          <form onSubmit={createExpense} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem', marginBottom: '1rem' }}>
            <input className="input" placeholder="Expense Title" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} required />
            <input className="input" placeholder="Category" value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })} required />
            <input className="input" type="number" placeholder="Amount" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: Number(e.target.value) })} required />
            <input className="input" type="date" value={expForm.expense_date} onChange={(e) => setExpForm({ ...expForm, expense_date: e.target.value })} required />
            <button type="submit" className="btn btn-primary"><Plus size={15} /> Record Expense</button>
          </form>
          <table className="admin-table">
            <thead><tr><th>Date</th><th>Title</th><th>Category</th><th>Amount</th><th>Recorded By</th></tr></thead>
            <tbody>
              {expenses.map((ex) => (
                <tr key={ex.id}><td>{ex.expense_date}</td><td>{ex.title}</td><td>{ex.category}</td><td><strong>₹{ex.amount}</strong></td><td>{ex.recorded_by}</td></tr>
              ))}
              {expenses.length === 0 && <tr><td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>No expenses recorded.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
