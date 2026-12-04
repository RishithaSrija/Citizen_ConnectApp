'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { Complaint } from '@/types';
import StatusBadge from '@/components/StatusBadge';
import { Search, AlertCircle, ChevronDown } from 'lucide-react';

const STATUS_OPTIONS = ['All', 'Submitted', 'Acknowledged', 'Under Review', 'Assigned', 'In Progress', 'Resolved', 'Closed', 'Rejected'];

export default function OfficerComplaintsPage() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [updating, setUpdating] = useState<string | null>(null);
  const [statusDrafts, setStatusDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [evidenceDrafts, setEvidenceDrafts] = useState<Record<string, string[]>>({});
  const [updateError, setUpdateError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/api/complaints');
      if (res.ok) {
        const data = await res.json();
        setComplaints(data.complaints ?? data.data ?? []);
      } else {
        setError('Failed to load complaints.');
      }
    } catch {
      setError('Connection error.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleStatusUpdate = async (id: string, currentStatus: string) => {
    setUpdating(id);
    setUpdateError('');
    try {
      const complaint = complaints.find(item => item.id === id);
      if (!complaint) return;
      const res = await apiFetch(`/api/complaints/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: statusDrafts[id] || currentStatus,
          investigationNote: noteDrafts[id]?.trim() || undefined,
          resolutionEvidence: evidenceDrafts[id] || [],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setComplaints(prev => prev.map(c => c.id === id ? data.complaint : c));
        setStatusDrafts(prev => { const next = { ...prev }; delete next[id]; return next; });
        setNoteDrafts(prev => ({ ...prev, [id]: '' }));
        setEvidenceDrafts(prev => ({ ...prev, [id]: [] }));
      } else {
        const data = await res.json();
        setUpdateError(data.error || 'Update failed.');
      }
    } catch {
      setUpdateError('Connection error.');
    } finally {
      setUpdating(null);
    }
  };

  const handleEvidenceFiles = async (id: string, files: FileList | null) => {
    if (!files?.length) return;
    const selected = Array.from(files);
    if (selected.length + (evidenceDrafts[id]?.length || 0) > 4) {
      setUpdateError('You can attach up to four resolution images.');
      return;
    }
    if (selected.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024)) {
      setUpdateError('Resolution evidence must be JPG, PNG or WebP images under 2 MB each.');
      return;
    }
    try {
      const encoded = await Promise.all(selected.map(file => new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Unable to read image.'));
        reader.onerror = () => reject(new Error('Unable to read image.'));
        reader.readAsDataURL(file);
      })));
      setEvidenceDrafts(prev => ({ ...prev, [id]: [...(prev[id] || []), ...encoded] }));
      setUpdateError('');
    } catch {
      setUpdateError('Unable to read the selected image.');
    }
  };

  const filtered = complaints
    .filter(c => statusFilter === 'All' || c.status === statusFilter)
    .filter(c =>
      search === '' ||
      c.title.toLowerCase().includes(search.toLowerCase()) ||
      c.location?.toLowerCase().includes(search.toLowerCase()) ||
      (c.complaintNumber ?? '').toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div className="page-content">
      <div className="page-header">
        <h1 className="page-title">Manage Complaints</h1>
        <p className="page-subtitle">Review and update status for complaints in your department.</p>
      </div>

      <div className="filters-row">
        <div className="search-wrap">
          <Search className="search-icon" size={15} />
          <input
            type="text"
            placeholder="Search by title, location or ID…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="search-input"
          />
        </div>
        <div className="filter-select-wrap">
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="filter-select"
          >
            {STATUS_OPTIONS.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <ChevronDown className="select-chevron" size={14} />
        </div>
      </div>

      {error && (
        <div className="error-banner"><AlertCircle size={15} /> {error}</div>
      )}
      {updateError && (
        <div className="error-banner"><AlertCircle size={15} /> {updateError}</div>
      )}

      {loading ? (
        <div className="loading-row"><div className="map-spinner" /></div>
      ) : (
        <div className="complaints-table-wrap">
          <table className="complaints-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Title</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Update Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="empty-cell">No complaints match your filters.</td></tr>
              ) : (
                filtered.map(c => (
                  <tr key={c.id}>
                    <td className="id-cell">{c.complaintNumber ?? c.id.slice(0, 8)}</td>
                    <td>
                      <div className="title-cell">{c.title}</div>
                      <div className="location-cell">{c.location}</div>
                    </td>
                    <td>{c.category}</td>
                    <td>
                      <span className={`priority-pill priority-${c.priority.toLowerCase()}`}>
                        {c.priority}
                      </span>
                    </td>
                    <td><StatusBadge value={c.status} /></td>
                    <td>
                      <select
                        className="inline-status-select"
                        value={statusDrafts[c.id] || c.status}
                        disabled={updating === c.id}
                        onChange={e => setStatusDrafts(prev => ({ ...prev, [c.id]: e.target.value }))}
                      >
                        {STATUS_OPTIONS.filter(s => s !== 'All').map(s => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                      <div className="staff-update-controls">
                        <textarea aria-label={`Investigation note for ${c.complaintNumber || c.title}`} placeholder="Private investigation note" rows={2} value={noteDrafts[c.id] || ''} onChange={e => setNoteDrafts(prev => ({ ...prev, [c.id]: e.target.value }))} />
                        <label className="evidence-label">Resolution evidence<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e => { void handleEvidenceFiles(c.id, e.target.files); e.currentTarget.value = ''; }} /></label>
                        {(evidenceDrafts[c.id]?.length || 0) > 0 && <small>{evidenceDrafts[c.id].length} image(s) ready to upload</small>}
                        <button className="btn btn-primary staff-save" type="button" disabled={updating === c.id} onClick={() => handleStatusUpdate(c.id, c.status)}>{updating === c.id ? 'Saving…' : 'Save update'}</button>
                      </div>
                    </td>
                    <td>{new Date(c.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <style jsx>{`
        .page-content { padding: 24px; max-width: 1200px; margin: 0 auto; }
        .page-header { margin-bottom: 20px; }
        .page-title { font-size: 22px; font-weight: 800; color: var(--foreground); margin: 0 0 4px; }
        .page-subtitle { font-size: 13px; color: var(--muted); }
        .filters-row { display: flex; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
        .search-wrap { position: relative; flex: 1; min-width: 200px; }
        .search-icon { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--muted); }
        .search-input { width: 100%; padding: 9px 12px 9px 36px; border: 1px solid var(--card-border); border-radius: var(--radius-md); background: var(--card); color: var(--foreground); font-size: 13px; }
        .filter-select-wrap { position: relative; }
        .filter-select { appearance: none; padding: 9px 32px 9px 12px; border: 1px solid var(--card-border); border-radius: var(--radius-md); background: var(--card); color: var(--foreground); font-size: 13px; cursor: pointer; }
        .select-chevron { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); color: var(--muted); pointer-events: none; }
        .error-banner { background: var(--priority-high-bg); color: var(--priority-high); padding: 10px 16px; border-radius: var(--radius-md); display: flex; align-items: center; gap: 8px; font-size: 13px; margin-bottom: 12px; }
        .loading-row { display: flex; justify-content: center; padding: 40px; }
        .complaints-table-wrap { background: var(--card); border: 1px solid var(--card-border); border-radius: var(--radius-lg); overflow: auto; }
        .complaints-table { width: 100%; border-collapse: collapse; font-size: 13px; }
        .complaints-table th { padding: 11px 14px; text-align: left; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); border-bottom: 1px solid var(--card-border); }
        .complaints-table td { padding: 11px 14px; border-bottom: 1px solid var(--card-border); color: var(--foreground); }
        .complaints-table tr:last-child td { border-bottom: none; }
        .id-cell { font-family: monospace; font-size: 11px; color: var(--muted); }
        .title-cell { font-weight: 600; }
        .location-cell { font-size: 11px; color: var(--muted); margin-top: 2px; }
        .empty-cell { text-align: center; color: var(--muted); padding: 32px; }
        .priority-pill { display: inline-block; padding: 2px 8px; border-radius: 100px; font-size: 11px; font-weight: 700; }
        .priority-high, .priority-critical { background: var(--priority-high-bg); color: var(--priority-high); }
        .priority-medium { background: var(--priority-medium-bg); color: var(--priority-medium); }
        .priority-low { background: var(--priority-low-bg); color: var(--priority-low); }
        .inline-status-select { padding: 5px 8px; border: 1px solid var(--card-border); border-radius: var(--radius-sm); background: var(--background); color: var(--foreground); font-size: 12px; cursor: pointer; }
        .inline-status-select:disabled { opacity: 0.5; cursor: not-allowed; }
        .staff-update-controls { display: grid; gap: 6px; min-width: 180px; margin-top: 8px; }
        .staff-update-controls textarea { width: 100%; resize: vertical; padding: 6px; border: 1px solid var(--card-border); border-radius: var(--radius-sm); background: var(--card); color: var(--foreground); font: inherit; font-size: 11px; }
        .evidence-label { font-size: 10px; color: var(--muted); display: grid; gap: 3px; }
        .evidence-label input { width: 100%; font-size: 10px; }
        .staff-save { padding: 5px 8px; font-size: 11px; }
      `}</style>
    </div>
  );
}
