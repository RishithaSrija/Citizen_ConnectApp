'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { AlertCircle, CheckCircle2, Clock3, FileText, Users, ShieldCheck, Search, RefreshCw } from 'lucide-react';
import StatusBadge from '@/components/StatusBadge';

interface AdminData {
  stats: { total: number; pending: number; resolved: number; rejected: number; citizens: number; officers: number; overdue: number; avgResolutionHours: number | null };
  departmentDistribution: Array<{ departmentId: string | null; department: string; total: number; resolved: number }>;
  priorityDistribution: Array<{ priority: string; count: number }>;
  monthlyTrends: Array<{ month: string; count: number }>;
  officerPerformance: Array<{ officerId: string; officer: string; department: string; assigned: number; resolved: number }>;
  overdueComplaints: Array<{ id: string; complaintNumber: string; title: string; status: string; priority: string; createdAt: string; department?: { name: string } | null; assignedOfficer?: { fullName: string } | null }>;
  complaints: Array<{ id: string; complaintNumber: string; title: string; category: string; status: string; priority: string; createdAt: string; address: string; department?: { name: string } | null }>;
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

const statusOptions = ['Submitted','Acknowledged','Under Review','Assigned','In Progress','Resolved','Closed','Rejected'];
const priorityOptions = ['Low','Medium','High','Critical'];

export default function AdminDashboard() {
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [page, setPage] = useState(1);
  useEffect(() => { const timer = setTimeout(() => { setSearch(searchText.trim()); setPage(1); }, 250); return () => clearTimeout(timer); }, [searchText]);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: '10' });
    if (search) params.set('q', search);
    if (status) params.set('status', status);
    if (priority) params.set('priority', priority);
    if (overdueOnly) params.set('overdue', 'true');
    try {
      const response = await apiFetch(`/api/dashboard/admin?${params}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load administrator dashboard.');
      setData(result);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Connection error.'); }
    finally { setLoading(false); }
  }, [page, search, status, priority, overdueOnly]);
  useEffect(() => { void load(); }, [load]);

  const monthlyPoints = useMemo(() => {
    const values = data?.monthlyTrends.map((item) => item.count) || [];
    const max = Math.max(1, ...values);
    return values.map((count, index) => ({ x: 12 + index * (576 / Math.max(1, values.length - 1)), y: 160 - count / max * 140, count }));
  }, [data?.monthlyTrends]);
  const avgTime = data?.stats.avgResolutionHours == null ? '—' : `${Math.floor(data.stats.avgResolutionHours / 24)}d ${Math.round(data.stats.avgResolutionHours % 24)}h`;
  const maxDepartment = Math.max(1, ...(data?.departmentDistribution.map((item) => item.total) || [1]));
  const maxPriority = Math.max(1, ...(data?.priorityDistribution.map((item) => item.count) || [1]));
  const reloadPage = (change: () => void) => { change(); setPage(1); };

  return <main className="admin-dashboard">
    <header className="dashboard-header"><div><h1>Operations overview</h1><p>Live complaint service and team performance statistics.</p></div><button className="refresh" type="button" onClick={() => void load()} aria-label="Refresh dashboard"><RefreshCw size={16} /> Refresh</button></header>
    {error && <div className="error" role="alert"><AlertCircle size={16} />{error}</div>}
    <section className="metrics" aria-label="Complaint and account totals">
      <Metric title="Total complaints" value={data?.stats.total} icon={<FileText />} tone="blue" />
      <Metric title="Pending" value={data?.stats.pending} icon={<Clock3 />} tone="amber" />
      <Metric title="Resolved" value={data?.stats.resolved} icon={<CheckCircle2 />} tone="green" />
      <Metric title="Rejected" value={data?.stats.rejected} icon={<AlertCircle />} tone="red" />
      <Metric title="Citizens" value={data?.stats.citizens} icon={<Users />} tone="violet" />
      <Metric title="Officers" value={data?.stats.officers} icon={<ShieldCheck />} tone="cyan" />
      <Metric title="Overdue" value={data?.stats.overdue} icon={<Clock3 />} tone="red" />
      <Metric title="Average resolution" value={avgTime} icon={<CheckCircle2 />} tone="green" />
    </section>

    <section className="analytics-grid">
      <article className="panel trend-panel"><h2>Monthly complaint trend</h2><p>New reports by month · trailing 12 months</p>
        {data?.monthlyTrends.length ? <><svg className="trend-chart" viewBox="0 0 600 185" role="img" aria-label="Line chart showing complaint totals by month"><line x1="10" y1="160" x2="590" y2="160" stroke="currentColor" opacity=".2" /><polyline fill="none" stroke="#2563eb" strokeWidth="3" strokeLinejoin="round" points={monthlyPoints.map((point) => `${point.x},${point.y}`).join(' ')} />{monthlyPoints.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="4" fill="#2563eb"><title>{data.monthlyTrends[index].month}: {point.count} complaints</title></circle>)}</svg><div className="month-labels">{data.monthlyTrends.map((item) => <span key={item.month}>{new Date(`${item.month}-01T00:00:00`).toLocaleString(undefined, { month: 'short' })}</span>)}</div><table className="sr-only"><caption>Monthly complaint counts</caption><tbody>{data.monthlyTrends.map((item) => <tr key={item.month}><th>{item.month}</th><td>{item.count}</td></tr>)}</tbody></table></> : <p className="empty">No monthly data.</p>}
      </article>
      <article className="panel"><h2>Priority distribution</h2><p>All complaint records by assigned priority</p><div className="bars">{(data?.priorityDistribution || []).map((item) => <div className="bar-row" key={item.priority}><div><span>{item.priority}</span><b>{item.count}</b></div><div className="track"><span style={{ width: `${item.count / maxPriority * 100}%` }} /></div></div>)}</div></article>
      <article className="panel"><h2>Department distribution</h2><p>Workload and resolved totals</p><div className="bars">{(data?.departmentDistribution || []).map((item) => <div className="bar-row" key={item.departmentId || 'unassigned'}><div><span>{item.department}</span><b>{item.total} · {item.resolved} resolved</b></div><div className="track"><span style={{ width: `${item.total / maxDepartment * 100}%` }} /></div></div>)}</div></article>
      <article className="panel"><h2>Officer performance</h2><p>Assigned workload and completed cases</p><div className="table-scroll"><table><thead><tr><th>Officer</th><th>Department</th><th>Assigned</th><th>Resolved</th><th>Rate</th></tr></thead><tbody>{data?.officerPerformance.length ? data.officerPerformance.map((person) => <tr key={person.officerId}><td>{person.officer}</td><td>{person.department}</td><td>{person.assigned}</td><td>{person.resolved}</td><td>{person.assigned ? Math.round(person.resolved / person.assigned * 100) : 0}%</td></tr>) : <tr><td colSpan={5} className="empty">No assigned officer work yet.</td></tr>}</tbody></table></div></article>
    </section>

    <section className="panel overdue-panel"><div><h2>Overdue complaint monitoring</h2><p>{data?.stats.overdue ?? 0} active complaints beyond the service target</p></div><div className="table-scroll"><table><thead><tr><th>Ticket</th><th>Issue</th><th>Priority</th><th>Department</th><th>Officer</th><th>Age</th></tr></thead><tbody>{data?.overdueComplaints.length ? data.overdueComplaints.map((item) => <tr key={item.id}><td>{item.complaintNumber}</td><td>{item.title}</td><td>{item.priority}</td><td>{item.department?.name || 'Unassigned'}</td><td>{item.assignedOfficer?.fullName || 'Unassigned'}</td><td>{Math.floor((Date.now() - new Date(item.createdAt).getTime()) / 86400000)}d · <StatusBadge value={item.status} /></td></tr>) : <tr><td colSpan={6} className="empty">No overdue active complaints.</td></tr>}</tbody></table></div><small>Targets from submission: Critical 24h · High 72h · Medium 7d · Low 14d.</small></section>

    <section className="panel complaints-panel"><div className="table-head"><div><h2>Complaint records</h2><p>{data?.pagination.total ?? 0} matching records · paginated from the database</p></div><div className="filters"><label className="search"><Search size={15} /><input aria-label="Search complaints" placeholder="Search ticket, title, area" value={searchText} onChange={(event) => setSearchText(event.target.value)} /></label><select aria-label="Filter complaints by status" value={status} onChange={(event) => reloadPage(() => setStatus(event.target.value))}><option value="">All statuses</option>{statusOptions.map((item) => <option key={item}>{item}</option>)}</select><select aria-label="Filter complaints by priority" value={priority} onChange={(event) => reloadPage(() => setPriority(event.target.value))}><option value="">All priorities</option>{priorityOptions.map((item) => <option key={item}>{item}</option>)}</select><label className="overdue-toggle"><input type="checkbox" checked={overdueOnly} onChange={(event) => reloadPage(() => setOverdueOnly(event.target.checked))} /> Overdue only</label></div></div>
      {loading ? <p className="empty">Loading complaint records…</p> : <div className="table-scroll"><table><thead><tr><th>Ticket / issue</th><th>Category</th><th>Status</th><th>Priority</th><th>Department</th><th>Reported</th></tr></thead><tbody>{data?.complaints.length ? data.complaints.map((complaint) => <tr key={complaint.id}><td><b>{complaint.complaintNumber}</b><span>{complaint.title}</span></td><td>{complaint.category}</td><td><StatusBadge value={complaint.status} /></td><td>{complaint.priority}</td><td>{complaint.department?.name || 'Unassigned'}</td><td>{new Date(complaint.createdAt).toLocaleDateString()}</td></tr>) : <tr><td colSpan={6} className="empty">No complaints match these filters.</td></tr>}</tbody></table></div>}
      <div className="pagination"><span>Page {data?.pagination.page ?? page} of {Math.max(1, data?.pagination.totalPages ?? 1)}</span><button disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button><button disabled={loading || page >= (data?.pagination.totalPages ?? 1)} onClick={() => setPage((value) => value + 1)}>Next</button></div>
    </section>
    <style jsx>{`
      .admin-dashboard{padding:24px;max-width:1600px;margin:0 auto;display:grid;gap:18px;color:var(--foreground)}.dashboard-header,.table-head{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}.dashboard-header h1{font-size:24px;font-weight:800}.dashboard-header p,.table-head p,.panel>p,.overdue-panel p{font-size:13px;color:var(--muted);margin-top:3px}.refresh{display:flex;align-items:center;gap:8px;padding:9px 12px;border:1px solid var(--card-border);border-radius:9px;background:var(--card);color:var(--foreground)}.error{display:flex;gap:8px;padding:12px;background:var(--priority-high-bg);color:var(--priority-high);border-radius:10px}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:11px}.metric,.panel{background:var(--card);border:1px solid var(--card-border);border-radius:13px}.metric{padding:14px;display:flex;align-items:center;gap:10px}.metric-icon{width:36px;height:36px;border-radius:10px;display:grid;place-items:center}.metric-icon :global(svg){width:18px;height:18px}.metric strong{font-size:20px}.metric span:last-child{display:block;font-size:11px;color:var(--muted)}.blue{color:#2563eb;background:#eff6ff}.amber{color:#d97706;background:#fffbeb}.green{color:#059669;background:#ecfdf5}.red{color:#dc2626;background:#fef2f2}.violet{color:#7c3aed;background:#f5f3ff}.cyan{color:#0891b2;background:#ecfeff}.analytics-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.panel{padding:17px;min-width:0}.panel h2,.overdue-panel h2{font-size:16px;font-weight:750}.trend-chart{width:100%;height:auto;max-height:190px;margin-top:16px;color:var(--muted)}.month-labels{display:grid;grid-template-columns:repeat(12,1fr);font-size:9px;color:var(--muted);text-align:center}.bars{display:grid;gap:13px;margin-top:18px}.bar-row>div:first-child{display:flex;justify-content:space-between;gap:10px;font-size:12px;margin-bottom:5px}.bar-row b{white-space:nowrap;color:var(--muted)}.track{height:7px;border-radius:10px;background:var(--muted-light);overflow:hidden}.track span{height:100%;display:block;background:var(--primary);border-radius:inherit}.table-scroll{overflow:auto;margin-top:12px}.table-scroll table{width:100%;border-collapse:collapse;font-size:12px;min-width:480px}.table-scroll th,.table-scroll td{text-align:left;padding:9px;border-bottom:1px solid var(--card-border);vertical-align:top}.table-scroll th{color:var(--muted);font-size:10px;text-transform:uppercase}.table-scroll td span{display:block;margin-top:3px}.overdue-panel{border-color:#fecaca}.overdue-panel small{display:block;color:var(--muted);margin-top:10px}.filters{display:flex;gap:7px;align-items:center;flex-wrap:wrap}.filters select,.search,.overdue-toggle{padding:7px;border:1px solid var(--card-border);border-radius:8px;background:var(--card);color:var(--foreground);font:inherit;font-size:11px}.search{display:flex;align-items:center;gap:6px}.search input{width:155px;border:0;outline:none;background:transparent;color:var(--foreground)}.overdue-toggle{display:flex;align-items:center;gap:6px;white-space:nowrap}.pagination{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:12px;font-size:12px}.pagination span{margin-right:auto;color:var(--muted)}.pagination button{padding:7px 10px;border:1px solid var(--card-border);border-radius:8px;background:var(--card);color:var(--foreground)}.pagination button:disabled{opacity:.45}.empty{text-align:center;padding:20px;color:var(--muted)}@media(max-width:900px){.analytics-grid{grid-template-columns:1fr}}@media(max-width:650px){.admin-dashboard{padding:14px}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.month-labels{font-size:7px}}
    `}</style>
  </main>;
}

function Metric({ title, value, icon, tone }: { title: string; value?: number | string; icon: React.ReactNode; tone: string }) {
  return <div className="metric"><span className={`metric-icon ${tone}`} aria-hidden="true">{icon}</span><div><strong>{value ?? '—'}</strong><span>{title}</span></div></div>;
}
