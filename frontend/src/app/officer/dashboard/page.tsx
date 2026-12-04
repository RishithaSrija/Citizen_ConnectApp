'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { Complaint } from '@/types';
import StatusBadge from '@/components/StatusBadge';
import { AlertCircle, CheckCircle2, Clock, ClipboardList, RefreshCw, Search, TriangleAlert } from 'lucide-react';

interface OfficerStats { total: number; pending: number; inProgress: number; resolved: number; highPriority: number; overdue: number; resolutionRate: number; avgResolutionHours: number | null }
interface PageData { stats: OfficerStats; complaints: Complaint[]; overdueComplaints: Array<{ id: string; complaintNumber: string; title: string; priority: string; status: string; createdAt: string }>; pagination: { page: number; totalPages: number; total: number } }

export default function OfficerDashboardPage() {
  const [data, setData] = useState<PageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [draftStatus, setDraftStatus] = useState<Record<string, string>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [draftEvidence, setDraftEvidence] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => { const timer = setTimeout(() => { setSearch(query.trim()); setPage(1); }, 250); return () => clearTimeout(timer); }, [query]);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: '8' });
    if (search) params.set('q', search);
    if (status) params.set('status', status);
    if (priority) params.set('priority', priority);
    try {
      const response = await apiFetch(`/api/dashboard/officer?${params}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to load dashboard.');
      setData(result);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Connection error.'); }
    finally { setLoading(false); }
  }, [page, search, status, priority]);
  useEffect(() => { void load(); }, [load]);

  const saveUpdate = async (complaint: Complaint) => {
    setSaving(complaint.id); setError('');
    try {
      const response = await apiFetch(`/api/complaints/${complaint.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        status: draftStatus[complaint.id] || complaint.status,
        investigationNote: draftNotes[complaint.id]?.trim() || undefined,
        resolutionEvidence: draftEvidence[complaint.id] || [],
      }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save complaint update.');
      await load();
      setDraftNotes((previous) => ({ ...previous, [complaint.id]: '' }));
      setDraftEvidence((previous) => ({ ...previous, [complaint.id]: [] }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Update failed.'); }
    finally { setSaving(null); }
  };

  const readEvidence = async (id: string, files: FileList | null) => {
    if (!files?.length) return;
    const selected = Array.from(files);
    if (selected.length + (draftEvidence[id]?.length || 0) > 4 || selected.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024)) {
      setError('Choose up to four JPG, PNG, or WebP images under 2 MB each.'); return;
    }
    const values = await Promise.all(selected.map((file) => new Promise<string>((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Unable to read image.')); reader.onerror = () => reject(new Error('Unable to read image.')); reader.readAsDataURL(file);
    })));
    setDraftEvidence((previous) => ({ ...previous, [id]: [...(previous[id] || []), ...values] }));
  };

  const stats = data?.stats;
  const fmtHours = (hours: number | null | undefined) => hours == null ? '—' : `${Math.floor(hours / 24)}d ${Math.round(hours % 24)}h`;
  return <main className="officer-dashboard">
    <header className="dash-header"><div><h1>Officer Dashboard</h1><p>Your assigned workload, progress, and service metrics.</p></div><button type="button" className="refresh" onClick={() => void load()} aria-label="Refresh dashboard"><RefreshCw size={16} /> Refresh</button></header>
    {error && <div className="error" role="alert"><AlertCircle size={16} />{error}</div>}
    <section className="stats-grid" aria-label="Personal workload statistics">
      <Metric label="Assigned to me" value={stats?.total} icon={<ClipboardList />} color="blue" />
      <Metric label="Pending" value={stats?.pending} icon={<Clock />} color="amber" />
      <Metric label="In progress" value={stats?.inProgress} icon={<RefreshCw />} color="violet" />
      <Metric label="Resolved" value={stats?.resolved} icon={<CheckCircle2 />} color="green" />
      <Metric label="High priority open" value={stats?.highPriority} icon={<TriangleAlert />} color="red" />
      <Metric label="Overdue" value={stats?.overdue} icon={<AlertCircle />} color="red" />
    </section>
    <section className="personal-stats" aria-label="Officer resolution statistics"><strong>My resolution performance</strong><span>Resolution rate: <b>{stats?.resolutionRate ?? 0}%</b></span><span>Average resolution time: <b>{fmtHours(stats?.avgResolutionHours)}</b></span><small>SLA targets: Critical 24h · High 72h · Medium 7d · Low 14d, measured from submission.</small></section>
    {!!data?.overdueComplaints.length && <section className="overdue-panel"><h2>Overdue assignments ({stats?.overdue})</h2><ul>{data.overdueComplaints.map((item) => <li key={item.id}><b>{item.complaintNumber}</b> · {item.title}<span>{item.priority} · {item.status} · {Math.floor((Date.now() - new Date(item.createdAt).getTime()) / 3600000)}h old</span></li>)}</ul></section>}
    <section className="list-panel"><div className="list-heading"><div><h2>Assigned complaints</h2><p>{data?.pagination.total ?? 0} complaints assigned to your account</p></div><div className="filters"><label><Search size={15} /><input aria-label="Search assigned complaints" placeholder="Search title, location or ticket" value={query} onChange={(event) => setQuery(event.target.value)} /></label><select aria-label="Filter by status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{['Submitted','Acknowledged','Under Review','Assigned','In Progress','Resolved','Closed','Rejected'].map((item) => <option key={item}>{item}</option>)}</select><select aria-label="Filter by priority" value={priority} onChange={(event) => { setPriority(event.target.value); setPage(1); }}><option value="">All priorities</option>{['Low','Medium','High','Critical'].map((item) => <option key={item}>{item}</option>)}</select></div></div>
      {loading ? <div className="loading">Loading assigned complaints…</div> : <div className="table-wrap"><table><thead><tr><th>Ticket / issue</th><th>Priority</th><th>Status</th><th>Reported</th><th>Update status and notes</th></tr></thead><tbody>{data?.complaints.length ? data.complaints.map((complaint) => <tr key={complaint.id}><td><b>{complaint.complaintNumber || complaint.id.slice(0,8)}</b><span>{complaint.title}</span><small>{complaint.category} · {complaint.location}</small></td><td><span className={`priority p-${complaint.priority.toLowerCase()}`}>{complaint.priority}</span></td><td><StatusBadge value={complaint.status} /></td><td>{new Date(complaint.createdAt).toLocaleDateString()}</td><td><div className="update-form"><select aria-label={`Status for ${complaint.complaintNumber}`} value={draftStatus[complaint.id] || complaint.status} onChange={(event) => setDraftStatus((previous) => ({ ...previous, [complaint.id]: event.target.value }))}>{['Submitted','Acknowledged','Under Review','Assigned','In Progress','Resolved','Closed','Rejected'].map((item) => <option key={item}>{item}</option>)}</select><textarea aria-label={`Investigation note for ${complaint.complaintNumber}`} placeholder="Private investigation note" rows={2} value={draftNotes[complaint.id] || ''} onChange={(event) => setDraftNotes((previous) => ({ ...previous, [complaint.id]: event.target.value }))} /><label>Resolution evidence<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => { void readEvidence(complaint.id, event.target.files); event.currentTarget.value = ''; }} /></label>{(draftEvidence[complaint.id]?.length || 0) > 0 && <small>{draftEvidence[complaint.id].length} file(s) ready</small>}<button type="button" disabled={saving === complaint.id} onClick={() => void saveUpdate(complaint)}>{saving === complaint.id ? 'Saving…' : 'Save update'}</button></div></td></tr>) : <tr><td colSpan={5} className="empty">No assigned complaints match these filters.</td></tr>}</tbody></table></div>}
      <div className="pagination"><span>Page {data?.pagination.page ?? page} of {Math.max(1, data?.pagination.totalPages ?? 1)}</span><button disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button><button disabled={loading || page >= (data?.pagination.totalPages ?? 1)} onClick={() => setPage((value) => value + 1)}>Next</button></div>
    </section>
    <style jsx>{`
      .officer-dashboard{padding:24px;max-width:1500px;margin:0 auto;display:grid;gap:20px;color:var(--foreground)}.dash-header,.list-heading{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}.dash-header h1{font-size:24px;font-weight:800}.dash-header p,.list-heading p{color:var(--muted);font-size:13px;margin-top:3px}.refresh{display:flex;gap:8px;align-items:center;padding:9px 12px;border:1px solid var(--card-border);border-radius:9px;background:var(--card);color:var(--foreground)}.error{display:flex;gap:8px;align-items:center;padding:12px;border-radius:10px;background:var(--priority-high-bg);color:var(--priority-high)}.stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:12px}.metric{background:var(--card);border:1px solid var(--card-border);border-radius:13px;padding:16px;display:flex;gap:12px;align-items:center}.metric-icon{width:38px;height:38px;display:grid;place-items:center;border-radius:11px}.metric-icon :global(svg){width:19px;height:19px}.metric-value{font-size:24px;font-weight:800}.metric-label{font-size:12px;color:var(--muted)}.blue{background:#eff6ff;color:#2563eb}.amber{background:#fffbeb;color:#d97706}.violet{background:#f5f3ff;color:#7c3aed}.green{background:#ecfdf5;color:#059669}.red{background:#fef2f2;color:#dc2626}.personal-stats,.overdue-panel,.list-panel{border:1px solid var(--card-border);background:var(--card);border-radius:14px;padding:17px}.personal-stats{display:flex;align-items:center;gap:18px;flex-wrap:wrap}.personal-stats small{width:100%;color:var(--muted)}.overdue-panel{border-color:#fecaca;background:#fffafa}.overdue-panel h2,.list-heading h2{font-size:17px;font-weight:750}.overdue-panel ul{padding:0;list-style:none;display:grid;gap:8px;margin:12px 0 0}.overdue-panel li{display:flex;justify-content:space-between;gap:12px;font-size:13px}.overdue-panel li span{color:var(--priority-high)}.filters{display:flex;gap:8px;flex-wrap:wrap}.filters label{display:flex;gap:7px;align-items:center;padding:0 9px;border:1px solid var(--card-border);border-radius:8px}.filters input,.filters select,.update-form select,.update-form textarea{padding:8px;border:1px solid var(--card-border);border-radius:8px;background:var(--card);color:var(--foreground);font:inherit;font-size:12px}.filters label input{border:0;min-width:180px}.table-wrap{overflow:auto;margin-top:14px}.table-wrap table{width:100%;border-collapse:collapse;min-width:920px;font-size:12px}.table-wrap th,.table-wrap td{text-align:left;padding:11px 9px;border-bottom:1px solid var(--card-border);vertical-align:top}.table-wrap th{color:var(--muted);font-size:10px;text-transform:uppercase}.table-wrap td:first-child span,.table-wrap td:first-child small{display:block;margin-top:4px}.table-wrap td:first-child small{color:var(--muted)}.priority{font-weight:750}.p-high,.p-critical{color:#dc2626}.p-medium{color:#d97706}.p-low{color:#059669}.update-form{display:grid;gap:6px;min-width:190px}.update-form textarea{resize:vertical}.update-form label{display:grid;gap:4px;color:var(--muted);font-size:11px}.update-form label input{width:100%;font-size:10px}.update-form button,.pagination button{padding:7px 10px;border:1px solid var(--card-border);border-radius:8px;background:var(--primary);color:white;font-weight:650}.update-form button:disabled,.pagination button:disabled{opacity:.5}.pagination{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:12px;font-size:12px}.pagination span{margin-right:auto;color:var(--muted)}.pagination button{background:var(--card);color:var(--foreground)}.loading,.empty{text-align:center;color:var(--muted);padding:28px}@media(max-width:700px){.officer-dashboard{padding:14px}.overdue-panel li{display:grid}.personal-stats{gap:10px}}
    `}</style>
  </main>;
}

function Metric({ label, value, icon, color }: { label: string; value?: number; icon: React.ReactNode; color: string }) {
  return <div className="metric"><span className={`metric-icon ${color}`} aria-hidden="true">{icon}</span><div><div className="metric-value">{value ?? '—'}</div><div className="metric-label">{label}</div></div></div>;
}
