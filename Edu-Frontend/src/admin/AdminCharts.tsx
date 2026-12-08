import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const MONTHLY_TREND = [
  { month: 'Sep', active: 420, completed: 240 },
  { month: 'Oct', active: 560, completed: 310 },
  { month: 'Nov', active: 680, completed: 380 },
  { month: 'Dec', active: 520, completed: 350 },
  { month: 'Jan', active: 740, completed: 420 },
  { month: 'Feb', active: 890, completed: 510 },
  { month: 'Mar', active: 760, completed: 480 },
  { month: 'Apr', active: 920, completed: 560 },
  { month: 'May', active: 1080, completed: 620 },
  { month: 'Jun', active: 940, completed: 590 },
  { month: 'Jul', active: 1120, completed: 680 },
  { month: 'Aug', active: 1240, completed: 730 },
];

const CATEGORY_RINGS = [
  { label: 'Notices', pct: 78, color: '#6366f1' },
  { label: 'Pages', pct: 64, color: '#06b6d4' },
  { label: 'Exams', pct: 88, color: '#8b5cf6' },
  { label: 'Accounts', pct: 52, color: '#f59e0b' },
  { label: 'Hostel', pct: 71, color: '#10b981' },
];

const DEPT_BARS = [
  { name: 'Arts', count: 2100 },
  { name: 'Science', count: 1680 },
  { name: 'Commerce', count: 1240 },
  { name: 'Computer', count: 890 },
  { name: 'Management', count: 720 },
  { name: 'Law', count: 560 },
];

export default function AdminCharts({ title = 'Activity & Engagement Overview' }: { title?: string }) {
  const r = 33;
  const circ = 2 * Math.PI * r;

  return (
    <div style={{ display: 'grid', gap: '18px', marginBottom: '24px' }}>
      <div style={{ display: 'grid', gap: '18px', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        <div className="data-card" style={{ padding: '20px', gridColumn: 'span 2 / span 2' as any }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>{title}</h2>
            <div style={{ display: 'flex', gap: '14px', fontSize: '12px', color: '#94a3b8' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#6366f1' }} /> Active
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }} /> Completed
              </span>
            </div>
          </div>
          <div style={{ height: 240, width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={MONTHLY_TREND} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradActive" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradDone" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, color: '#f8fafc', fontSize: 12 }} />
                <Area type="monotone" dataKey="active" stroke="#6366f1" strokeWidth={2} fill="url(#gradActive)" />
                <Area type="monotone" dataKey="completed" stroke="#10b981" strokeWidth={2} fill="url(#gradDone)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="data-card" style={{ padding: '20px' }}>
          <h2 style={{ margin: '0 0 16px', fontSize: '15px', fontWeight: 600 }}>Completion by Module</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-around', gap: '16px', paddingTop: '8px' }}>
            {CATEGORY_RINGS.map((item) => (
              <div key={item.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <div style={{ position: 'relative', width: 72, height: 72 }}>
                  <svg width={72} height={72} style={{ transform: 'rotate(-90deg)' }}>
                    <circle cx={36} cy={36} r={r} fill="none" stroke="#1e293b" strokeWidth={6} />
                    <circle
                      cx={36}
                      cy={36}
                      r={r}
                      fill="none"
                      stroke={item.color}
                      strokeWidth={6}
                      strokeDasharray={circ}
                      strokeDashoffset={circ * (1 - item.pct / 100)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>
                    {item.pct}%
                  </div>
                </div>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="data-card" style={{ padding: '20px' }}>
        <h2 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 600 }}>Department Distribution</h2>
        <div style={{ height: 220, width: '100%' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={DEPT_BARS} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, color: '#f8fafc', fontSize: 12 }} />
              <Bar dataKey="count" fill="#06b6d4" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
