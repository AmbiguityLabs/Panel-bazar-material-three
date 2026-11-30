/**
 * BottomNav — compact 56px mobile thumb bar with haptic feedback
 */
import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { Home, CreditCard, ClipboardList, Key, UserCircle } from 'lucide-react';

export default function BottomNav() {
  const { user } = useAuth();
  const { t } = useLang();
  const location = useLocation();
  if (!user) return null;

  const tabs = [
    { label: t.home, path: '/', icon: Home },
    { label: t.funds, path: '/add-fund', icon: CreditCard },
    { label: t.orders, path: '/orders', icon: ClipboardList },
    { label: t.keys, path: '/codes', icon: Key },
    { label: t.account, path: '/account', icon: UserCircle },
  ];

  return (
    <nav className="bottom-nav md:hidden" aria-label="Mobile Navigation">
      <div className="grid grid-cols-5 h-[56px]">
        {tabs.map(({ label, path, icon: Icon }) => {
          const active = path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);
          return (
            <NavLink
              key={path}
              to={path}
              onClick={() => {
                try {
                  window.AndroidBridge?.hapticFeedback?.();
                } catch {}
              }}
              className="relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] no-underline transition-colors"
              style={{
                color: active ? 'var(--accent)' : 'var(--text-faint)',
                WebkitTapHighlightColor: 'transparent',
              }}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2.5px] rounded-b-full"
                  style={{ background: 'var(--accent)' }}
                />
              )}
              <Icon size={20} strokeWidth={active ? 2.1 : 1.65} />
              <span
                className="text-[11px] leading-tight truncate max-w-[60px]"
                style={{ fontWeight: active ? 600 : 500 }}
              >
                {label}
              </span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
