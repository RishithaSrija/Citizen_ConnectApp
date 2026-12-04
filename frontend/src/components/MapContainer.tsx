'use client';

import React, { useEffect, useId, useRef, useState } from 'react';

export interface MapComplaint {
  id: string;
  category: string;
  priority: string;
  status: string;
  latitude: number;
  longitude: number;
  createdAt: string;
}

interface MapContainerProps {
  complaints?: MapComplaint[];
  selectedCategory?: string;
  selectedStatus?: string;
  selectedPriority?: string;
  selection?: { latitude: number; longitude: number } | null;
  initialCenter?: { latitude: number; longitude: number };
  onSelectionChange?: (point: { latitude: number; longitude: number }) => void;
  onBoundsChange?: (bounds: { north: number; south: number; east: number; west: number }) => void;
  height?: number;
}

declare global {
  interface Window { L: any }
}

const categoryColor: Record<string, string> = {
  'Roads and Infrastructure': '#2563eb', 'Water Supply': '#06b6d4', Electricity: '#eab308',
  Sanitation: '#8b5cf6', 'Waste Management': '#16a34a', 'Public Safety': '#ef4444',
  Drainage: '#0ea5e9', Streetlights: '#f97316', Other: '#64748b',
};
const statusColor = (status: string) => status === 'Resolved' || status === 'Closed' ? '#16a34a'
  : status === 'In Progress' || status === 'Under Review' || status === 'Acknowledged' ? '#2563eb' : '#dc2626';

export default function MapContainer({
  complaints = [], selectedCategory = 'All', selectedStatus = 'All', selectedPriority = 'All',
  selection, initialCenter, onSelectionChange, onBoundsChange, height = 500,
}: MapContainerProps) {
  const reactId = useId().replace(/:/g, '');
  const mapId = `leaflet-map-${reactId}`;
  const mapRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const heatRef = useRef<any>(null);
  const selectionRef = useRef<any>(null);
  const callbackRef = useRef(onBoundsChange);
  const changeRef = useRef(onSelectionChange);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => { callbackRef.current = onBoundsChange; }, [onBoundsChange]);
  useEffect(() => { changeRef.current = onSelectionChange; }, [onSelectionChange]);

  useEffect(() => {
    let cancelled = false;
    const loadScript = (src: string) => new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[data-leaflet-src="${src}"]`);
      if (existing?.dataset.loaded === 'true') return resolve();
      const script = existing || document.createElement('script');
      script.src = src;
      script.dataset.leafletSrc = src;
      script.onload = () => { script.dataset.loaded = 'true'; resolve(); };
      script.onerror = () => reject(new Error('Map library could not be loaded.'));
      if (!existing) document.body.appendChild(script);
    });
    const cssHref = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    if (!document.querySelector(`link[href="${cssHref}"]`)) {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = cssHref; document.head.appendChild(css);
    }
    loadScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js')
      .then(() => loadScript('https://unpkg.com/leaflet.heat@0.2.0/dist/leaflet-heat.js'))
      .then(() => { if (!cancelled) setLoaded(true); })
      .catch(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!loaded || !window.L || mapRef.current) return;
    const L = window.L;
    const center = initialCenter && (initialCenter.latitude !== 0 || initialCenter.longitude !== 0)
      ? [initialCenter.latitude, initialCenter.longitude] : [12.9716, 77.5946];
    const map = L.map(mapId, { zoomControl: true, preferCanvas: true }).setView(center, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© OpenStreetMap contributors',
    }).addTo(map);
    mapRef.current = map;
    const reportBounds = () => {
      const b = map.getBounds();
      callbackRef.current?.({ north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() });
    };
    map.on('moveend', reportBounds);
    map.whenReady(reportBounds);
    map.on('click', (event: any) => changeRef.current?.({ latitude: event.latlng.lat, longitude: event.latlng.lng }));
    return () => { map.remove(); mapRef.current = null; markersRef.current = []; heatRef.current = null; selectionRef.current = null; };
  }, [loaded, mapId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selection || !window.L) return;
    const L = window.L;
    if (selectionRef.current) selectionRef.current.remove();
    selectionRef.current = L.marker([selection.latitude, selection.longitude], { draggable: true }).addTo(map);
    selectionRef.current.bindTooltip('Selected complaint location');
    selectionRef.current.on('dragend', (event: any) => {
      const point = event.target.getLatLng();
      changeRef.current?.({ latitude: point.lat, longitude: point.lng });
    });
    map.panTo([selection.latitude, selection.longitude]);
  }, [selection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.L) return;
    const L = window.L;
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];
    heatRef.current?.remove();
    const filtered = complaints.filter((item) =>
      (selectedCategory === 'All' || item.category === selectedCategory)
      && (selectedStatus === 'All' || item.status === selectedStatus)
      && (selectedPriority === 'All' || item.priority === selectedPriority));
    const points = filtered.filter((item) => Number.isFinite(item.latitude) && Number.isFinite(item.longitude)
      && (item.latitude !== 0 || item.longitude !== 0));
    if (typeof L.heatLayer === 'function' && points.length) {
      heatRef.current = L.heatLayer(points.map((item) => [item.latitude, item.longitude, item.priority === 'Critical' ? 1 : item.priority === 'High' ? 0.8 : 0.55]), {
        radius: 28, blur: 20, maxZoom: 16, gradient: { 0.2: '#22d3ee', 0.5: '#facc15', 0.8: '#f97316', 1: '#dc2626' },
      }).addTo(map);
    }
    for (const item of points) {
      const marker = L.circleMarker([item.latitude, item.longitude], {
        radius: item.priority === 'Critical' ? 10 : 8,
        fillColor: categoryColor[item.category] || categoryColor.Other,
        color: statusColor(item.status), weight: 3, opacity: 1, fillOpacity: 0.9,
      });
      const popup = document.createElement('div');
      popup.className = 'map-safe-popup';
      const category = document.createElement('strong'); category.textContent = item.category;
      const status = document.createElement('p'); status.textContent = `${item.status} · ${item.priority} priority`;
      const date = document.createElement('small'); date.textContent = new Date(item.createdAt).toLocaleDateString();
      popup.append(category, status, date);
      marker.bindPopup(popup).addTo(map);
      markersRef.current.push(marker);
    }
  }, [complaints, selectedCategory, selectedStatus, selectedPriority]);

  useEffect(() => {
    if (!initialCenter || !mapRef.current || (initialCenter.latitude === 0 && initialCenter.longitude === 0)) return;
    mapRef.current.setView([initialCenter.latitude, initialCenter.longitude], 14);
  }, [initialCenter]);

  return (
    <div className="map-wrapper" style={{ position: 'relative', width: '100%', height, minHeight: 360 }}>
      {!loaded && <div className="map-loading"><div className="map-spinner" /><p>Loading OpenStreetMap…</p></div>}
      <div id={mapId} style={{ height: '100%', width: '100%' }} />
      {onSelectionChange && <div style={{ position: 'absolute', zIndex: 500, bottom: 12, left: 12, padding: '8px 12px', borderRadius: 8, background: 'white', color: '#334155', boxShadow: '0 1px 6px #0003', fontSize: 12 }}>Click or drag the pin to select a location</div>}
    </div>
  );
}
