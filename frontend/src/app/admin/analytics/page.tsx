'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';

type Row = { name: string; count: number };
type Analytics = {
  generatedAt: string;
  totals: { total: number; statuses: Record<string, number> };
  categories: Row[]; priorities: Row[];
  departments: { departmentId: string | null; name: string; total: number; resolved: number; resolutionRate: number }[];
  officers: { officer: string; assigned: number; resolved: number; active: number }[];
  trends: { period: string; complaints: number }[];
  highPriorityTrends: { bucket: string; count: number }[];
  resolution: { averageHours: number | null; resolvedCount: number; slaCompliant: number | null; withinSlaCount: number };
  escalations: number;
  frequentAreas: { latitude: number; longitude: number; complaints: number }[];
  slaRulesHours: Record<string, number>;
};
type State = 'loading' | 'ready' | 'empty' | 'error';

const categories = ['Roads and Infrastructure','Water Supply','Electricity','Sanitation','Waste Management','Public Safety','Drainage','Streetlights','Other'];

function Panel({ title, state, retry, children }: { title: string; state: State; retry: () => void; children: React.ReactNode }) {
  return <section className="analytics-panel"><h2>{title}</h2>{state === 'loading' ? <p className="panel-state" role="status">Loading data…</p> : state === 'error' ? <div className="panel-state" role="alert"><p>Could not load this section.</p><button onClick={retry}>Retry</button></div> : state === 'empty' ? <p className="panel-state">No matching records for these filters.</p> : children}</section>;
}

function Bars({ rows, formatter = (value: number) => value.toLocaleString() }: { rows: Row[]; formatter?: (value: number) => string }) {
  const maximum = Math.max(1, ...rows.map((row) => row.count));
  return <div className="analytics-bars">{rows.map((row) => <div className="analytics-bar" key={row.name}><span>{row.name}</span><div className="bar-track"><i style={{ width: `${Math.max(2, row.count / maximum * 100)}%` }} /></div><strong>{formatter(row.count)}</strong></div>)}</div>;
}

