'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';

type PublicAnalytics = {
  totals: { total: number; resolved: number; pending: number; resolutionPercentage: number; definition: string };
  monthlyTrends: { month: string; complaints: number }[];
  categories: { name: string; count: number }[];
  departments: { name: string; complaints: number; resolved: number; resolutionRate: number }[];
  geographicDistribution: { latitude: number; longitude: number; count: number }[];
  privacy: string;
};
type LoadState = 'loading' | 'ready' | 'empty' | 'error';

function Panel({ title, state, children, onRetry }: { title: string; state: LoadState; children: React.ReactNode; onRetry: () => void }) {
  return <section className="transparency-panel" aria-labelledby={title.replaceAll(' ', '-') }>
    <h2 id={title.replaceAll(' ', '-')}>{title}</h2>
    {state === 'loading' ? <p role="status" className="analytics-state">Loading this section…</p>
      : state === 'error' ? <div className="analytics-state"><p>Could not load this section.</p><button onClick={onRetry}>Retry</button></div>
      : state === 'empty' ? <p className="analytics-state">There is not enough published data for this section yet.</p>
      : children}
  </section>;
}

function Bars({ rows, label }: { rows: { name: string; count: number }[]; label: string }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return <div className="analytics-bars" aria-label={label}>{rows.map((row) => <div className="analytics-bar-row" key={row.name}>
    <span>{row.name}</span><div className="analytics-bar-track"><div className="analytics-bar-fill" style={{ width: `${Math.max(3, row.count / max * 100)}%` }} /></div><strong>{row.count.toLocaleString()}</strong>
  </div>)}</div>;
}

