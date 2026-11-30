import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { ToastMessage } from '../types';

interface ToastProps { toasts: ToastMessage[]; onDismiss: (id: string) => void; }

export default function Toast({ toasts, onDismiss }: ToastProps) {
  return (
    <div style={{ position: 'fixed', bottom: '5rem', left: '50%', transform: 'translateX(-50%)', zIndex: 9999, display: 'flex', flexDirection: 'column-reverse', alignItems: 'center', gap: '0.5rem', pointerEvents: 'none', width: 'min(420px, 92vw)' }}>
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />)}
      </AnimatePresence>
    </div>
  );
}

function ToastCard({ toast, onDismiss }: { toast: ToastMessage; onDismiss: (id: string) => void }) {
  useEffect(() => { const t = setTimeout(() => onDismiss(toast.id), 4000); return () => clearTimeout(t); }, [toast.id, onDismiss]);
  const cfg = {
    success: {
      icon: <CheckCircle2 size={16} color="var(--toast-success-fg)" />,
      border: 'var(--toast-success-border)',
      glow: 'var(--toast-success-bg)',
    },
    error: {
      icon: <AlertCircle size={16} color="var(--toast-error-fg)" />,
      border: 'var(--toast-error-border)',
      glow: 'var(--toast-error-bg)',
    },
    info: {
      icon: <Info size={16} color="var(--toast-info-fg)" />,
      border: 'var(--toast-info-border)',
      glow: 'var(--toast-info-bg)',
    },
  }[toast.type];
  return (
    <motion.div
      layout
      role={toast.type === 'error' ? 'alert' : 'status'}
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
      initial={{ opacity: 0, y: 20, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.94, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', damping: 20, stiffness: 300 }}
      style={{ pointerEvents: 'auto', width: '100%' }}
    >
      <div
        className="toast-glass"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          background: 'var(--toast-bg)',
          border: `1px solid ${cfg.border}`,
          boxShadow: 'var(--toast-shadow)',
        }}
      >
        <div style={{ width: 32, height: 32, borderRadius: 999, background: cfg.glow, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{cfg.icon}</div>
        <span style={{ flex: 1, fontSize: '0.8375rem', fontWeight: 500, color: 'var(--toast-text)', lineHeight: 1.4 }}>{toast.message}</span>
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => onDismiss(toast.id)}
          style={{ width: 26, height: 26, background: 'var(--toast-close-bg)', border: 'none', borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--toast-close)', flexShrink: 0 }}
        >
          <X size={13} />
        </button>
      </div>
    </motion.div>
  );
}