export default function AdminAnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [state, setState] = useState<State>('loading');
  const [error, setError] = useState('');
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [category, setCategory] = useState(''); const [priority, setPriority] = useState('');
  const [departmentId, setDepartmentId] = useState(''); const [interval, setInterval] = useState<'month'|'week'>('month');
  const query = useMemo(() => {
    const params = new URLSearchParams({ interval });
    if (from) params.set('from', `${from}T00:00:00.000Z`);
    if (to) params.set('to', `${to}T23:59:59.999Z`);
    if (category) params.set('category', category);
    if (priority) params.set('priority', priority);
    if (departmentId) params.set('departmentId', departmentId);
    return params.toString();
  }, [from, to, category, priority, departmentId, interval]);
  const load = useCallback(async () => {
    setState('loading'); setError('');
    try {
      const response = await fetch(`/api/analytics/admin?${query}`, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Analytics are unavailable.');
      setData(result.data); setState(result.data.totals.total === 0 ? 'empty' : 'ready');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Analytics are unavailable.'); setState('error'); }
  }, [query]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  const sectionState = (hasRows: boolean) => state === 'ready' && !hasRows ? 'empty' : state;
  const download = async () => {
    try {
      const response = await fetch(`/api/analytics/admin/export?${query}`, { cache: 'no-store' });
      if (!response.ok) throw new Error('CSV export could not be created. Please refresh your session and try again.');
      const blob = await response.blob(); const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = 'citizen-connect-analytics.csv'; link.click(); URL.revokeObjectURL(url);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'CSV export failed.'); }
  };
  const pending = data ? Object.entries(data.totals.statuses).filter(([status]) => ['Submitted','Acknowledged','Under Review','Assigned','In Progress'].includes(status)).reduce((sum, [, count]) => sum + count, 0) : 0;
  const resolved = data ? (data.totals.statuses.Resolved ?? 0) + (data.totals.statuses.Closed ?? 0) : 0;
  const rejected = data?.totals.statuses.Rejected ?? 0;
  const trendRows = (data?.trends ?? []).map((row) => ({ name: row.period, count: row.complaints }));

  return <main className="admin-analytics">
    <header className="analytics-heading"><div><p className="eyebrow">SERVICE INSIGHTS</p><h1>Analytics and transparency</h1><p>Database-backed service performance with filters applied at query time.</p></div><div className="heading-actions"><button onClick={() => void load()}><RefreshCw size={16} /> Refresh</button><button className="primary-action" onClick={() => void download()}><Download size={16} /> Download CSV</button></div></header>
    <section className="analytics-filters" aria-label="Analytics filters">
      <label>From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      <label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value)}><option value="">All priorities</option>{['Low','Medium','High','Critical'].map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Department<select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}><option value="">All departments</option>{data?.departments.filter((item) => item.departmentId).map((item) => <option key={item.departmentId!} value={item.departmentId!}>{item.name}</option>)}</select></label>
      <label>Trend interval<select value={interval} onChange={(event) => setInterval(event.target.value as 'month'|'week')}><option value="month">Monthly</option><option value="week">Weekly</option></select></label>
    </section>
    {error && <div className="analytics-error" role="alert">{error}</div>}
    <Panel title="Complaint totals" state={state} retry={() => void load()}>
      {data && <div className="analytics-metrics"><Metric label="All complaints" value={data.totals.total} /><Metric label="Pending" value={pending} /><Metric label="Resolved / closed" value={resolved} /><Metric label="Rejected" value={rejected} /><Metric label="Average resolution" value={data.resolution.averageHours === null ? '—' : `${data.resolution.averageHours} h`} /><Metric label="SLA compliance" value={data.resolution.slaCompliant === null ? '—' : `${data.resolution.slaCompliant}%`} /><Metric label="Escalations" value={data.escalations} /></div>}
    </Panel>
    <div className="analytics-grid">
      <Panel title={`${interval === 'month' ? 'Monthly' : 'Weekly'} complaint reports`} state={sectionState(trendRows.length > 0)} retry={() => void load()}>{<Bars rows={trendRows} />}</Panel>
      <Panel title="High-priority complaint trend" state={sectionState(Boolean(data?.highPriorityTrends.length))} retry={() => void load()}>{<Bars rows={(data?.highPriorityTrends ?? []).map((row) => ({ name: row.bucket.slice(0,10), count: row.count }))} />}</Panel>
      <Panel title="Department performance" state={sectionState(Boolean(data?.departments.length))} retry={() => void load()}>{<div className="table-wrap"><table><thead><tr><th>Department</th><th>Total</th><th>Resolved</th><th>Resolution rate</th></tr></thead><tbody>{data?.departments.map((row) => <tr key={row.departmentId ?? 'none'}><td>{row.name}</td><td>{row.total}</td><td>{row.resolved}</td><td>{row.resolutionRate}%</td></tr>)}</tbody></table></div>}</Panel>
      <Panel title="Officer workload" state={sectionState(Boolean(data?.officers.length))} retry={() => void load()}>{<div className="table-wrap"><table><thead><tr><th>Officer</th><th>Assigned</th><th>Active</th><th>Resolved</th></tr></thead><tbody>{data?.officers.map((row) => <tr key={row.officer}><td>{row.officer}</td><td>{row.assigned}</td><td>{row.active}</td><td>{row.resolved}</td></tr>)}</tbody></table></div>}</Panel>
      <Panel title="Complaints by category" state={sectionState(Boolean(data?.categories.length))} retry={() => void load()}>{<Bars rows={data?.categories ?? []} />}</Panel>
      <Panel title="Priority distribution" state={sectionState(Boolean(data?.priorities.length))} retry={() => void load()}>{<Bars rows={data?.priorities ?? []} />}</Panel>
      <Panel title="Resolution and SLA" state={sectionState(Boolean(data?.resolution.resolvedCount))} retry={() => void load()}>{data && <div><p>{data.resolution.resolvedCount.toLocaleString()} complaints have a recorded resolution.</p><p>{data.resolution.withinSlaCount.toLocaleString()} resolved within priority-based SLA targets.</p><p className="muted">Targets: {Object.entries(data.slaRulesHours).map(([name, hours]) => `${name} ${hours}h`).join(' · ')}</p></div>}</Panel>
      <Panel title="Frequently reported areas" state={sectionState(Boolean(data?.frequentAreas.length))} retry={() => void load()}>{<div className="area-list">{data?.frequentAreas.map((item, index) => <p key={`${item.latitude}-${item.longitude}`}>Coarse area {index + 1}<strong>{item.complaints} complaints</strong></p>)}</div>}</Panel>
    </div>
    <p className="updated-at">{data ? `Updated ${new Date(data.generatedAt).toLocaleString()}. Area groups are coarse and suppressed below five complaints.` : 'Analytics load from the database when available.'}</p>
    <style jsx global>{`
      .admin-analytics{padding:4px 0 30px}.admin-analytics .analytics-heading{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;margin-bottom:22px}.admin-analytics .eyebrow{font-size:11px;color:var(--primary);font-weight:800;letter-spacing:.12em;margin:0 0 6px}.admin-analytics .analytics-heading h1{font-size:clamp(25px,3vw,34px);margin:0 0 7px;letter-spacing:-.03em}.admin-analytics .analytics-heading p:last-child,.admin-analytics .muted,.admin-analytics .updated-at{color:var(--muted);font-size:13px}.admin-analytics .heading-actions{display:flex;gap:8px}.admin-analytics .heading-actions button{display:inline-flex;gap:8px;align-items:center;border:1px solid var(--card-border);background:var(--card);border-radius:9px;padding:9px 12px;color:var(--foreground);font-weight:700;cursor:pointer}.admin-analytics .heading-actions .primary-action{background:var(--primary);border-color:var(--primary);color:#fff}
      .admin-analytics .analytics-filters{display:grid;grid-template-columns:repeat(6,minmax(110px,1fr));gap:10px;background:var(--card);border:1px solid var(--card-border);border-radius:14px;padding:14px;margin-bottom:18px}.admin-analytics .analytics-filters label{display:grid;gap:6px;font-size:11px;color:var(--muted);font-weight:700}.admin-analytics .analytics-filters input,.admin-analytics .analytics-filters select{min-width:0;padding:8px;border:1px solid var(--card-border);border-radius:8px;background:var(--background);color:var(--foreground);font:inherit;font-size:12px}
      .analytics-error{background:#fff1f0;color:#b42318;padding:10px 14px;margin:0 0 16px;border-radius:10px}.analytics-panel{background:var(--card);border:1px solid var(--card-border);border-radius:14px;padding:19px;margin-bottom:16px;min-width:0;box-shadow:var(--shadow-sm)}.analytics-panel h2{font-size:15px;margin:0 0 18px}.analytics-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 16px}.analytics-grid .analytics-panel{width:100%}
      .analytics-metrics{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:10px}.admin-analytics .metric{display:flex;flex-direction:column;gap:7px;padding:14px;border:1px solid var(--card-border);border-radius:10px}.admin-analytics .metric strong{font-size:22px;color:var(--primary)}.admin-analytics .metric span{font-size:11px;color:var(--muted)}
      .analytics-bars{display:flex;flex-direction:column;gap:13px}.analytics-bar{display:grid;grid-template-columns:minmax(90px,1fr) minmax(60px,1.5fr) auto;gap:10px;align-items:center;font-size:12px}.analytics-bar>span{overflow-wrap:anywhere}.admin-analytics .bar-track{height:9px;border-radius:99px;background:var(--muted-light);overflow:hidden}.admin-analytics .bar-track i{display:block;height:100%;background:linear-gradient(90deg,var(--primary),var(--accent));border-radius:99px}.table-wrap{overflow:auto}.admin-analytics table{width:100%;border-collapse:collapse;font-size:12px;text-align:left}.admin-analytics th,.admin-analytics td{padding:9px 7px;border-bottom:1px solid var(--card-border)}.admin-analytics th{color:var(--muted);font-size:10px;text-transform:uppercase}.area-list p{display:flex;justify-content:space-between;gap:10px;border-bottom:1px solid var(--card-border);padding:8px 0;font-size:12px}.area-list strong{color:var(--primary)}.panel-state{min-height:60px;display:grid;place-content:center;justify-items:center;color:var(--muted);font-size:13px}.panel-state button{padding:7px 12px}.updated-at{margin-top:4px}
      @media(max-width:1050px){.admin-analytics .analytics-filters{grid-template-columns:repeat(3,minmax(0,1fr))}.admin-analytics .analytics-metrics{grid-template-columns:repeat(4,minmax(0,1fr))}}@media(max-width:720px){.admin-analytics .analytics-heading{align-items:flex-start;flex-direction:column}.admin-analytics .analytics-grid{grid-template-columns:1fr}.admin-analytics .analytics-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.admin-analytics .analytics-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:390px){.admin-analytics .analytics-filters{grid-template-columns:1fr}}
    `}</style>
  </main>;
}

function Metric({ label, value }: { label: string; value: number | string }) { return <div className="metric"><strong>{typeof value === 'number' ? value.toLocaleString() : value}</strong><span>{label}</span></div>; }