export default function TransparencyPage() {
  const [data, setData] = useState<PublicAnalytics | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const load = async () => {
    setState('loading');
    try {
      const response = await fetch('/api/analytics/public', { cache: 'no-store' });
      if (!response.ok) throw new Error('Unavailable');
      const json = await response.json();
      const result = json.data as PublicAnalytics;
      setData(result);
      setState(result.totals.total ? 'ready' : 'empty');
    } catch { setState('error'); }
  };
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, []);
  const retry = () => void load();
  const sectionState = (rows?: unknown[]) => state === 'ready' && rows?.length === 0 ? 'empty' : state;

  return <main className="transparency-page">
    <header className="transparency-header">
      <Link href="/" className="transparency-back"><ArrowLeft size={17} /> Citizen Connect</Link>
      <button className="transparency-refresh" onClick={retry} aria-label="Refresh analytics"><RefreshCw size={16} /> Refresh</button>
    </header>
    <div className="transparency-intro"><span className="transparency-kicker">PUBLIC TRANSPARENCY</span><h1>Community service dashboard</h1><p>Aggregated complaint and resolution statistics. No citizen profiles, contact information, addresses, or complaint descriptions are published.</p></div>
    <Panel title="Complaint overview" state={sectionState(data ? [data.totals.total] : undefined)} onRetry={retry}>
      {data && <div className="transparency-kpis">
        <article><span>Total complaints</span><strong>{data.totals.total.toLocaleString()}</strong></article>
        <article><span>Resolved / closed</span><strong>{data.totals.resolved.toLocaleString()}</strong></article>
        <article><span>Pending</span><strong>{data.totals.pending.toLocaleString()}</strong></article>
        <article><span>Resolution rate</span><strong>{data.totals.resolutionPercentage}%</strong></article>
      </div>}
      {data && <p className="analytics-footnote">{data.totals.definition}</p>}
    </Panel>
    <div className="transparency-grid">
      <Panel title="Monthly complaints" state={sectionState(data?.monthlyTrends)} onRetry={retry}>
        {data && <Bars rows={data.monthlyTrends.map((row) => ({ name: new Date(`${row.month}-01T00:00:00`).toLocaleDateString(undefined, { month: 'short', year: '2-digit' }), count: row.complaints }))} label="Complaints reported by month" />}
      </Panel>
      <Panel title="Complaint categories" state={sectionState(data?.categories)} onRetry={retry}>
        {data && <Bars rows={data.categories} label="Complaint counts by category" />}
      </Panel>
      <Panel title="Department resolution" state={sectionState(data?.departments)} onRetry={retry}>
        {data && <div className="analytics-table-wrap"><table><thead><tr><th>Department</th><th>Complaints</th><th>Resolved</th><th>Resolution rate</th></tr></thead><tbody>{data.departments.map((row) => <tr key={row.name}><td>{row.name}</td><td>{row.complaints.toLocaleString()}</td><td>{row.resolved.toLocaleString()}</td><td>{row.resolutionRate}%</td></tr>)}</tbody></table></div>}
      </Panel>
      <Panel title="Approximate geographic distribution" state={sectionState(data?.geographicDistribution)} onRetry={retry}>
        {data && <><div className="public-density-grid" role="img" aria-label={`${data.geographicDistribution.length} coarse geographic cells with at least five complaints`}>
          {data.geographicDistribution.slice(0, 80).map((cell) => {
            const lats = data.geographicDistribution.map((item) => item.latitude); const lons = data.geographicDistribution.map((item) => item.longitude);
            const latRange = Math.max(.1, Math.max(...lats) - Math.min(...lats)); const lonRange = Math.max(.1, Math.max(...lons) - Math.min(...lons));
            const left = 7 + (cell.longitude - Math.min(...lons)) / lonRange * 86;
            const top = 8 + (Math.max(...lats) - cell.latitude) / latRange * 82;
            return <span key={`${cell.latitude}-${cell.longitude}`} title={`${cell.count} complaints in an approximate area`} style={{ opacity: Math.min(.95, .25 + cell.count / Math.max(8, ...data.geographicDistribution.map((item) => item.count)) * .7), left: `${left}%`, top: `${top}%` }} />;
          })}
        </div><p className="analytics-footnote">Each dot represents a coarse area containing at least five complaints. Coordinates are approximate.</p></>}
      </Panel>
    </div>
    <footer className="transparency-footer">{data?.privacy ?? 'Public data is aggregated and privacy-protected.'}</footer>
    <style jsx global>{`
      .transparency-page{min-height:100vh;background:var(--background);padding:28px clamp(18px,4vw,64px) 48px;color:var(--foreground)}
      .transparency-header{display:flex;justify-content:space-between;align-items:center;max-width:1240px;margin:0 auto 44px}
      .transparency-back,.transparency-refresh{display:inline-flex;align-items:center;gap:9px;color:var(--primary);font-size:14px;font-weight:700;text-decoration:none}
      .transparency-refresh{background:var(--card);border:1px solid var(--card-border);border-radius:10px;padding:10px 14px;cursor:pointer}
      .transparency-intro,.transparency-panel,.transparency-footer{max-width:1240px;margin-left:auto;margin-right:auto}
      .transparency-intro{margin-bottom:28px}.transparency-kicker{font-size:12px;letter-spacing:.13em;font-weight:800;color:var(--primary)}
      .transparency-page h1{font-size:clamp(30px,4vw,46px);line-height:1.1;letter-spacing:-.04em;margin:12px 0}
      .transparency-intro p,.analytics-footnote,.transparency-footer{color:var(--muted);line-height:1.55;font-size:14px}
      .transparency-panel{background:var(--card);border:1px solid var(--card-border);border-radius:16px;padding:24px;margin-bottom:20px;box-shadow:var(--shadow-sm)}
      .transparency-panel h2{font-size:18px;margin:0 0 20px}.transparency-grid{max-width:1240px;margin:0 auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 20px}
      .transparency-grid .transparency-panel{width:100%;max-width:none}.transparency-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
      .transparency-kpis article{border:1px solid var(--card-border);border-radius:12px;padding:17px;display:flex;flex-direction:column;gap:10px}
      .transparency-kpis span{color:var(--muted);font-size:13px}.transparency-kpis strong{font-size:27px;color:var(--primary)}
      .analytics-bars{display:flex;flex-direction:column;gap:16px}.analytics-bar-row{display:grid;grid-template-columns:minmax(100px,1fr) minmax(80px,2fr) auto;gap:12px;align-items:center;font-size:13px}
      .analytics-bar-track{height:10px;background:var(--muted-light);border-radius:99px;overflow:hidden}.analytics-bar-fill{height:100%;background:linear-gradient(90deg,var(--primary),var(--accent));border-radius:99px}
      .analytics-table-wrap{overflow:auto}.transparency-page table{width:100%;border-collapse:collapse;font-size:13px;text-align:left}.transparency-page th,.transparency-page td{padding:11px;border-bottom:1px solid var(--card-border)}.transparency-page th{color:var(--muted)}
      .public-density-grid{height:220px;background:linear-gradient(145deg,#eef5ff,#f4f8f8);border:1px solid var(--card-border);border-radius:12px;position:relative;overflow:hidden}
      .public-density-grid span{position:absolute;width:13px;height:13px;border-radius:50%;background:#e05e38;box-shadow:0 0 0 7px rgba(224,94,56,.12)}
      .analytics-state{min-height:90px;display:grid;place-content:center;justify-items:center;gap:10px;color:var(--muted)}.analytics-state button{padding:7px 14px}
      .transparency-footer{padding:8px 0 22px}
      @media(max-width:760px){.transparency-grid{grid-template-columns:1fr}.transparency-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.transparency-panel{padding:18px}.transparency-header{margin-bottom:30px}}
    `}</style>
  </main>;
}
