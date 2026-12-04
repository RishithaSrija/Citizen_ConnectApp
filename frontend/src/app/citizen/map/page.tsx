'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LocateFixed, Filter, RefreshCw, MapPin } from 'lucide-react';
import MapContainer, { MapComplaint } from '@/components/MapContainer';

const CATEGORIES = ['Roads and Infrastructure', 'Water Supply', 'Electricity', 'Sanitation', 'Waste Management', 'Public Safety', 'Drainage', 'Streetlights', 'Other'];
const STATUSES = ['Submitted', 'Acknowledged', 'Under Review', 'In Progress', 'Resolved', 'Closed'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
type Bounds = { north: number; south: number; east: number; west: number };

function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = (n: number) => n * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude), dLon = rad(b.longitude - a.longitude);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export default function CitizenMap() {
  const [complaints, setComplaints] = useState<MapComplaint[]>([]);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [center, setCenter] = useState<{ latitude: number; longitude: number } | undefined>();
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState('All');
  const [priority, setPriority] = useState('All');
  const [area, setArea] = useState('');
  const [areaQuery, setAreaQuery] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [nearbyCenter, setNearbyCenter] = useState<{ latitude: number; longitude: number } | null>(null);

  const updateBounds = useCallback((next: Bounds) => setBounds((previous) => {
    if (previous && Math.abs(previous.north - next.north) < 0.0001 && Math.abs(previous.south - next.south) < 0.0001
      && Math.abs(previous.east - next.east) < 0.0001 && Math.abs(previous.west - next.west) < 0.0001) return previous;
    setOffset(0);
    return next;
  }), []);

  useEffect(() => {
    if (!bounds) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ view: 'map', ...Object.fromEntries(Object.entries(bounds).map(([key, value]) => [key, String(value)])), limit: '150', offset: String(offset) });
      if (category !== 'All') params.set('category', category);
      if (status !== 'All') params.set('status', status);
      if (priority !== 'All') params.set('priority', priority);
      if (areaQuery) params.set('area', areaQuery);
      if (from) params.set('from', new Date(`${from}T00:00:00`).toISOString());
      if (to) params.set('to', new Date(`${to}T23:59:59.999`).toISOString());
      try {
        const response = await fetch(`/api/complaints?${params}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load map complaints.');
        setComplaints((previous) => offset === 0 ? data.complaints || [] : [...previous, ...(data.complaints || [])]);
        setHasMore(Boolean(data.hasMore));
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load map complaints.');
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [bounds, category, status, priority, areaQuery, from, to, offset]);

  const nearby = useMemo(() => nearbyCenter ? complaints.map((item) => ({ ...item, distance: distanceKm(nearbyCenter, item) }))
    .filter((item) => item.distance <= 5).sort((a, b) => a.distance - b.distance).slice(0, 6) : [], [complaints, nearbyCenter]);

  const findNearMe = () => {
    if (!navigator.geolocation) { setError('Location services are unavailable in this browser.'); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const point = { latitude: coords.latitude, longitude: coords.longitude };
      setCenter(point); setNearbyCenter(point); setOffset(0); setError('');
    }, () => setError('Could not access your location. Check browser permission and try again.'), { enableHighAccuracy: true, timeout: 12000 });
  };

  const resetFilters = () => { setCategory('All'); setStatus('All'); setPriority('All'); setArea(''); setAreaQuery(''); setFrom(''); setTo(''); setOffset(0); };

  return (
    <main style={{ display: 'grid', gap: 18 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div><h1 style={{ fontSize: 24, fontWeight: 800 }}>Civic issue map</h1><p style={{ color: 'var(--muted)', marginTop: 4 }}>Explore nearby reports and patterns across the community.</p></div>
        <button className="btn btn-primary" type="button" onClick={findNearMe} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><LocateFixed size={16} /> Find near me</button>
      </header>

      <section className="map-layout" style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 280px) minmax(0,1fr)', gap: 16, alignItems: 'start' }}>
        <aside style={{ border: '1px solid var(--card-border)', borderRadius: 14, padding: 18, background: 'var(--card)', display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><strong style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Filter size={16} /> Map filters</strong><button type="button" onClick={resetFilters} title="Reset filters"><RefreshCw size={15} /></button></div>
          <label>Category<select value={category} onChange={(event) => { setCategory(event.target.value); setOffset(0); }}><option>All</option>{CATEGORIES.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Priority<select value={priority} onChange={(event) => { setPriority(event.target.value); setOffset(0); }}><option>All</option>{PRIORITIES.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Status<select value={status} onChange={(event) => { setStatus(event.target.value); setOffset(0); }}><option>All</option>{STATUSES.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Area<input value={area} placeholder="Neighborhood or landmark" onChange={(event) => setArea(event.target.value)} onBlur={() => { setAreaQuery(area.trim()); setOffset(0); }} onKeyDown={(event) => { if (event.key === 'Enter') { setAreaQuery(area.trim()); setOffset(0); } }} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}><label>From<input type="date" value={from} onChange={(event) => { setFrom(event.target.value); setOffset(0); }} /></label><label>To<input type="date" value={to} onChange={(event) => { setTo(event.target.value); setOffset(0); }} /></label></div>
          <small style={{ color: 'var(--muted)' }}>Markers are approximate locations. The heat layer shows report density.</small>
        </aside>
        <div style={{ minWidth: 0, overflow: 'hidden', border: '1px solid var(--card-border)', borderRadius: 14, background: 'var(--card)' }}>
          <MapContainer complaints={complaints} selectedCategory={category} selectedStatus={status} selectedPriority={priority} initialCenter={center} onBoundsChange={updateBounds} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', color: 'var(--muted)', fontSize: 13 }}><span>{loading ? 'Updating map…' : `${complaints.length} approximate reports in this view`}</span>{hasMore && <button type="button" onClick={() => setOffset((value) => value + 150)}>Load more</button>}</div>
        </div>
      </section>
      {error && <p role="alert" style={{ color: '#b91c1c' }}>{error}</p>}

      {nearbyCenter && <section style={{ border: '1px solid var(--card-border)', borderRadius: 14, padding: 18, background: 'var(--card)' }}><h2 style={{ fontSize: 18, fontWeight: 700, display: 'flex', gap: 8, alignItems: 'center' }}><MapPin size={17} /> Nearby complaints within 5 km</h2>{nearby.length ? <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: 10 }}>{nearby.map((item) => <li key={item.id} style={{ padding: 12, border: '1px solid var(--card-border)', borderRadius: 10 }}><strong>{item.category}</strong><div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 5 }}>{item.status} · {item.priority} · {item.distance.toFixed(1)} km</div></li>)}</ul> : <p style={{ marginTop: 10, color: 'var(--muted)' }}>No nearby complaints are visible with the current filters.</p>}</section>}

      <section style={{ display: 'flex', gap: 16, flexWrap: 'wrap', color: 'var(--muted)', fontSize: 12 }}><span>Marker fill = category</span><span>Red outline = new/review</span><span>Blue outline = in progress</span><span>Green outline = resolved</span><span>Heat = density</span></section>
      <style jsx>{`aside label { display:grid; gap:5px; font-size:12px; font-weight:650; color:var(--muted); } aside select, aside input { width:100%; padding:8px 9px; border:1px solid var(--card-border); border-radius:8px; background:var(--background); color:var(--foreground); font-size:13px; } @media(max-width:800px){.map-layout{grid-template-columns:1fr!important;} }`}</style>
    </main>
  );
}
