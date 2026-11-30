import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ShoppingBag,
  KeyRound,
  FileText,
  ReceiptText,
  Inbox,
  Megaphone,
  Boxes,
  Copy,
  Check,
  Edit2,
  Eye,
  EyeOff,
  Plus,
  X,
  ArrowUpRight,
  CheckCircle,
  Layers,
  Wrench,
} from 'lucide-react';
import {
  formatDurationFull,
  formatDurationShort,
  getDurationSearchTokens,
} from '../utils/duration';
import { getMaskedStockSecret } from '../utils/maskSecret';
import type {
  Announcement,
  Category,
  CustomBundle,
  Package,
  Product,
  StockRequest,
  TopupSession,
} from '../types';

export interface AdminUnifiedSearchProps {
  isBn: boolean;
  categories: Category[];
  products: Product[];
  packages: Package[];
  stockItems: any[];
  orders: any[];
  requests: (StockRequest & { users?: { email?: string } })[];
  announcements: Announcement[];
  bundles: CustomBundle[];
  topupSessions?: (TopupSession & { user_email?: string; users?: { email?: string } | null })[];
  stockCountByPkg: Record<string, number>;
  onNavigateTab: (tab: any, opts?: { search?: string; filter?: string }) => void;
  onOpenCatalogProduct?: (productId: string) => void;
  onEditProduct: (p: Product) => void;
  onAddPackage: (productId?: string) => void;
  onEditPackage: (pk: Package) => void;
  onTogglePackage: (id: string, cur: boolean) => void;
  onAddStock: (packageId?: string) => void;
  onCopyText: (id: string, value: string) => void;
  onDoneRequest: (id: string) => void;
  onEditAnnouncement: (a: Announcement) => void;
}

interface SearchEntry {
  id: string;
  kind: 'product' | 'package' | 'stock' | 'bundle' | 'order' | 'request' | 'announcement' | 'topup';
  title: string;
  subtitle: string;
  meta: string;
  badgeText?: string;
  badgeTone?: 'accent' | 'warn' | 'danger' | 'muted';
  searchText: string;
  scoreBoost: number;
  raw: any;
}

