import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useLang } from '../context/LangContext';

export default function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const { lang } = useLang();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: 'calc(76px + var(--sab))',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 250,
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.45rem',
        padding: '0.45rem 0.85rem',
        borderRadius: 999,
        background: 'var(--modal-bg)',
        border: '1px solid rgba(245, 158, 11, 0.38)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
        color: '#fbbf24',
        fontSize: '0.74rem',
        fontWeight: 600,
        whiteSpace: 'nowrap',
        maxWidth: 'calc(100vw - 24px)',
      }}
    >
      <WifiOff size={13} style={{ flexShrink: 0 }} />
      <span className="truncate">
        {lang === 'bn'
          ? 'অফলাইন মোড — সংরক্ষিত ক্যাটালগ দেখানো হচ্ছে'
          : 'Offline — showing cached catalog'}
      </span>
    </div>
  );
}
