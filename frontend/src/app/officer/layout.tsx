'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  BarChart3,
  ClipboardList,
  User,
  LogOut,
  Menu,
  X,
  Briefcase,
  Bell,
  Check,
} from 'lucide-react';

export default function OfficerLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const { notifications, unreadCount, markAsRead, markAllAsRead, loadMoreNotifications, hasMoreNotifications } = useNotifications();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    } else if (!loading && user && user.role !== 'officer') {
      if (user.role === 'admin') router.push('/admin/dashboard');
      else router.push('/citizen/dashboard');
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="layout-loading">
        <div className="map-spinner" />
        <p>Checking officer access...</p>
        <style jsx>{`
          .layout-loading {
            height: 100vh; width: 100vw;
            display: flex; flex-direction: column;
            align-items: center; justify-content: center;
            gap: 16px; background: var(--background);
          }
        `}</style>
      </div>
    );
  }

  const menuItems = [
    { title: 'Dashboard', path: '/officer/dashboard', icon: <BarChart3 size={18} /> },
    { title: 'Complaints', path: '/officer/complaints', icon: <ClipboardList size={18} /> },
    { title: 'Profile', path: '/officer/profile', icon: <User size={18} /> },
  ];

  const initials = user.name
    ? user.name.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2)
    : 'OF';

  return (
    <div className="app-shell light-theme-only">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-logo">
          <Briefcase size={18} style={{ color: 'var(--primary)' }} />
          <span className="logo-text-civic">Officer Panel</span>
        </div>
        <nav className="sidebar-menu">
          {menuItems.map((item, idx) => {
            const isActive = pathname === item.path;
            return (
              <Link
                key={idx}
                href={item.path}
                className={`menu-item-stitch ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                {item.icon}
                <span>{item.title}</span>
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-footer-stitch">
          <div className="user-profile-summary-stitch">
            <div className="profile-avatar-stitch" style={{ backgroundColor: 'var(--primary)', color: 'white' }}>
              {initials}
            </div>
            <div className="profile-info-stitch">
              <span className="profile-name-stitch">{user.name}</span>
              <span className="profile-id-stitch">
                {user.department?.name ?? 'Field Officer'}
              </span>
            </div>
          </div>
          <button onClick={logout} className="btn btn-secondary btn-signout-stitch">
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="main-content-stitch">
        <header className="top-navbar-stitch">
          <div className="nav-header-left">
            <button className="hamburger-stitch" onClick={() => setSidebarOpen(!sidebarOpen)}>
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <span className="nav-civiclink-logo">Officer Panel</span>
          </div>

          <div className="nav-header-right">
            <div className="notif-bell-container-stitch" onClick={() => setNotifOpen(!notifOpen)}>
              <Bell size={20} style={{ color: 'var(--muted)' }} />
              {unreadCount > 0 && <span className="notif-badge-stitch" />}
            </div>

            {notifOpen && (
              <div className="notif-dropdown-stitch animate-fade-in">
                <div className="notif-dropdown-header-stitch">
                  <span>Notifications</span>
                  {unreadCount > 0 && (
                    <button onClick={markAllAsRead} className="btn-mark-all-stitch">
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="notif-dropdown-body-stitch">
                  {notifications.length === 0 ? (
                    <div className="notif-empty-stitch">No notifications.</div>
                  ) : (
                    notifications.map((notif) => (
                      <div key={notif.id} className={`notif-item-stitch ${notif.readStatus ? 'read' : 'unread'}`}>
                        <p className="notif-message-stitch">{notif.message}</p>
                        <div className="notif-meta-stitch">
                          <span className="notif-time-stitch">
                            {new Date(notif.createdAt).toLocaleDateString()}
                          </span>
                          {!notif.readStatus && (
                            <button onClick={() => markAsRead(notif.id)} className="btn-mark-read-stitch" title="Mark read">
                              <Check size={10} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                  {hasMoreNotifications && <button type="button" className="btn-mark-all-stitch" onClick={() => void loadMoreNotifications()}>Load older notifications</button>}
                </div>
              </div>
            )}

            <div className="top-user-avatar officer-avatar">
              {initials}
            </div>
          </div>
        </header>

        <main className="main-content-scroll-stitch">{children}</main>
      </div>
    </div>
  );
}