function highlightMatch(text: string, query: string) {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (!tokens.length || !text) return text;
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, i) =>
    tokens.some((t) => part.toLowerCase() === t) ? (
      <mark
        key={i}
        style={{
          background: 'var(--accent-s)',
          color: 'var(--accent)',
          borderRadius: 3,
          padding: '0 2px',
          fontWeight: 600,
        }}
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export default function AdminUnifiedSearch({
  isBn,
  products,
  packages,
  stockItems,
  orders,
  requests,
  announcements,
  bundles,
  topupSessions = [],
  stockCountByPkg,
  onNavigateTab,
  onOpenCatalogProduct,
  onEditProduct,
  onAddPackage,
  onEditPackage,
  onTogglePackage,
  onAddStock,
  onCopyText,
  onDoneRequest,
  onEditAnnouncement,
}: AdminUnifiedSearchProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
        setTimeout(() => inputRef.current?.focus(), 20);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setRevealedIds({});
      return;
    }
    const onOutside = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [open]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const packageMap = useMemo(() => {
    const map = new Map<string, Package>();
    packages.forEach((pk) => map.set(pk.id, pk));
    return map;
  }, [packages]);

  const allEntries = useMemo<SearchEntry[]>(() => {
    const entries: SearchEntry[] = [];

    for (const prod of products) {
      const prodPkgs = packages.filter((pk) => pk.product_id === prod.id);
      const prodStock = prodPkgs.reduce((sum, pk) => sum + (stockCountByPkg[pk.id] || 0), 0);
      entries.push({
        id: `prod:${prod.id}`,
        kind: 'product',
        title: prod.name,
        subtitle: `${prod.category || 'Product'}`,
        meta: `${prodPkgs.length} pkgs · ${prodStock} in stock`,
        badgeText: prod.is_maintenance
          ? 'Maintenance'
          : prod.is_active
            ? prodStock > 0
              ? 'Active'
              : 'Out of Stock'
            : 'Hidden',
        badgeTone: prod.is_maintenance
          ? 'warn'
          : !prod.is_active
            ? 'muted'
            : prodStock > 0
              ? 'accent'
              : 'danger',
        searchText: `${prod.name} ${prod.description || ''} ${prod.category || ''} product ${
          prod.is_maintenance ? 'maintenance paused' : ''
        } ${prod.is_active ? 'active' : 'hidden'} ${prodStock === 0 ? 'out of stock empty' : 'in stock'}`,
        scoreBoost: 6,
        raw: prod,
      });
    }

    for (const pk of packages) {
      const prod = productMap.get(pk.product_id);
      const avail = stockCountByPkg[pk.id] || 0;
      const catName = prod?.category || 'Product';
      const prodName = prod?.name || 'Product';
      const inMaint = Boolean(pk.is_maintenance || prod?.is_maintenance);
      const durFull = formatDurationFull(pk, isBn);
      const durShort = formatDurationShort(pk);
      entries.push({
        id: `pkg:${pk.id}`,
        kind: 'package',
        title: `${prodName} — ${durFull}`,
        subtitle: `${catName} · ${durShort} plan`,
        meta: `৳${Number(pk.price).toLocaleString()} · ${avail} available`,
        badgeText: inMaint
          ? 'Maintenance'
          : pk.is_active
            ? avail > 0
              ? 'Active'
              : 'Empty'
            : 'Inactive',
        badgeTone: inMaint ? 'warn' : !pk.is_active ? 'muted' : avail > 0 ? 'accent' : 'warn',
        searchText: `${prodName} ${catName} ${getDurationSearchTokens(pk)} ৳${pk.price} ${pk.price} package ${
          inMaint ? 'maintenance paused' : ''
        } ${pk.is_active ? 'active' : 'inactive hidden'} ${avail === 0 ? 'out of stock' : 'in stock'}`,
        scoreBoost: 4,
        raw: pk,
      });
    }

    for (const stk of stockItems) {
      const pk = packageMap.get(stk.package_id);
      const prod = pk ? productMap.get(pk.product_id) : undefined;
      const prodName = stk.packages?.products?.name || prod?.name || 'Product';
      const catName = prod?.category || 'Stock';
      const durSource = stk.packages || pk;
      const durShort = formatDurationShort(durSource);
      const secretVal =
        stk.item_type === 'key' || stk.item_type === 'custom'
          ? stk.key_value || ''
          : `${stk.username || ''}:${stk.password || ''}`;
      const maskedTitle = getMaskedStockSecret(stk);
      entries.push({
        id: `stk:${stk.id}`,
        kind: 'stock',
        title: maskedTitle,
        subtitle: `${catName} · ${prodName} · ${durShort}`,
        meta: stk.is_sold
          ? isBn
            ? 'বিক্রিত'
            : 'Sold'
          : isBn
            ? 'স্টকে আছে'
            : 'Available',
        badgeText: stk.is_sold ? 'Sold' : 'Free',
        badgeTone: stk.is_sold ? 'muted' : 'accent',
        searchText: `${secretVal} ${prodName} ${catName} ${getDurationSearchTokens(durSource)} ${stk.item_type} ${
          stk.is_sold ? 'sold' : 'free available unsold'
        } key credential stock`,
        scoreBoost: 3,
        raw: { ...stk, secretVal, maskedTitle, prodName },
      });
    }

    for (const bnd of bundles) {
      entries.push({
        id: `bnd:${bnd.id}`,
        kind: 'bundle',
        title: bnd.name,
        subtitle: 'Bundle',
        meta: `৳${Number(bnd.price).toLocaleString()}`,
        badgeText: bnd.is_active ? 'Bundle' : 'Hidden',
        badgeTone: bnd.is_active ? 'accent' : 'muted',
        searchText: `${bnd.name} ${bnd.description || ''} ${bnd.price} bundle`,
        scoreBoost: 4,
        raw: bnd,
      });
    }

    for (const ord of orders) {
      const shortId = String(ord.id).slice(0, 8).toUpperCase();
      entries.push({
        id: `ord:${ord.id}`,
        kind: 'order',
        title: `Order #${shortId} · ${ord.users?.email || 'User'}`,
        subtitle: `${ord.source || 'package'}`,
        meta: `৳${Number(ord.amount_paid || 0).toLocaleString()} · ${new Date(ord.created_at).toLocaleDateString()}`,
        badgeText: ord.status || 'completed',
        badgeTone:
          ord.status === 'completed'
            ? 'accent'
            : ord.status === 'pending'
              ? 'warn'
              : 'danger',
        searchText: `${ord.id} ${shortId} ${ord.users?.email || ''} ${ord.amount_paid} ${ord.source || ''} ${
          ord.status || ''
        } order`,
        scoreBoost: 2,
        raw: ord,
      });
    }

    for (const req of requests) {
      entries.push({
        id: `req:${req.id}`,
        kind: 'request',
        title: req.product_name,
        subtitle: `${req.users?.email || 'Customer'}`,
        meta: req.note || (req.stat === 'pending' ? 'Awaiting restock' : 'Fulfilled'),
        badgeText: req.stat === 'pending' ? 'Pending' : 'Done',
        badgeTone: req.stat === 'pending' ? 'warn' : 'accent',
        searchText: `${req.product_name} ${req.note || ''} ${req.users?.email || ''} ${req.stat} request`,
        scoreBoost: 2,
        raw: req,
      });
    }

    for (const ann of announcements) {
      entries.push({
        id: `ann:${ann.id}`,
        kind: 'announcement',
        title: ann.title,
        subtitle: ann.type,
        meta: ann.message,
        badgeText: ann.is_active ? ann.type : 'Off',
        badgeTone: !ann.is_active
          ? 'muted'
          : ann.type === 'emergency'
            ? 'danger'
            : ann.type === 'warning'
              ? 'warn'
              : 'accent',
        searchText: `${ann.title} ${ann.message} ${ann.type} ${ann.is_active ? 'active' : 'off'} announcement notice`,
        scoreBoost: 2,
        raw: ann,
      });
    }

    for (const sess of topupSessions) {
      const email = sess.user_email || sess.users?.email || 'User';
      const method = sess.mfs_type || sess.info_type || 'Gateway';
      const st = String(sess.status || 'pending').toLowerCase();
      const isSuccess = ['completed', 'complete', 'success', 'succeeded', 'paid'].includes(st);
      const isDeclined = ['failed', 'fail', 'declined', 'decline', 'cancelled', 'canceled', 'rejected', 'expired'].includes(st);
      entries.push({
        id: `top:${sess.id}`,
        kind: 'topup',
        title: `৳${Number(sess.amount || 0).toLocaleString()} · ${method} (${email})`,
        subtitle: `${sess.txn_id || sess.merchant_order_id || String(sess.id).slice(0, 8)}`,
        meta: `${new Date(sess.created_at).toLocaleString()}`,
        badgeText: isSuccess ? 'Successful' : isDeclined ? 'Declined' : 'Pending',
        badgeTone: isSuccess ? 'accent' : isDeclined ? 'danger' : 'warn',
        searchText: `${sess.txn_id || ''} ${sess.merchant_order_id || ''} ${email} ${method} ${sess.amount} ${st} ${isDeclined ? 'declined failed' : isSuccess ? 'successful' : 'pending'} add fund topup`,
        scoreBoost: 3,
        raw: sess,
      });
    }

    return entries;
  }, [
    products,
    packages,
    stockItems,
    bundles,
    orders,
    requests,
    announcements,
    topupSessions,
    stockCountByPkg,
    productMap,
    packageMap,
    isBn,
  ]);

  const visibleEntries = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    if (!tokens.length) {
      return allEntries
        .filter((e) => e.kind === 'product' || (e.kind === 'request' && e.raw.stat === 'pending'))
        .slice(0, 40);
    }

    return allEntries
      .map((entry) => {
        const hay = entry.searchText.toLowerCase();
        const allMatch = tokens.every((t) => hay.includes(t));
        if (!allMatch) return null;
        let rank = entry.scoreBoost;
        const lowerTitle = entry.title.toLowerCase();
        if (lowerTitle.startsWith(tokens[0])) rank += 12;
        else if (tokens.every((t) => lowerTitle.includes(t))) rank += 6;
        return { entry, rank };
      })
      .filter((x): x is { entry: SearchEntry; rank: number } => x !== null)
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 50)
      .map((x) => x.entry);
  }, [allEntries, query]);

  const handleCopy = (id: string, val: string) => {
    onCopyText(id, val);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const toneColors: Record<NonNullable<SearchEntry['badgeTone']>, { bg: string; fg: string }> = {
    accent: { bg: 'var(--accent-s)', fg: 'var(--accent)' },
    warn: { bg: 'rgba(245,158,11,0.12)', fg: '#f59e0b' },
    danger: { bg: 'rgba(239,68,68,0.12)', fg: '#ef4444' },
    muted: { bg: 'var(--glass)', fg: 'var(--text-mute)' },
  };

  const renderEntryIcon = (entry: SearchEntry) => {
    switch (entry.kind) {
      case 'product':
        return entry.raw?.image_url ? (
          <img
            src={entry.raw.image_url}
            alt=""
            className="w-7 h-7 rounded-md object-cover shrink-0"
            style={{ border: '1px solid var(--line)' }}
          />
        ) : (
          <ShoppingBag size={15} color="var(--accent)" />
        );
      case 'package':
        return <Layers size={15} color="var(--accent)" />;
      case 'stock':
        return <KeyRound size={15} color={entry.raw?.is_sold ? 'var(--text-faint)' : '#38bdf8'} />;
      case 'bundle':
        return <Boxes size={15} color="#a78bfa" />;
      case 'order':
        return <ReceiptText size={15} color="#34d399" />;
      case 'request':
        return <Inbox size={15} color="#fbbf24" />;
      case 'announcement':
        return <Megaphone size={15} color="#f472b6" />;
      case 'topup':
        return <ReceiptText size={15} color={entry.badgeTone === 'danger' ? '#ef4444' : 'var(--accent)'} />;
      default:
        return <FileText size={15} />;
    }
  };

  return (
    <div ref={wrapRef} className="relative w-full md:flex-1 min-w-0 md:max-w-md">
      {/* Search Trigger Input */}
      <div
        className="flex items-center gap-2 px-2.5 h-9 rounded-lg cursor-text transition-colors"
        style={{
          background: open ? 'var(--bg-1)' : 'var(--input-bg)',
          border: `1px solid ${open ? 'var(--accent-g)' : 'var(--line-2)'}`,
        }}
        onClick={() => {
          setOpen(true);
          setTimeout(() => inputRef.current?.focus(), 10);
        }}
      >
        <Search size={14} style={{ color: open ? 'var(--accent)' : 'var(--text-faint)' }} className="shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          aria-label={isBn ? 'খুঁজুন' : 'Search'}
          className="w-full bg-transparent border-none outline-none text-xs sm:text-[13px] min-w-0"
          style={{ color: 'var(--text)' }}
        />
        {query ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="p-0.5 rounded cursor-pointer shrink-0"
            style={{ color: 'var(--text-mute)', background: 'transparent', border: 'none' }}
          >
            <X size={13} />
          </button>
        ) : (
          <kbd
            className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono shrink-0"
            style={{
              background: 'var(--glass)',
              border: '1px solid var(--line)',
              color: 'var(--text-faint)',
            }}
          >
            Ctrl+K
          </kbd>
        )}
      </div>

      {/* Flat Results Dropdown (no folder rail, no tree expanders) */}
      {open && (
        <div
          className="absolute left-0 right-0 top-[calc(100%+8px)] md:w-[min(calc(100vw-2rem),560px)] z-50 rounded-xl overflow-hidden flex flex-col"
          style={{
            background: 'var(--modal-bg)',
            border: '1px solid var(--line-2)',
            boxShadow: '0 24px 60px -12px rgba(0,0,0,0.65)',
            maxHeight: 'min(65dvh, 480px)',
          }}
        >
          <div className="overflow-y-auto flex-1 divide-y" style={{ borderColor: 'var(--line)' }}>
            {visibleEntries.length === 0 ? (
              <div className="p-6 text-center">
                <div className="text-sm font-medium" style={{ color: 'var(--text-dim)' }}>
                  {isBn ? 'কিছু পাওয়া যায়নি' : 'No matching items'}
                </div>
              </div>
            ) : (
              visibleEntries.map((entry) => {
                const tone = toneColors[entry.badgeTone || 'muted'];

                return (
                  <div
                    key={entry.id}
                    className="px-3 py-2.5 flex flex-wrap sm:flex-nowrap items-start sm:items-center gap-2.5 transition-colors hover:bg-white/[0.02]"
                    style={{ borderBottom: '1px solid var(--line)' }}
                  >
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                      <div className="shrink-0 flex items-center justify-center mt-0.5 sm:mt-0">
                        {renderEntryIcon(entry)}
                      </div>

                      <div
                        className="min-w-0 flex-1 cursor-pointer"
                        onClick={() => {
                          if (entry.kind === 'product') {
                            if (onOpenCatalogProduct) onOpenCatalogProduct(entry.raw.id);
                            else onEditProduct(entry.raw);
                            setOpen(false);
                          } else if (entry.kind === 'package') {
                            if (onOpenCatalogProduct && entry.raw.product_id) {
                              onOpenCatalogProduct(entry.raw.product_id);
                            } else {
                              onEditPackage(entry.raw);
                            }
                            setOpen(false);
                          } else if (entry.kind === 'stock') {
                            if (entry.raw.secretVal) {
                              handleCopy(entry.id, entry.raw.secretVal);
                            }
                          } else if (entry.kind === 'order') {
                            onNavigateTab('orders', { search: String(entry.raw.id).slice(0, 8) });
                            setOpen(false);
                          } else if (entry.kind === 'request') {
                            onNavigateTab('requests', { search: entry.raw.product_name });
                            setOpen(false);
                          } else if (entry.kind === 'announcement') {
                            onEditAnnouncement(entry.raw);
                            setOpen(false);
                          } else if (entry.kind === 'topup') {
                            onNavigateTab('transactions', {
                              search: entry.raw.txn_id || entry.raw.merchant_order_id || String(entry.raw.amount || ''),
                            });
                            setOpen(false);
                          } else if (entry.kind === 'bundle') {
                            onNavigateTab('bundles');
                            setOpen(false);
                          }
                        }}
                      >
                        <div className="flex items-start sm:items-center gap-1.5 min-w-0">
                          <span
                            className={`text-xs sm:text-[13px] font-semibold line-clamp-2 sm:truncate min-w-0 ${entry.kind === 'stock' ? 'font-mono' : ''}`}
                            style={{ color: 'var(--text)' }}
                          >
                            {entry.kind === 'stock'
                              ? revealedIds[entry.id]
                                ? entry.raw.secretVal || entry.title
                                : entry.raw.maskedTitle || entry.title
                              : highlightMatch(entry.title, query)}
                          </span>
                          {entry.badgeText && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[11px] font-semibold shrink-0"
                              style={{ background: tone.bg, color: tone.fg }}
                            >
                              {entry.badgeText}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] mt-0.5 min-w-0">
                          <span className="truncate max-w-full" style={{ color: 'var(--text-faint)' }}>
                            {highlightMatch(entry.subtitle, query)}
                          </span>
                          <span className="shrink-0" style={{ color: 'var(--text-mute)' }}>
                            · {entry.meta}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Direct Inline Actions */}
                    <div className="flex items-center justify-end gap-1 shrink-0 w-full sm:w-auto pl-7 sm:pl-0">
                      {entry.kind === 'product' && (
                        <>
                          {onOpenCatalogProduct && (
                            <button
                              type="button"
                              onClick={() => {
                                onOpenCatalogProduct(entry.raw.id);
                                setOpen(false);
                              }}
                              title={isBn ? 'ক্যাটালগ ফ্লোতে খুলুন' : 'Manage Packages & Maintenance'}
                              className="px-2 py-1 rounded text-[11px] font-medium cursor-pointer hidden sm:inline-flex items-center gap-1"
                              style={{
                                background: entry.raw.is_maintenance ? 'rgba(245,158,11,0.12)' : 'var(--glass)',
                                border: '1px solid var(--line)',
                                color: entry.raw.is_maintenance ? '#f59e0b' : 'var(--text-dim)',
                              }}
                            >
                              <Wrench size={11} /> Manage
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              onAddPackage(entry.raw.id);
                              setOpen(false);
                            }}
                            title="Add Package"
                            className="px-2 py-1 rounded text-[11px] font-medium cursor-pointer hidden sm:inline-flex items-center gap-1"
                            style={{
                              background: 'var(--glass)',
                              border: '1px solid var(--line)',
                              color: 'var(--text-dim)',
                            }}
                          >
                            <Plus size={11} /> Pkg
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onEditProduct(entry.raw);
                              setOpen(false);
                            }}
                            title="Edit Product"
                            className="w-7 h-7 rounded flex items-center justify-center cursor-pointer"
                            style={{
                              background: 'var(--glass)',
                              border: '1px solid var(--line)',
                              color: 'var(--text-dim)',
                            }}
                          >
                            <Edit2 size={12} />
                          </button>
                        </>
                      )}

                      {entry.kind === 'package' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onAddStock(entry.raw.id);
                              setOpen(false);
                            }}
                            title="Add Stock"
                            className="px-2 py-1 rounded text-[11px] font-medium cursor-pointer hidden sm:inline-flex items-center gap-1"
                            style={{
                              background: 'var(--accent-s)',
                              border: '1px solid var(--accent-g)',
                              color: 'var(--accent)',
                            }}
                          >
                            <Plus size={11} /> Stock
                          </button>
                          <button
                            type="button"
                            onClick={() => onTogglePackage(entry.raw.id, entry.raw.is_active)}
                            title="Toggle Active"
                            className="px-2 py-1 rounded text-[11px] font-semibold cursor-pointer"
                            style={{
                              background: entry.raw.is_active ? 'var(--accent-s)' : 'var(--glass)',
                              border: '1px solid var(--line)',
                              color: entry.raw.is_active ? 'var(--accent)' : 'var(--text-mute)',
                            }}
                          >
                            {entry.raw.is_active ? 'On' : 'Off'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onEditPackage(entry.raw);
                              setOpen(false);
                            }}
                            title="Edit Package"
                            className="w-7 h-7 rounded flex items-center justify-center cursor-pointer"
                            style={{
                              background: 'var(--glass)',
                              border: '1px solid var(--line)',
                              color: 'var(--text-dim)',
                            }}
                          >
                            <Edit2 size={12} />
                          </button>
                        </>
                      )}

                      {entry.kind === 'stock' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedIds((prev) => ({
                                ...prev,
                                [entry.id]: !prev[entry.id],
                              }))
                            }
                            title={revealedIds[entry.id] ? 'Hide' : 'Reveal'}
                            aria-label={revealedIds[entry.id] ? 'Hide secret' : 'Reveal secret'}
                            className="w-7 h-7 rounded flex items-center justify-center cursor-pointer"
                            style={{
                              background: revealedIds[entry.id] ? 'rgba(245,158,11,0.12)' : 'var(--glass)',
                              border: '1px solid var(--line)',
                              color: revealedIds[entry.id] ? '#f59e0b' : 'var(--text-dim)',
                            }}
                          >
                            {revealedIds[entry.id] ? <EyeOff size={12} /> : <Eye size={12} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(entry.id, entry.raw.secretVal || '')}
                            title="Copy"
                            className="w-7 h-7 rounded flex items-center justify-center cursor-pointer"
                            style={{
                              background: copiedId === entry.id ? 'var(--accent-s)' : 'var(--glass)',
                              border: '1px solid var(--line)',
                              color: copiedId === entry.id ? 'var(--accent)' : 'var(--text-dim)',
                            }}
                          >
                            {copiedId === entry.id ? <Check size={12} /> : <Copy size={12} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onNavigateTab('stock', { search: entry.raw.prodName || '' });
                              setOpen(false);
                            }}
                            title="Open in Stock"
                            className="w-7 h-7 rounded flex items-center justify-center cursor-pointer"
                            style={{
                              background: 'var(--glass)',
                              border: '1px solid var(--line)',
                              color: 'var(--text-mute)',
                            }}
                          >
                            <ArrowUpRight size={12} />
                          </button>
                        </>
                      )}

                      {entry.kind === 'request' && entry.raw.stat === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onDoneRequest(entry.raw.id)}
                          title="Mark Done"
                          className="px-2 py-1 rounded text-[11px] font-medium cursor-pointer inline-flex items-center gap-1"
                          style={{
                            background: 'var(--accent-s)',
                            border: '1px solid var(--accent-g)',
                            color: 'var(--accent)',
                          }}
                        >
                          <CheckCircle size={11} /> Done
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
