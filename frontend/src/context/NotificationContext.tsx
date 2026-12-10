'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Notification } from '@/types';
import { useAuth } from './AuthContext';
import { apiFetch, SESSION_EXPIRED_EVENT } from '@/lib/apiClient';

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  loadMoreNotifications: () => Promise<void>;
  hasMoreNotifications: boolean;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [polling, setPolling] = useState(true);
  const [notificationPage, setNotificationPage] = useState(1);
  const [hasMoreNotifications, setHasMoreNotifications] = useState(false);
  const { user } = useAuth();

  // Stop polling when session expires
  useEffect(() => {
    const handleExpired = () => setPolling(false);
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      setNotificationPage(1);
      setHasMoreNotifications(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch('/api/notifications?page=1&pageSize=30');
      if (res.ok) {
        const data = await res.json();
        const list: Notification[] = data.notifications || [];
        setNotifications((previous) => notificationPage === 1
          ? list
          : [...list, ...previous.filter((item) => !list.some((latest) => latest.id === item.id))]);
        setUnreadCount(data.unreadCount ?? list.filter((n) => !n.readStatus).length);
        setNotificationPage(1);
        setHasMoreNotifications(notificationPage < (data.pagination?.totalPages ?? 1));
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [user, notificationPage]);

  const loadMoreNotifications = async () => {
    if (!user || !hasMoreNotifications || loading) return;
    const nextPage = notificationPage + 1;
    setLoading(true);
    try {
      const res = await apiFetch(`/api/notifications?page=${nextPage}&pageSize=30`);
      if (!res.ok) return;
      const data = await res.json();
      setNotifications((previous) => [...previous, ...(data.notifications || [])]);
      setNotificationPage(nextPage);
      setHasMoreNotifications(nextPage < (data.pagination?.totalPages ?? nextPage));
      setUnreadCount(data.unreadCount ?? unreadCount);
    } catch { /* retain visible notification history */ }
    finally { setLoading(false); }
  };

  useEffect(() => {
    setPolling(true);
    refreshNotifications();
  }, [user, refreshNotifications]);

  // Poll every 15s while session is active
  useEffect(() => {
    if (!user || !polling) return;
    const interval = setInterval(() => {
      if (polling) refreshNotifications();
    }, 15000);
    return () => clearInterval(interval);
  }, [user, polling, refreshNotifications]);

  const markAsRead = async (id: string) => {
    try {
      const wasUnread = notifications.find((item) => item.id === id)?.readStatus === false;
      const res = await apiFetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, readStatus: true } : n)));
        if (wasUnread) setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch {
      // silent
    }
  };

  const markAllAsRead = async () => {
    try {
      const res = await apiFetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, readStatus: true })));
        setUnreadCount(0);
      }
    } catch {
      // silent
    }
  };

  return (
    <NotificationContext.Provider
      value={{ notifications, unreadCount, loading, markAsRead, markAllAsRead, loadMoreNotifications, hasMoreNotifications, refreshNotifications }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}
