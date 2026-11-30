import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  ShoppingBag,
  Layers,
  Package as PackageIcon,
  ChevronRight,
  X,
} from 'lucide-react';
import type { Category, CustomBundle, Package, Product } from '../types';
import { findProductCategory, getEffectiveMaintenance } from '../utils/maintenance';
import { formatDurationFull, getDurationSearchTokens } from '../utils/duration';

export interface UnifiedStoreSearchProps {
  variant: 'inline' | 'modal';
  isBn: boolean;
  categories: Category[];
  products: Product[];
  packages: Package[];
  bundles: CustomBundle[];
  stockCounts: Record<string, number>;
  query?: string;
  onQueryChange?: (q: string) => void;
  onSelectCategory?: (categoryName: string) => void;
  isOpen?: boolean;
  onClose?: () => void;
}

interface StoreEntry {
  id: string;
  kind: 'product' | 'package' | 'bundle';
  title: string;
  subtitle: string;
  priceText?: string;
  inStock: boolean;
  imageUrl?: string;
  searchText: string;
  rankBoost: number;
  raw: any;
}

function highlightText(text: string, query: string) {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (!tokens.length || !text) return text;
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    tokens.some((t) => part.toLowerCase() === t) ? (
      <mark
        key={idx}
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
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export default function UnifiedStoreSearch({
  variant,
  isBn,
  categories,
  products,
  packages,
  bundles,
  stockCounts,
  query: controlledQuery,
  onQueryChange,
  isOpen = false,
  onClose,
}: UnifiedStoreSearchProps) {
  const navigate = useNavigate();
  const [internalQuery, setInternalQuery] = useState('');
  const [inlineFocused, setInlineFocused] = useState(false);

  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const query = controlledQuery !== undefined ? controlledQuery : internalQuery;
  const setQuery = (val: string) => {
    if (onQueryChange) onQueryChange(val);
    else setInternalQuery(val);
  };

  useEffect(() => {
    if (variant === 'modal' && isOpen) {
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [variant, isOpen]);

  useEffect(() => {
    if (variant !== 'inline' || !inlineFocused) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setInlineFocused(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [variant, inlineFocused]);

  useEffect(() => {
    if (variant !== 'modal' || !isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [variant, isOpen, onClose]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const allEntries = useMemo<StoreEntry[]>(() => {
    const list: StoreEntry[] = [];

    for (const prod of products) {
      const catObj = findProductCategory(prod, categories);
      const prodPkgs = packages.filter((pk) => pk.product_id === prod.id);
      const totalStock = prodPkgs.reduce((sum, pk) => sum + (!pk.is_maintenance ? (stockCounts[pk.id] || 0) : 0), 0);
      const minPrice = prodPkgs.length ? Math.min(...prodPkgs.map((pk) => Number(pk.price))) : null;
      const allPkgsMaint = prodPkgs.length > 0 && prodPkgs.every((pk) => Boolean(pk.is_maintenance));
      const inMaint = Boolean(catObj?.is_maintenance || prod.is_maintenance || allPkgsMaint);
      const stockLabel = inMaint
        ? isBn
          ? 'মেইনটেন্যান্স'
          : 'Maintenance'
        : totalStock > 0
          ? isBn
            ? 'স্টক আছে'
            : 'In stock'
          : isBn
            ? 'স্টক শেষ'
            : 'Out of stock';
      list.push({
        id: `prod:${prod.id}`,
        kind: 'product',
        title: prod.name,
        subtitle: `${prod.category ? `${prod.category} · ` : ''}${stockLabel}`,
        priceText: minPrice !== null ? `৳${minPrice.toLocaleString()}` : undefined,
        inStock: !inMaint && totalStock > 0,
        imageUrl: prod.image_url || undefined,
        searchText: `${prod.name} ${prod.category || ''} ${prod.description || ''} ${inMaint ? 'maintenance' : ''}`,
        rankBoost: 8,
        raw: prod,
      });
    }

    for (const pk of packages) {
      const prod = productMap.get(pk.product_id);
      if (!prod) continue;
      const catObj = findProductCategory(prod, categories);
      const maint = getEffectiveMaintenance({ category: catObj, product: prod, pkg: pk });
      const avail = stockCounts[pk.id] || 0;
      list.push({
        id: `pkg:${pk.id}`,
        kind: 'package',
        title: `${prod.name} — ${formatDurationFull(pk, isBn)}`,
        subtitle: `${prod.category ? `${prod.category} · ` : ''}${
          maint.inMaintenance
            ? isBn
              ? 'মেইনটেন্যান্স'
              : 'Maintenance'
            : avail > 0
              ? `${avail} ${isBn ? 'টি আছে' : 'in stock'}`
              : isBn
                ? 'স্টক শেষ'
                : 'Out of stock'
        }`,
        priceText: `৳${Number(pk.price).toLocaleString()}`,
        inStock: !maint.inMaintenance && avail > 0,
        imageUrl: prod.image_url || undefined,
        searchText: `${prod.name} ${prod.category || ''} ${getDurationSearchTokens(pk)} ৳${pk.price} ${pk.price} ${maint.inMaintenance ? 'maintenance' : ''}`,
        rankBoost: 5,
        raw: { ...pk, product: prod },
      });
    }

    for (const bnd of bundles) {
      list.push({
        id: `bnd:${bnd.id}`,
        kind: 'bundle',
        title: bnd.name,
        subtitle: bnd.description || (isBn ? 'বান্ডেল প্যাক' : 'Bundle pack'),
        priceText: `৳${Number(bnd.price).toLocaleString()}`,
        inStock: true,
        searchText: `${bnd.name} ${bnd.description || ''} ${bnd.price} bundle`,
        rankBoost: 4,
        raw: bnd,
      });
    }

    return list;
  }, [categories, products, packages, bundles, stockCounts, productMap, isBn]);

  const visibleEntries = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    if (!tokens.length) {
      return allEntries.filter((e) => e.kind === 'product' || e.kind === 'bundle').slice(0, 30);
    }

    return allEntries
      .map((entry) => {
        const hay = entry.searchText.toLowerCase();
        if (!tokens.every((t) => hay.includes(t))) return null;
        let rank = entry.rankBoost;
        const lowerTitle = entry.title.toLowerCase();
        if (lowerTitle.startsWith(tokens[0])) rank += 10;
        else if (tokens.every((t) => lowerTitle.includes(t))) rank += 5;
        return { entry, rank };
      })
      .filter((x): x is { entry: StoreEntry; rank: number } => x !== null)
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 35)
      .map((x) => x.entry);
  }, [allEntries, query]);

  const openEntry = (entry: StoreEntry) => {
    if (entry.kind === 'product') {
      navigate(`/topup/${entry.raw.id}`);
    } else if (entry.kind === 'package') {
      navigate(`/topup/${entry.raw.product_id}`);
    } else if (entry.kind === 'bundle') {
      navigate('/bundles');
    }
    setInlineFocused(false);
    onClose?.();
  };

  const renderThumb = (entry: StoreEntry) => {
    if (entry.imageUrl) {
      return (
        <img
          src={entry.imageUrl}
          alt=""
          className="w-10 h-10 rounded-lg object-cover shrink-0"
          style={{ border: '1px solid var(--line)', background: 'var(--bg-2)' }}
          referrerPolicy="no-referrer"
        />
      );
    }

    const icon =
      entry.kind === 'package' ? (
        <Layers size={15} color="var(--accent)" />
      ) : entry.kind === 'bundle' ? (
        <PackageIcon size={15} color="var(--accent)" />
      ) : (
        <ShoppingBag size={15} color="var(--text-mute)" />
      );

    return (
      <div
        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
        style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}
      >
        {icon}
      </div>
    );
  };

  const renderResultsBody = () => (
    <div
      className="rounded-xl overflow-hidden flex flex-col"
      style={{
        background: 'var(--modal-bg)',
        border: '1px solid var(--line-2)',
        boxShadow: '0 20px 48px -12px rgba(0,0,0,0.4)',
        maxHeight: variant === 'modal' ? 'min(70vh, 500px)' : 'min(58vh, 380px)',
      }}
    >
      <div className="overflow-y-auto flex-1 divide-y" style={{ borderColor: 'var(--line)' }}>
        {visibleEntries.length === 0 ? (
          <div className="p-6 text-center">
            <div className="text-sm font-medium" style={{ color: 'var(--text-dim)' }}>
              {isBn ? 'কিছু পাওয়া যায়নি' : 'No matching products'}
            </div>
          </div>
        ) : (
          visibleEntries.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => openEntry(entry)}
              className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left cursor-pointer transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
              style={{ background: 'transparent', border: 'none', borderBottom: '1px solid var(--line)' }}
            >
              {renderThumb(entry)}

              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold truncate" style={{ color: 'var(--text)' }}>
                  {highlightText(entry.title, query)}
                </div>
                <div className="text-xs truncate mt-0.5" style={{ color: 'var(--text-mute)' }}>
                  {highlightText(entry.subtitle, query)}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {entry.priceText && (
                  <span
                    className="font-mono text-[13px] font-semibold tabular-nums"
                    style={{ color: entry.inStock ? 'var(--accent)' : 'var(--text-mute)' }}
                  >
                    {entry.priceText}
                  </span>
                )}
                <ChevronRight size={15} style={{ color: 'var(--text-faint)' }} />
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );

  if (variant === 'modal') {
    if (!isOpen) return null;
    return (
      <div
        className="fixed inset-0 z-[120] flex items-start justify-center p-3 sm:p-6 pt-16 sm:pt-20"
        style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        <div className="w-full max-w-2xl flex flex-col gap-2">
          <div
            className="flex items-center gap-2.5 px-3.5 h-12 rounded-xl"
            style={{
              background: 'var(--modal-bg)',
              border: '1px solid var(--line-2)',
              boxShadow: '0 12px 32px rgba(0,0,0,0.35)',
            }}
          >
            <Search size={16} style={{ color: 'var(--text-mute)' }} className="shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={isBn ? 'প্রোডাক্ট খুঁজুন' : 'Search products'}
              className="flex-1 bg-transparent border-none outline-none text-sm"
              style={{ color: 'var(--text)' }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-1 rounded-md cursor-pointer"
                style={{ color: 'var(--text-mute)', background: 'transparent', border: 'none' }}
              >
                <X size={14} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="px-2 py-1 rounded-md text-[11px] font-mono cursor-pointer"
              style={{
                background: 'var(--bg-2)',
                border: '1px solid var(--line)',
                color: 'var(--text-mute)',
              }}
            >
              ESC
            </button>
          </div>
          {renderResultsBody()}
        </div>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <Search
          size={15}
          style={{
            position: 'absolute',
            left: 12,
            top: '50%',
            transform: 'translateY(-50%)',
            color: inlineFocused ? 'var(--accent)' : 'var(--text-faint)',
            pointerEvents: 'none',
          }}
        />
        <input
          ref={inputRef}
          type="search"
          aria-label={isBn ? 'প্রোডাক্ট খুঁজুন' : 'Search products'}
          value={query}
          onFocus={() => setInlineFocused(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!inlineFocused) setInlineFocused(true);
          }}
          className="lumen-input-plain"
          style={{ paddingLeft: '2.25rem', paddingRight: query ? '2.4rem' : '0.875rem' }}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            style={{
              position: 'absolute',
              right: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'var(--bg-2)',
              border: '1px solid var(--line)',
              borderRadius: 6,
              padding: 4,
              cursor: 'pointer',
              color: 'var(--text-mute)',
              display: 'flex',
            }}
          >
            <X size={12} />
          </button>
        )}
      </div>

      {inlineFocused && query.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40">
          {renderResultsBody()}
        </div>
      )}
    </div>
  );
}
