import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Product } from '../types';
import { useLang } from '../context/LangContext';

interface ProductCardProps {
  product: Product;
  minPrice: number | null;
  hasStock: boolean;
  demoUrl: string | null;
  inMaintenance?: boolean;
}

export default function ProductCard({ product, minPrice, hasStock, inMaintenance = false }: ProductCardProps) {
  const { lang } = useLang();
  const isBn = lang === 'bn';
  const [imgError, setImgError] = useState(false);

  const showImage = Boolean(product.image_url && !imgError);
  const initials = (product.name || 'PB')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');

  const statusColor = inMaintenance ? '#f59e0b' : hasStock ? 'var(--accent)' : '#ef4444';
  const statusLabel = inMaintenance
    ? isBn
      ? 'মেইনটেন্যান্স'
      : 'Maintenance'
    : hasStock
      ? isBn
        ? 'স্টক আছে'
        : 'In stock'
      : isBn
        ? 'স্টক শেষ'
        : 'Out of stock';

  return (
    <Link
      to={`/topup/${product.id}`}
      className="product-card flex flex-col no-underline group"
    >
      {/* 4:3 Product Thumbnail — zero corner badge overlays */}
      <div
        className="relative overflow-hidden shrink-0"
        style={{
          aspectRatio: '4/3',
          background: 'var(--bg-2)',
          borderBottom: '1px solid var(--line)',
        }}
      >
        {showImage ? (
          <>
            <img
              src={product.image_url}
              alt={product.name}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover block transition-transform duration-200 group-hover:scale-[1.03]"
              style={{ opacity: inMaintenance ? 0.68 : 1 }}
              referrerPolicy="no-referrer"
              loading="lazy"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-10 pointer-events-none"
              style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.28), transparent)' }}
            />
          </>
        ) : (
          <div
            className="w-full h-full flex flex-col items-center justify-center gap-1"
            style={{
              background:
                'radial-gradient(circle at 30% 25%, var(--accent-s) 0%, transparent 62%), var(--bg-2)',
            }}
          >
            <span
              className="font-mono text-2xl font-semibold tracking-tight"
              style={{ color: 'var(--text-dim)' }}
            >
              {initials}
            </span>
            {product.category && (
              <span className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                {product.category}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-3.5 flex-1 flex flex-col gap-1.5">
        {/* Quiet unboxed category & availability line */}
        <div
          className="flex items-center gap-1.5 text-[11px] font-medium min-w-0"
          style={{ color: inMaintenance ? '#f59e0b' : 'var(--text-mute)' }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ background: statusColor }}
          />
          <span className="truncate">
            {product.category ? `${product.category} · ` : ''}
            {statusLabel}
          </span>
        </div>

        {/* Product Title */}
        <h3
          className="m-0 font-semibold text-sm leading-snug line-clamp-2"
          style={{ color: 'var(--text)' }}
        >
          {product.name}
        </h3>

        {/* Price Baseline & Buy Action */}
        <div
          className="mt-auto pt-2.5 flex items-center justify-between gap-2"
          style={{ borderTop: '1px solid var(--line)' }}
        >
          <span
            className="font-mono text-[15px] font-semibold tabular-nums"
            style={{ color: !inMaintenance && hasStock ? 'var(--text)' : 'var(--text-faint)' }}
          >
            {minPrice !== null ? `৳${minPrice.toLocaleString()}` : '--'}
          </span>
          <span
            className="inline-flex items-center gap-0.5 text-xs font-semibold shrink-0 whitespace-nowrap"
            style={{
              color: inMaintenance ? '#f59e0b' : hasStock ? 'var(--accent)' : 'var(--text-faint)',
            }}
          >
            {inMaintenance
              ? isBn
                ? 'বন্ধ'
                : 'Paused'
              : hasStock
                ? isBn
                  ? 'কিনুন'
                  : 'Buy'
                : isBn
                  ? 'দেখুন'
                  : 'View'}
            <ArrowUpRight size={13} />
          </span>
        </div>
      </div>
    </Link>
  );
}
