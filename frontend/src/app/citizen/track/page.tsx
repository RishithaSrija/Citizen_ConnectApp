'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, ChevronUp, Plus, Sparkles, MapPin, Briefcase, Calendar, Clock, AlertCircle, Search, CheckCircle2 } from 'lucide-react';
import { Complaint } from '@/lib/db';

export default function TrackGrievance() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetId = searchParams.get('id');

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'All' | 'Open' | 'Resolved'>('All');
  const [ticketSearch, setTicketSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  
  // Accordion expanded card IDs
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadComplaints() {
      try {
        const res = await fetch('/api/complaints');
        if (res.ok) {
          const data = await res.json();
          const list = data.complaints || [];
          setComplaints(list);
          
          // Auto expand target ID if provided
          if (targetId) {
            setExpandedIds([targetId]);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadComplaints();
  }, [targetId]);

  const toggleExpand = (id: string) => {
    setExpandedIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const getStitchCategoryTag = (category: string) => {
    switch (category) {
      case 'Roads':
      case 'Roads and Infrastructure':
        return 'Infrastructure';
      case 'Water Supply':
      case 'Electricity':
      case 'Streetlights':
      case 'Street Lights':
        return 'Utilities';
      case 'Sanitation':
      case 'Waste Management':
      case 'Drainage':
      case 'Environment':
        return 'Public Space';
      default:
        return 'General';
    }
  };

  const getCategoryImage = (category: string) => {
    switch (category) {
      case 'Roads':
        return 'https://images.unsplash.com/photo-1515162305285-0293e4767cc2?auto=format&fit=crop&q=80&w=120';
      case 'Street Lights':
      case 'Electricity':
        return 'https://images.unsplash.com/photo-1478760329108-5c3ed9d495a0?auto=format&fit=crop&q=80&w=120';
      case 'Water Supply':
        return 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&q=80&w=120';
      case 'Sanitation':
        return 'https://images.unsplash.com/photo-1616979266853-9307bdf10e6e?auto=format&fit=crop&q=80&w=120';
      default:
        return 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&q=80&w=120';
    }
  };

  // Run filters
  const filtered = complaints.filter(c => {
    if (filter === 'Resolved') {
      if (!['Resolved', 'Closed'].includes(c.status)) return false;
    }
    if (filter === 'Open') {
      if (!['Submitted', 'Acknowledged', 'Under Review', 'Assigned', 'In Progress'].includes(c.status)) return false;
    }
    if (ticketSearch && !(c.complaintNumber || '').toLowerCase().includes(ticketSearch.trim().toLowerCase())) return false;
    if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
    if (statusFilter !== 'All' && c.status !== statusFilter) return false;
    return true;
  });

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Header section */}
      <div className="track-header-row-stitch">
        <div className="track-header-titles">
          <h1 className="track-title-stitch">Issue Tracking</h1>
          <p className="track-sub-stitch">Monitor the progress of your submitted civic reports.</p>
        </div>
        <button className="btn btn-primary" onClick={() => router.push('/citizen/report')} style={{ padding: '10px 18px', gap: '6px' }}>
          <Plus size={16} />
          <span>New Report</span>
        </button>
      </div>

      {/* Filter toolbar */}
      <div className="track-filter-toolbar-stitch">
        <button className={`filter-tab-btn-stitch ${filter === 'All' ? 'active' : ''}`} onClick={() => setFilter('All')}>
          All
        </button>
        <button className={`filter-tab-btn-stitch ${filter === 'Open' ? 'active' : ''}`} onClick={() => setFilter('Open')}>
          Open
        </button>
        <button className={`filter-tab-btn-stitch ${filter === 'Resolved' ? 'active' : ''}`} onClick={() => setFilter('Resolved')}>
          Resolved
        </button>
      </div>

      <div className="complaint-search-filters">
        <label className="ticket-search"><Search size={16} /><input aria-label="Search by ticket ID" value={ticketSearch} onChange={e => setTicketSearch(e.target.value)} placeholder="Search by ticket ID" /></label>
        <select aria-label="Filter by category" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}>
          <option value="All">All categories</option>
          {['Roads and Infrastructure', 'Water Supply', 'Electricity', 'Sanitation', 'Waste Management', 'Public Safety', 'Drainage', 'Streetlights', 'Other'].map(value => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Filter by status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="All">All statuses</option>
          {['Submitted', 'Acknowledged', 'Under Review', 'In Progress', 'Resolved', 'Closed', 'Rejected'].map(value => <option key={value}>{value}</option>)}
        </select>
      </div>

      {error && (
        <div className="form-error-banner animate-fade-in">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Issues feed index */}
      <div className="track-feed-list-stitch">
        {loading ? (
          <div className="loader-box-stitch">
            <div className="map-spinner" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-feed-box-stitch">
            <p>No complaints match your current filter.</p>
          </div>
        ) : (
          filtered.map((c) => {
            const isExpanded = expandedIds.includes(c.id);
            return (
              <div key={c.id} className="track-card-stitch" onClick={() => toggleExpand(c.id)}>
                <div className="card-top-summary-stitch">
                  <div className="card-thumb-stitch">
                    <img src={getCategoryImage(c.category)} alt="Thumbnail" />
                  </div>
                  
                  <div className="card-body-details-stitch">
                    <div className="card-badge-row-stitch">
                      <span className="card-category-tag-stitch">{getStitchCategoryTag(c.category)}</span>
                      <span className="card-id-text-stitch">Ticket: {c.complaintNumber || c.id}</span>
                      <div className="card-chevron-stitch">
                        {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                      </div>
                    </div>

                    <h3 className="card-title-text-stitch">{c.title}</h3>

                    <div className="current-status-line">Current status: <strong>{c.status}</strong></div>
                  </div>
                </div>

                {/* Collapsible Accordion details inside card */}
                {isExpanded && (
                  <div className="card-expanded-drawer-stitch animate-fade-in" onClick={e => e.stopPropagation()}>
                    <div className="expanded-details-grid-stitch">
                      
                      {/* Left: details log */}
                      <div className="expanded-log-details">
                        <div className="exp-meta-group">
                          <span className="exp-lbl"><MapPin size={12} /><span>Location Address</span></span>
                          <span className="exp-val">{c.location}</span>
                        </div>
                        
                        <div className="exp-meta-group">
                          <span className="exp-lbl"><Briefcase size={12} /><span>Assigned Department</span></span>
                          <span className="exp-val">{c.department}</span>
                        </div>
                        {c.assignedOfficer?.name && <div className="exp-meta-group"><span className="exp-lbl"><Briefcase size={12} /><span>Assigned Officer</span></span><span className="exp-val">{c.assignedOfficer.name}</span></div>}

                        <div className="exp-meta-group">
                          <span className="exp-lbl"><Clock size={12} /><span>Estimated Resolution Time</span></span>
                          <span className="exp-val">{c.estimatedResolutionTime || 'Awaiting dispatch details'}</span>
                        </div>

                        <div className="exp-meta-group">
                          <span className="exp-lbl"><Calendar size={12} /><span>Timeline details</span></span>
                          <span className="exp-val">Submitted on {new Date(c.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>

                      {/* Right: Notes */}
                      <div className="expanded-notes-details">
                        <h4 className="notes-header-stitch">Grievance Description</h4>
                        <p className="description-p-stitch">{c.description}</p>
                        {c.images?.length > 0 && <div className="citizen-images"><strong>Supporting images</strong><div>{c.images.map((url, index) => <a key={`${url}-${index}`} href={url} target="_blank" rel="noreferrer"><img src={url} alt={`Complaint evidence ${index + 1}`} /></a>)}</div></div>}
                        
                        {c.aiSummary && (
                          <div className="ai-digest-box-stitch">
                            <div className="ai-title-stitch">
                              <Sparkles size={11} />
                              <span>AI DIGEST REPORT</span>
                            </div>
                            <p className="ai-text-stitch">"{c.aiSummary.summary}"</p>
                          </div>
                        )}

                        <div className="history-timeline" aria-label="Complaint status history">
                          <h4 className="notes-header-stitch">Progress history</h4>
                          {(c.statusUpdates || []).map((update, index) => (
                            <div className="history-entry" key={update.id || `${update.timestamp}-${index}`}>
                              <span className="history-marker"><CheckCircle2 size={15} /></span>
                              <div><strong>{update.newStatus || update.status}</strong>
                                {update.previousStatus && update.previousStatus !== update.newStatus && <small className="history-transition">{update.previousStatus} → {update.newStatus}</small>}
                                {update.remarks && <p>{update.remarks}</p>}
                                <small>{update.updatedBy} · {new Date(update.timestamp).toLocaleString()}</small>
                              </div>
                            </div>
                          ))}
                          {c.resolutionEvidence?.length ? <div className="resolution-evidence"><strong>Resolution evidence</strong><div>{c.resolutionEvidence.map((url, index) => <a key={`${url}-${index}`} href={url} target="_blank" rel="noreferrer">View image {index + 1}</a>)}</div></div> : null}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <style jsx>{`
        .complaint-search-filters { display: flex; gap: 10px; flex-wrap: wrap; }
        .complaint-search-filters select, .ticket-search { min-height: 40px; border: 1px solid var(--card-border); border-radius: var(--radius-md); background: var(--card); color: var(--foreground); padding: 0 12px; }
        .ticket-search { flex: 1; min-width: 220px; display: flex; align-items: center; gap: 8px; }
        .ticket-search input { width: 100%; border: 0; outline: 0; background: transparent; color: inherit; }
        .current-status-line { margin-top: 8px; font-size: 13px; color: var(--muted); }
        .history-timeline { display: grid; gap: 12px; margin-top: 18px; }
        .history-entry { display: flex; align-items: flex-start; gap: 10px; border-left: 2px solid var(--primary-light); padding: 0 0 4px 10px; }
        .history-marker { color: var(--primary); }
        .history-entry p { margin: 4px 0; color: var(--foreground); font-size: 13px; }
        .history-entry small { color: var(--muted); }
        .resolution-evidence { display: grid; gap: 6px; }
        .resolution-evidence div { display: flex; gap: 12px; flex-wrap: wrap; }
        .citizen-images { display: grid; gap: 8px; margin-top: 16px; }
        .citizen-images div { display: flex; gap: 8px; flex-wrap: wrap; }
        .citizen-images img { width: 84px; height: 84px; object-fit: cover; border-radius: var(--radius-sm); }
        .history-transition { display: block; margin-top: 3px; color: var(--muted); }
        .track-header-row-stitch {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 16px;
          flex-wrap: wrap;
        }

        .track-title-stitch {
          font-size: 26px;
          font-weight: 800;
          color: var(--foreground);
          letter-spacing: -0.02em;
        }

        .track-sub-stitch {
          font-size: 14px;
          color: var(--muted);
          line-height: 1.5;
          margin-top: 4px;
        }

        /* Filter Toolbar */
        .track-filter-toolbar-stitch {
          display: flex;
          background-color: #F1F5F9;
          padding: 4px;
          border-radius: var(--radius-md);
          gap: 4px;
          width: fit-content;
        }

        .filter-tab-btn-stitch {
          background: none;
          border: none;
          padding: 6px 20px;
          border-radius: var(--radius-sm);
          font-size: 13px;
          font-weight: 700;
          color: var(--muted);
          cursor: pointer;
          transition: all var(--transition-fast);
        }

        .filter-tab-btn-stitch.active {
          background-color: var(--card);
          color: var(--primary);
          box-shadow: var(--shadow-sm);
        }

        .track-feed-list-stitch {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .loader-box-stitch {
          height: 200px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .empty-feed-box-stitch {
          border: 2px dashed var(--card-border);
          border-radius: var(--radius-md);
          padding: 40px 16px;
          text-align: center;
          color: var(--muted);
          font-size: 13px;
        }

        .track-card-stitch {
          background-color: var(--card);
          border: 1px solid var(--card-border);
          border-radius: var(--radius-lg);
          padding: 20px;
          box-shadow: var(--shadow-sm);
          cursor: pointer;
          transition: all var(--transition-fast);
        }

        .track-card-stitch:hover {
          border-color: var(--primary);
          box-shadow: var(--shadow-md);
        }

        .card-top-summary-stitch {
          display: flex;
          gap: 20px;
        }

        @media (max-width: 600px) {
          .card-top-summary-stitch {
            flex-direction: column;
            gap: 12px;
          }
        }

        .card-thumb-stitch {
          width: 80px;
          height: 80px;
          border-radius: var(--radius-md);
          overflow: hidden;
          flex-shrink: 0;
          border: 1px solid var(--card-border);
        }

        .card-thumb-stitch img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .card-body-details-stitch {
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .card-badge-row-stitch {
          display: flex;
          align-items: center;
          gap: 10px;
          position: relative;
        }

        .card-category-tag-stitch {
          font-size: 11px;
          font-weight: 800;
          color: #10B981;
          background-color: #E2FBF0;
          padding: 2px 8px;
          border-radius: var(--radius-sm);
          text-transform: uppercase;
        }

        .card-id-text-stitch {
          font-size: 11px;
          color: var(--muted);
          font-weight: 600;
        }

        .card-chevron-stitch {
          margin-left: auto;
          color: var(--muted);
        }

        .card-title-text-stitch {
          font-size: 16px;
          font-weight: 800;
          color: var(--foreground);
          letter-spacing: -0.01em;
          margin-bottom: 8px;
        }

        /* Stepper nodes styling */
        .card-progress-stepper-stitch {
          position: relative;
          width: 100%;
          padding-top: 6px;
        }

        .stepper-nodes-line {
          position: absolute;
          left: 10px;
          right: 10px;
          top: 13px;
          height: 2px;
          background-color: var(--card-border);
          z-index: 1;
        }

        .line-connector {
          height: 100%;
          background-color: var(--primary);
          transition: width 0.4s ease;
        }

        .stepper-nodes-row {
          display: flex;
          justify-content: space-between;
          position: relative;
          z-index: 2;
        }

        .stepper-node {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 4px;
        }

        .node-circle {
          width: 16px;
          height: 16px;
          border-radius: var(--radius-full);
          background-color: var(--card);
          border: 2px solid var(--card-border);
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          font-size: 8px;
          transition: all var(--transition-fast);
        }

        .node-circle.done {
          background-color: var(--primary);
          border-color: var(--primary);
        }

        .node-circle.inprogress {
          border-color: var(--primary);
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .inner-dot-stitch {
          width: 6px;
          height: 6px;
          border-radius: var(--radius-full);
          background-color: var(--primary);
        }

        .node-label {
          font-size: 10px;
          color: var(--muted);
          font-weight: 700;
        }

        .node-label.active {
          color: var(--foreground);
        }

        /* Accordion Expanded drawer */
        .card-expanded-drawer-stitch {
          border-top: 1px solid var(--card-border);
          margin-top: 16px;
          padding-top: 16px;
          cursor: default;
        }

        .expanded-details-grid-stitch {
          display: grid;
          grid-template-columns: 1.2fr 1.5fr;
          gap: 24px;
        }

        @media (max-width: 800px) {
          .expanded-details-grid-stitch {
            grid-template-columns: 1fr;
          }
        }

        .expanded-log-details {
          display: flex;
          flex-direction: column;
          gap: 12px;
          border-right: 1px solid var(--card-border);
          padding-right: 16px;
        }

        @media (max-width: 800px) {
          .expanded-log-details {
            border-right: none;
            padding-right: 0;
            border-bottom: 1px solid var(--card-border);
            padding-bottom: 16px;
          }
        }

        .exp-meta-group {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .exp-lbl {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 700;
          color: var(--muted);
          text-transform: uppercase;
        }

        .exp-lbl :global(svg) {
          color: var(--primary);
        }

        .exp-val {
          font-size: 13.5px;
          font-weight: 700;
          color: var(--foreground);
        }

        .expanded-notes-details {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .notes-header-stitch {
          font-size: 12px;
          font-weight: 700;
          color: var(--muted);
          text-transform: uppercase;
        }

        .description-p-stitch {
          font-size: 13.5px;
          color: var(--foreground);
          line-height: 1.5;
        }

        .ai-digest-box-stitch {
          background-color: rgba(22, 93, 255, 0.03);
          border: 1px dashed rgba(22, 93, 255, 0.25);
          border-radius: var(--radius-md);
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .ai-title-stitch {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 10px;
          font-weight: 800;
          color: var(--primary);
          letter-spacing: 0.02em;
        }

        .ai-text-stitch {
          font-size: 12.5px;
          font-style: italic;
          color: var(--foreground);
        }

        .admin-timeline-notes-stitch {
          background-color: var(--card-hover);
          padding: 12px;
          border-radius: var(--radius-md);
          border: 1px solid var(--card-border);
        }

        .notes-tag-stitch {
          font-size: 11.5px;
          font-weight: 700;
          color: var(--foreground);
        }

        .notes-p-stitch {
          font-size: 12.5px;
          color: var(--muted);
          line-height: 1.4;
          margin-top: 2px;
        }

        .btn-close-ticket-stitch {
          background-color: var(--status-resolved) !important;
          color: white !important;
          padding: 8px 14px;
          font-size: 12.5px;
          width: fit-content;
        }

        .btn-close-ticket-stitch:hover {
          background-color: hsl(142, 76%, 30%) !important;
        }

        .form-error-banner {
          background-color: var(--priority-high-bg);
          color: var(--priority-high);
          padding: 12px 16px;
          border-radius: var(--radius-md);
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 13.5px;
          font-weight: 600;
        }
      `}</style>
    </div>
  );
}
