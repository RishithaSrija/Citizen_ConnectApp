'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { Sparkles, Mail, AlertCircle, CheckCircle } from 'lucide-react';

function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setStatus('loading');
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        setStatus('sent');
        setMessage('If that email exists, a reset link has been sent. Check your inbox.');
      } else {
        const data = await res.json();
        setStatus('error');
        setMessage(data.error || 'Something went wrong. Please try again.');
      }
    } catch {
      setStatus('error');
      setMessage('Connection error. Please try again.');
    }
  };

  return (
    <div className="login-layout">
      <div className="login-card animate-fade-in">
        <Link href="/" className="login-logo-group">
          <Sparkles size={26} style={{ color: 'var(--primary)' }} />
          <h3>Citizen Connect</h3>
        </Link>
        <span className="login-subtitle">
          Enter your registered email to receive a password reset link.
        </span>

        {status === 'sent' && (
          <div className="form-success-banner">
            <CheckCircle size={18} />
            <span>{message}</span>
          </div>
        )}

        {status === 'error' && (
          <div className="form-error-banner">
            <AlertCircle size={18} />
            <span>{message}</span>
          </div>
        )}

        {status !== 'sent' && (
          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <div className="input-icon-wrapper">
                <Mail className="input-icon" size={16} />
                <input
                  type="email"
                  id="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  style={{ paddingLeft: '40px' }}
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: '8px' }}
              disabled={status === 'loading'}
            >
              {status === 'loading' ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>
        )}

        <span className="register-footer-text">
          Remembered your password? <Link href="/login">Sign In</Link>
        </span>
      </div>

      <style jsx>{`
        .login-layout {
          height: 100vh;
          width: 100vw;
          display: flex;
          align-items: center;
          justify-content: center;
          background: radial-gradient(circle at 50% 50%, rgba(99, 102, 241, 0.06) 0%, transparent 60%);
          padding: 24px;
        }
        .login-card {
          background-color: var(--card);
          border: 1px solid var(--card-border);
          border-radius: var(--radius-lg);
          padding: 40px;
          max-width: 440px;
          width: 100%;
          box-shadow: var(--shadow-xl);
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .login-logo-group {
          display: flex;
          align-items: center;
          gap: 8px;
          justify-content: center;
          align-self: center;
        }
        .login-logo-group h3 { font-size: 20px; font-weight: 800; }
        .login-subtitle {
          font-size: 13px;
          color: var(--muted);
          text-align: center;
          line-height: 1.4;
        }
        .login-form { display: flex; flex-direction: column; gap: 16px; }
        .form-group { display: flex; flex-direction: column; }
        .input-icon-wrapper { position: relative; }
        .input-icon {
          position: absolute;
          left: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: var(--muted);
          pointer-events: none;
        }
        .form-error-banner {
          background-color: var(--priority-high-bg);
          color: var(--priority-high);
          padding: 10px 14px;
          border-radius: var(--radius-md);
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 13px;
          font-weight: 600;
        }
        .form-success-banner {
          background-color: rgba(16, 185, 129, 0.1);
          color: #10b981;
          padding: 10px 14px;
          border-radius: var(--radius-md);
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 13px;
          font-weight: 600;
        }
        .register-footer-text {
          font-size: 13px;
          color: var(--muted);
          text-align: center;
        }
        .register-footer-text a { font-weight: 700; }
      `}</style>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
