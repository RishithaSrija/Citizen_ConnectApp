'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { getDashboardPathForRole } from '@/lib/apiClient';

function AccessDeniedContent() {
  const searchParams = useSearchParams();
  const required = searchParams.get('required') ?? 'unknown';
  const currentRole = searchParams.get('role') ?? '';

  return (
    <div className="denied-layout">
      <div className="denied-card animate-fade-in">
        <ShieldAlert size={48} style={{ color: 'var(--priority-high)' }} />
        <h1>Access Denied</h1>
        <p>
          You need <strong>{required}</strong> access to view this page.
          {currentRole && (
            <> You are signed in as a <strong>{currentRole}</strong>.</>
          )}
        </p>
        <Link
          href={getDashboardPathForRole(currentRole || undefined)}
          className="btn btn-primary"
        >
          <ArrowLeft size={16} />
          Go to my dashboard
        </Link>
      </div>

      <style jsx>{`
        .denied-layout {
          height: 100vh;
          width: 100vw;
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--background);
          padding: 24px;
        }
        .denied-card {
          background: var(--card);
          border: 1px solid var(--card-border);
          border-radius: var(--radius-lg);
          padding: 48px 40px;
          max-width: 460px;
          width: 100%;
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 20px;
          box-shadow: var(--shadow-xl);
        }
        .denied-card h1 {
          font-size: 24px;
          font-weight: 800;
          color: var(--foreground);
          margin: 0;
        }
        .denied-card p {
          font-size: 14px;
          color: var(--muted);
          line-height: 1.6;
          margin: 0;
        }
        .btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 10px 20px;
          border-radius: var(--radius-md);
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          text-decoration: none;
        }
      `}</style>
    </div>
  );
}

export default function AccessDeniedPage() {
  return (
    <Suspense fallback={null}>
      <AccessDeniedContent />
    </Suspense>
  );
}
