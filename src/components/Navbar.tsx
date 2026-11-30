import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../lib/supabase';
import {
  Menu,
  X,
  Home,
  CreditCard,
  ShoppingBag,
  Key,
  User as UserIcon,
  LogOut,
  Package,
  RefreshCw,
  Send,
  Layers,
  Sun,
  Moon,
  ShieldCheck,
  Search,
  ReceiptText,
} from 'lucide-react';
import { useLang } from '../context/LangContext';
import NotificationCenter from './NotificationCenter';
import UnifiedStoreSearch from './UnifiedStoreSearch';
import { M3CircularProgress } from './M3Progress';
import type { Category, CustomBundle, Package as PkgType, Product } from '../types';

export default function Navbar() {
  const { user, dbUser, balance, refreshBalance, siteSettings } = useAuth();
  const { showSuccess, showError } = useToast();
  const { theme, toggleTheme } = useTheme();
  const { lang, t, toggle: toggleLang } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    setLogoFailed(false);
  }, [siteSettings?.site_logo_url]);

  // Lazy catalog state for global Ctrl+K store search
  const [searchLoaded, setSearchLoaded] = useState(false);
  const [searchCats, setSearchCats] = useState<Category[]>([]);
  const [searchProds, setSearchProds] = useState<Product[]>([]);
  const [searchPkgs, setSearchPkgs] = useState<PkgType[]>([]);
  const [searchBundles, setSearchBundles] = useState<CustomBundle[]>([]);
  const [searchStock, setSearchStock] = useState<Record<string, number>>({});

  useEffect(() => {
    const fn = () => {
      const y = window.scrollY;
      setScrolled(y > 8);
      if (y > lastY.current + 10 && y > 80) setHidden(true);
      else if (y < lastY.current - 8) setHidden(false);
      lastY.current = y;
    };
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!searchModalOpen || searchLoaded) return;
    let active = true;
    (async () => {
      try {
        const [{ data: cats }, { data: prods }, { data: pkgs }, { data: bnds }, { data: sc }] = await Promise.all([
          supabase.from('categories').select('*').eq('is_active', true).order('sort_order'),
          supabase.from('products').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
          supabase.from('packages').select('*').eq('is_active', true),
          supabase.from('custom_bundles').select('*').eq('is_active', true),
          supabase.rpc('get_stock_counts'),
        ]);
        if (!active) return;
        const map: Record<string, number> = {};
        sc?.forEach((i: any) => {
          map[i.package_id] = Number(i.available_count) || 0;
        });
        setSearchCats((cats as Category[]) || []);
        setSearchProds((prods as Product[]) || []);
        setSearchPkgs((pkgs as PkgType[]) || []);
        setSearchBundles((bnds as CustomBundle[]) || []);
        setSearchStock(map);
        setSearchLoaded(true);
      } catch {
        // non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, [searchModalOpen, searchLoaded]);

  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      showSuccess('Logged out successfully');
      setIsOpen(false);
      navigate('/');
    } catch (err: any) {
      showError(err.message || 'Error signing out');
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshBalance();
      showSuccess('Balance updated');
    } catch {
      showError('Failed to refresh balance');
    } finally {
      setIsRefreshing(false);
    }
  };

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const desktopLinks = [
    { label: lang === 'bn' ? 'স্টোর' : 'Store', path: '/' },
    { label: t.bundles, path: '/bundles' },
    ...(user
      ? [
          { label: t.orders, path: '/orders' },
          { label: t.keys, path: '/codes' },
          { label: t.funds, path: '/add-fund' },
          ...(dbUser?.role === 'admin'
            ? [{ label: lang === 'bn' ? 'অ্যাডমিন' : 'Admin', path: '/admin' }]
            : []),
        ]
      : []),
  ];

  const drawerLinks = [
    { label: t.home, path: '/', icon: <Home size={18} /> },
    { label: t.bundles, path: '/bundles', icon: <Package size={18} /> },
    ...(user
      ? [
          { label: t.funds, path: '/add-fund', icon: <CreditCard size={18} /> },
          { label: t.transactions, path: '/transactions', icon: <ReceiptText size={18} /> },
          { label: t.orders, path: '/orders', icon: <ShoppingBag size={18} /> },
          { label: t.keys, path: '/codes', icon: <Key size={18} /> },
          { label: t.stock_request, path: '/stock-request', icon: <Send size={18} /> },
          { label: t.account, path: '/account', icon: <UserIcon size={18} /> },
          ...(dbUser?.role === 'admin'
            ? [
                {
                  label: lang === 'bn' ? 'অ্যাডমিন প্যানেল' : 'Admin Panel',
                  path: '/admin',
                  icon: <ShieldCheck size={18} />,
                },
              ]
            : []),
        ]
      : []),
  ];

  const isDark = theme === 'dark';

  return (
    <>
      <nav
        className={`app-nav ${scrolled ? 'app-nav--scrolled' : ''} ${hidden ? 'app-nav--hidden' : ''}`}
        style={{
          background: scrolled ? undefined : 'var(--nav-bg)',
          borderBottom: '1px solid var(--line)',
        }}
      >
        <div className="nav-inner">
          {/* Brand Logo */}
          <Link
            to="/"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.55rem',
              textDecoration: 'none',
              minWidth: 0,
              flexShrink: 0,
            }}
          >
            {siteSettings?.site_logo_url && !logoFailed ? (
              <img
                src={siteSettings.site_logo_url}
                alt="Logo"
                onError={() => setLogoFailed(true)}
                style={{
                  height: 30,
                  width: 30,
                  borderRadius: 7,
                  objectFit: 'cover',
                  border: '1px solid var(--line-2)',
                  flexShrink: 0,
                }}
              />
            ) : (
              <div
                style={{
                  width: 30,
                  height: 30,
                  background: 'var(--accent)',
                  borderRadius: 7,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Layers size={16} color="#fff" strokeWidth={2} />
              </div>
            )}
            <span
              style={{
                fontFamily: 'var(--font-sans)',
                fontWeight: 600,
                fontSize: '0.95rem',
                color: 'var(--text)',
                whiteSpace: 'nowrap',
              }}
            >
              {siteSettings?.site_name || 'Panel Bazaar BD'}
            </span>
          </Link>

          {/* Desktop Single-Line Store Navigation */}
          <div className="hidden lg:flex items-center gap-1 mx-4 min-w-0">
            {desktopLinks.map((item) => {
              const active = isActive(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className="px-3 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors no-underline"
                  style={{
                    color: active ? 'var(--text)' : 'var(--text-mute)',
                    background: active ? 'var(--glass-2)' : 'transparent',
                  }}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          {/* Right Utility & Cart/Wallet Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setSearchModalOpen(true)}
              aria-label={t.search_all}
              title={`${t.search_all} (Ctrl+K)`}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-[34px] rounded-lg cursor-pointer text-xs font-medium shrink-0"
              style={{
                background: 'var(--bg-1)',
                border: '1px solid var(--line-2)',
                color: 'var(--text-dim)',
              }}
            >
              <Search size={13} />
              <span className="hidden md:inline">{t.search_all}</span>
            </button>

            <button
              onClick={toggleLang}
              aria-label="Toggle language"
              title={lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
              style={{
                width: 34,
                height: 34,
                background: 'var(--bg-1)',
                border: '1px solid var(--line-2)',
                borderRadius: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: 'var(--text-dim)',
                flexShrink: 0,
                fontSize: '0.72rem',
                fontWeight: 600,
                fontFamily: 'var(--font-sans)',
              }}
            >
              {lang === 'bn' ? 'EN' : 'বাং'}
            </button>

            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title={isDark ? 'Light mode' : 'Dark mode'}
              style={{
                width: 34,
                height: 34,
                background: 'var(--bg-1)',
                border: '1px solid var(--line-2)',
                borderRadius: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: 'var(--text-dim)',
                flexShrink: 0,
              }}
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <NotificationCenter />

            {user ? (
              <>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.34rem 0.65rem',
                    background: 'var(--bg-1)',
                    border: '1px solid var(--line-2)',
                    borderRadius: 8,
                  }}
                >
                  <Link
                    to="/add-fund"
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'var(--accent)',
                      whiteSpace: 'nowrap',
                      textDecoration: 'none',
                    }}
                  >
                    ৳{(balance || 0).toLocaleString()}
                  </Link>
                  <button
                    onClick={handleRefresh}
                    aria-label="Refresh balance"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'flex',
                      lineHeight: 1,
                      color: 'var(--text-mute)',
                    }}
                  >
                    {isRefreshing ? (
                      <M3CircularProgress size={11} color="var(--accent)" label="Refreshing balance" />
                    ) : (
                      <RefreshCw size={10} />
                    )}
                  </button>
                </div>

                <button
                  onClick={() => setIsOpen((o) => !o)}
                  aria-label="Menu"
                  style={{
                    width: 34,
                    height: 34,
                    background: 'var(--bg-1)',
                    border: '1px solid var(--line-2)',
                    borderRadius: 8,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: 'var(--text-dim)',
                    flexShrink: 0,
                  }}
                >
                  {isOpen ? <X size={16} /> : <Menu size={16} />}
                </button>
              </>
            ) : (
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <Link to="/login" className="btn-ghost" style={{ padding: '0.4rem 0.85rem', fontSize: '0.75rem', textDecoration: 'none' }}>
                  {t.login}
                </Link>
                <Link to="/register" className="btn-accent" style={{ padding: '0.4rem 0.85rem', fontSize: '0.75rem', textDecoration: 'none' }}>
                  {t.register}
                </Link>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Global Store Search Modal */}
      <UnifiedStoreSearch
        variant="modal"
        isBn={lang === 'bn'}
        categories={searchCats}
        products={searchProds}
        packages={searchPkgs}
        bundles={searchBundles}
        stockCounts={searchStock}
        isOpen={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
      />

      {/* Backdrop */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
        />
      )}

      {/* Drawer */}
      <div
        style={{
          position: 'fixed',
          top: 'calc(56px + var(--sat))',
          right: 0,
          bottom: 0,
          width: 'min(290px, 84vw)',
          zIndex: 96,
          background: 'var(--bg-1)',
          borderLeft: '1px solid var(--line)',
          transform: isOpen ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.25s cubic-bezier(0.22,1,0.36,1)',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '-12px 0 40px rgba(0,0,0,0.2)',
          overflowY: 'auto',
          paddingBottom: 'var(--sab)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.875rem 1rem',
            borderBottom: '1px solid var(--line)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user ? (dbUser?.display_name || user.display_name || user.email?.split('@')[0] || siteSettings?.site_name) : (siteSettings?.site_name || 'Panel Bazaar BD')}
            </div>
            {user && (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text-mute)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.email}
              </div>
            )}
          </div>
          <button
            onClick={() => setIsOpen(false)}
            aria-label="Close menu"
            style={{
              width: 30,
              height: 30,
              background: 'var(--bg-2)',
              border: '1px solid var(--line)',
              borderRadius: 7,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: 'var(--text-mute)',
            }}
          >
            <X size={15} />
          </button>
        </div>

        {user && (
          <div style={{ padding: '0.875rem 1rem', borderBottom: '1px solid var(--line)' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-mute)', marginBottom: '0.2rem' }}>
              {t.balance}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.3rem', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'var(--accent)' }}>
              ৳{(balance || 0).toLocaleString()}
            </div>
            <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.625rem' }}>
              <Link
                to="/add-fund"
                onClick={() => setIsOpen(false)}
                className="btn-accent"
                style={{ flex: 1, fontSize: '0.72rem', textDecoration: 'none', justifyContent: 'center', padding: '0.55rem' }}
              >
                + {t.add_funds}
              </Link>
              <Link
                to="/transactions"
                onClick={() => setIsOpen(false)}
                className="btn-ghost"
                style={{ flex: 1, fontSize: '0.72rem', textDecoration: 'none', justifyContent: 'center', padding: '0.55rem' }}
              >
                {t.transactions}
              </Link>
            </div>
          </div>
        )}

        <div style={{ flex: 1, padding: '0.5rem' }}>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              setSearchModalOpen(true);
            }}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '0.7rem',
              padding: '0.75rem 0.875rem',
              borderRadius: 8,
              marginBottom: 4,
              border: '1px solid var(--line)',
              background: 'var(--bg-2)',
              fontSize: '0.82rem',
              fontWeight: 600,
              color: 'var(--text-dim)',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <Search size={16} color="var(--accent)" />
            <span>{t.search_all}</span>
          </button>

          {drawerLinks.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setIsOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.7rem',
                padding: '0.75rem 0.875rem',
                borderRadius: 8,
                marginBottom: 2,
                textDecoration: 'none',
                fontSize: '0.84rem',
                fontWeight: 500,
                color: isActive(item.path) ? 'var(--accent)' : 'var(--text-dim)',
                background: isActive(item.path) ? 'var(--accent-s)' : 'transparent',
              }}
            >
              <span style={{ color: isActive(item.path) ? 'var(--accent)' : 'var(--text-mute)' }}>{item.icon}</span>
              {item.label}
            </Link>
          ))}
        </div>

        <div style={{ padding: '0.875rem 1rem', borderTop: '1px solid var(--line)' }}>
          {user ? (
            <button
              onClick={handleLogout}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                padding: '0.7rem',
                borderRadius: 8,
                background: 'rgba(239,68,68,0.08)',
                border: '1px solid rgba(239,68,68,0.18)',
                color: '#ef4444',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <LogOut size={14} /> {t.logout}
            </button>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <Link to="/login" onClick={() => setIsOpen(false)} className="btn-ghost" style={{ width: '100%', textDecoration: 'none', justifyContent: 'center', padding: '0.65rem' }}>
                {t.login}
              </Link>
              <Link to="/register" onClick={() => setIsOpen(false)} className="btn-accent" style={{ width: '100%', textDecoration: 'none', justifyContent: 'center', padding: '0.65rem' }}>
                {t.register}
              </Link>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
