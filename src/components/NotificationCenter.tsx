import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, AlertTriangle, Info, X, RotateCcw, RefreshCw } from 'lucide-react';
import { useNotificationBadge } from '../hooks/useNotificationBadge';
import { useLang } from '../context/LangContext';
import { M3CircularProgress } from './M3Progress';
import type { NotificationRecord } from '../types';

function formatRelativeTime(iso: string, isBn: boolean): string {
  try {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.max(0, Math.floor(diffMs / 60000));
    if (mins < 1) return isBn ? 'এইমাত্র' : 'Just now';
    if (mins < 60) return isBn ? `${mins} মি. আগে` : `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return isBn ? `${hrs} ঘ. আগে` : `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return isBn ? `${days} দি. আগে` : `${days}d ago`;
    return new Date(iso).toLocaleDateString();
  } catch {
    return '';
  }
}

export default function NotificationCenter() {
  const { lang } = useLang();
  const isBn = lang === 'bn';
  const {
    records,
    visibleRecords,
    unreadCount,
    urgentCount,
    loading,
    syncing,
    refresh,
    markAsRead,
    markAllAsRead,
    dismissNotification,
    restoreDismissed,
    isNativeApp,
    webPushSupported,
    webPushPermission,
    enableWebPushNotifications,
  } = useNotificationBadge();

  const [open, setOpen] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);
  const [pushReadyOnServer, setPushReadyOnServer] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dismissedCount = Math.max(0, records.length - visibleRecords.length);

  useEffect(() => {
    if (!open || isNativeApp || !webPushSupported || webPushPermission !== 'default') return;
    fetch('/api/notifications/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.webPushReady) setPushReadyOnServer(true);
      })
      .catch(() => {});
  }, [open, isNativeApp, webPushSupported, webPushPermission]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [open]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) void refresh();
      return next;
    });
  };

  const renderTypeStyle = (type: NotificationRecord['type']) => {
    if (type === 'emergency') {
      return {
        color: '#ef4444',
        bg: 'rgba(239,68,68,0.12)',
        border: 'rgba(239,68,68,0.28)',
        label: isBn ? 'জরুরি' : 'Urgent',
        icon: <AlertTriangle size={13} color="#ef4444" />,
      };
    }
    if (type === 'warning') {
      return {
        color: '#f59e0b',
        bg: 'rgba(245,158,11,0.12)',
        border: 'rgba(245,158,11,0.28)',
        label: isBn ? 'সতর্কতা' : 'Alert',
        icon: <AlertTriangle size={13} color="#f59e0b" />,
      };
    }
    return {
      color: 'var(--accent)',
      bg: 'var(--accent-s)',
      border: 'var(--accent-g)',
      label: isBn ? 'আপডেট' : 'Notice',
      icon: <Info size={13} color="var(--accent)" />,
    };
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', flexShrink: 0 }}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isBn ? 'নোটিফিকেশন' : 'Notifications'}
        title={isBn ? 'নোটিফিকেশন' : 'Notifications'}
        style={{
          position: 'relative',
          width: 34,
          height: 34,
          background: open ? 'var(--accent-s)' : 'var(--glass)',
          border: `1px solid ${open ? 'var(--accent-g)' : 'var(--line-2)'}`,
          borderRadius: 9,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          color: unreadCount > 0 ? 'var(--text)' : 'var(--text-dim)',
          transition: 'background 0.2s, border-color 0.2s, color 0.2s',
        }}
      >
        <Bell size={15} />
        {unreadCount > 0 && (
          <span
            data-testid="notification-badge-count"
            style={{
              position: 'absolute',
              top: -5,
              right: -5,
              minWidth: 17,
              height: 17,
              padding: '0 4px',
              borderRadius: 999,
              background: urgentCount > 0 ? '#ef4444' : 'var(--accent)',
              color: '#ffffff',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.6875rem',
              fontWeight: 600,
              fontVariantNumeric: 'tabular-nums',
              lineHeight: '17px',
              textAlign: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
              border: '1.5px solid var(--bg)',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="pb-notif-popover"
          style={{
            background: 'var(--modal-bg)',
            border: '1px solid var(--line-2)',
            borderRadius: 16,
            boxShadow: '0 18px 48px -8px rgba(0,0,0,0.45)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            maxHeight: 'min(72vh, 480px)',
          }}
        >
          <style>{`
            .pb-notif-popover {
              position: fixed;
              top: calc(62px + var(--sat));
              left: 12px;
              right: 12px;
              z-index: 220;
            }
            @media (min-width: 640px) {
              .pb-notif-popover {
                position: absolute;
                top: calc(100% + 10px);
                right: 0;
                left: auto;
                width: 370px;
              }
            }
          `}</style>

          {/* Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
              padding: '0.85rem 1rem',
              borderBottom: '1px solid var(--line)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
              <Bell size={15} color="var(--accent)" />
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text)' }}>
                {isBn ? 'নোটিফিকেশন' : 'Notifications'}
              </span>
              {unreadCount > 0 && (
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums',
                    padding: '0.1rem 0.45rem',
                    borderRadius: 6,
                    background: urgentCount > 0 ? 'rgba(239,68,68,0.14)' : 'var(--accent-s)',
                    color: urgentCount > 0 ? '#ef4444' : 'var(--accent)',
                  }}
                >
                  {unreadCount} {isBn ? 'নতুন' : 'unread'}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <button
                type="button"
                onClick={() => void refresh()}
                title={isBn ? 'রিফ্রেশ' : 'Refresh'}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: 'var(--glass)',
                  border: '1px solid var(--line)',
                  color: 'var(--text-mute)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                {syncing ? (
                  <M3CircularProgress size={12} color="var(--accent)" label="Syncing notifications" />
                ) : (
                  <RefreshCw size={12} />
                )}
              </button>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllAsRead()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.32rem 0.6rem',
                    borderRadius: 8,
                    background: 'var(--accent-s)',
                    border: '1px solid var(--accent-g)',
                    color: 'var(--accent)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <CheckCheck size={12} />
                  {isBn ? 'সব পঠিত' : 'Mark all read'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: 'var(--glass)',
                  border: '1px solid var(--line)',
                  color: 'var(--text-mute)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {/* Header */}
          {/* Optional PWA Push Opt-In Bar */}
          {!isNativeApp &&
            webPushSupported &&
            webPushPermission === 'default' &&
            pushReadyOnServer && (
              <div
                style={{
                  padding: '0.6rem 1rem',
                  borderBottom: '1px solid var(--line)',
                  background: 'var(--accent-s)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                }}
              >
                <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', lineHeight: 1.35 }}>
                  {isBn
                    ? 'অ্যাপ বন্ধ থাকলেও রিয়েল-টাইম নোটিফিকেশন পেতে পুশ চালু করুন।'
                    : 'Enable browser push alerts to receive updates anytime.'}
                </span>
                <button
                  type="button"
                  disabled={enablingPush}
                  onClick={async () => {
                    setEnablingPush(true);
                    try {
                      await enableWebPushNotifications();
                    } finally {
                      setEnablingPush(false);
                    }
                  }}
                  style={{
                    padding: '0.28rem 0.6rem',
                    borderRadius: 7,
                    background: 'var(--accent)',
                    border: 'none',
                    color: '#04120c',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: enablingPush ? 'wait' : 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {enablingPush ? '...' : isBn ? 'চালু করুন' : 'Enable'}
                </button>
              </div>
            )}

          {/* Records List */}
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {loading && visibleRecords.length === 0 ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.78rem' }}>
                {isBn ? 'লোড হচ্ছে...' : 'Loading notifications...'}
              </div>
            ) : visibleRecords.length === 0 ? (
              <div style={{ padding: '2rem 1.25rem', textAlign: 'center' }}>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    margin: '0 auto 0.65rem',
                    background: 'var(--glass)',
                    border: '1px solid var(--line)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-faint)',
                  }}
                >
                  <Bell size={18} />
                </div>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-dim)' }}>
                  {isBn ? 'কোনো নতুন নোটিফিকেশন নেই' : 'You are all caught up'}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-mute)', marginTop: 4 }}>
                  {isBn
                    ? 'অ্যাডমিন নতুন ঘোষণা দিলে এখানে দেখতে পাবেন।'
                    : 'Admin announcements and urgent alerts will appear here.'}
                </div>
              </div>
            ) : (
              visibleRecords.map((item) => {
                const style = renderTypeStyle(item.type);
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (!item.is_read) void markAsRead(item.id);
                    }}
                    style={{
                      padding: '0.85rem 1rem',
                      borderBottom: '1px solid var(--line)',
                      background: item.is_read ? 'transparent' : 'var(--glass)',
                      cursor: item.is_read ? 'default' : 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.45rem',
                      transition: 'background 0.15s',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
                        {!item.is_read && (
                          <span
                            title={isBn ? 'অপঠিত' : 'Unread'}
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: 999,
                              background: style.color,
                              flexShrink: 0,
                            }}
                          />
                        )}
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            padding: '0.12rem 0.45rem',
                            borderRadius: 6,
                            background: style.bg,
                            border: `1px solid ${style.border}`,
                            color: style.color,
                            flexShrink: 0,
                          }}
                        >
                          {style.icon}
                          {style.label}
                        </span>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.72rem',
                            color: 'var(--text-faint)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {formatRelativeTime(item.created_at, isBn)}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                        {!item.is_read && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void markAsRead(item.id);
                            }}
                            title={isBn ? 'পঠিত হিসেবে চিহ্নিত করুন' : 'Mark as read'}
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 6,
                              background: 'var(--accent-s)',
                              border: '1px solid var(--accent-g)',
                              color: 'var(--accent)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                            }}
                          >
                            <Check size={12} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void dismissNotification(item.id);
                          }}
                          title={isBn ? 'সরিয়ে ফেলুন' : 'Dismiss'}
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 6,
                            background: 'var(--glass)',
                            border: '1px solid var(--line)',
                            color: 'var(--text-faint)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          <X size={11} />
                        </button>
                      </div>
                    </div>

                    <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text)', lineHeight: 1.35 }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-mute)', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
                      {item.message}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          {dismissedCount > 0 && (
            <div
              style={{
                padding: '0.6rem 1rem',
                borderTop: '1px solid var(--line)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--bg-1)',
              }}
            >
              <span style={{ fontSize: '0.7rem', color: 'var(--text-mute)' }}>
                {isBn ? `${dismissedCount}টি সরানো হয়েছে` : `${dismissedCount} dismissed`}
              </span>
              <button
                type="button"
                onClick={() => void restoreDismissed()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  background: 'none',
                  border: 'none',
                  color: 'var(--accent)',
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={11} />
                {isBn ? 'ফিরিয়ে আনুন' : 'Restore hidden'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
