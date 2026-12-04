'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/apiClient';
import { User, Mail, Phone, Briefcase, AlertCircle, CheckCircle } from 'lucide-react';

export default function OfficerProfilePage() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name ?? '');
      setPhone(user.phone ?? '');
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('saving');
    try {
      const res = await apiFetch('/api/users/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone }),
      });
      if (res.ok) {
        await refreshUser();
        setStatus('saved');
        setMessage('Profile updated successfully.');
      } else {
        const data = await res.json();
        setStatus('error');
        setMessage(data.error || 'Update failed.');
      }
    } catch {
      setStatus('error');
      setMessage('Connection error.');
    }
  };

  return (
    <div className="page-content">
      <div className="page-header">
        <h1 className="page-title">My Profile</h1>
        <p className="page-subtitle">Update your contact details.</p>
      </div>

      <div className="profile-card">
        <div className="avatar-section">
          <div className="big-avatar">
            {user?.name ? user.name.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2) : 'OF'}
          </div>
          <div>
            <div className="email-row"><Mail size={14} /> {user?.email}</div>
            {user?.department && (
              <div className="dept-row"><Briefcase size={14} /> {user.department.name}</div>
            )}
          </div>
        </div>

        {status === 'saved' && (
          <div className="success-banner"><CheckCircle size={16} /> {message}</div>
        )}
        {status === 'error' && (
          <div className="error-banner"><AlertCircle size={16} /> {message}</div>
        )}

        <form onSubmit={handleSave} className="profile-form">
          <div className="form-group">
            <label><User size={14} /> Full Name</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label><Phone size={14} /> Contact Number</label>
            <input
              type="tel"
              value={phone}
              onChange={e => setPhone(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={status === 'saving'}
          >
            {status === 'saving' ? 'Saving…' : 'Save Changes'}
          </button>
        </form>
      </div>

      <style jsx>{`
        .page-content { padding: 24px; max-width: 600px; margin: 0 auto; }
        .page-header { margin-bottom: 20px; }
        .page-title { font-size: 22px; font-weight: 800; color: var(--foreground); margin: 0 0 4px; }
        .page-subtitle { font-size: 13px; color: var(--muted); }
        .profile-card { background: var(--card); border: 1px solid var(--card-border); border-radius: var(--radius-lg); padding: 28px; display: flex; flex-direction: column; gap: 20px; }
        .avatar-section { display: flex; align-items: center; gap: 20px; }
        .big-avatar { width: 60px; height: 60px; border-radius: 50%; background: var(--primary); color: white; display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 800; flex-shrink: 0; }
        .email-row, .dept-row { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--muted); margin-bottom: 4px; }
        .success-banner { background: rgba(16,185,129,0.1); color: #10b981; padding: 10px 14px; border-radius: var(--radius-md); display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; }
        .error-banner { background: var(--priority-high-bg); color: var(--priority-high); padding: 10px 14px; border-radius: var(--radius-md); display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; }
        .profile-form { display: flex; flex-direction: column; gap: 16px; }
        .form-group { display: flex; flex-direction: column; gap: 6px; }
        .form-group label { font-size: 12px; font-weight: 700; color: var(--muted); display: flex; align-items: center; gap: 6px; text-transform: uppercase; letter-spacing: 0.04em; }
        .form-group input { padding: 10px 12px; border: 1px solid var(--card-border); border-radius: var(--radius-md); background: var(--background); color: var(--foreground); font-size: 14px; }
      `}</style>
    </div>
  );
}
