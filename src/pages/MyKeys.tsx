/**
 * @license SPDX-License-Identifier: Apache-2.0
 * MyKeys — digital key & credential vault with direct product setup guide links
 */

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLang } from '../context/LangContext';
import { Key, ShieldCheck, Copy, Check, RefreshCw, BookOpen, ArrowRight } from 'lucide-react';
import { M3CircularProgress } from '../components/M3Progress';
import { formatDurationShort } from '../utils/duration';

export default function MyKeys() {
  const { user } = useAuth();
  const { showError, showSuccess } = useToast();
  const { lang } = useLang();
  const isBn = lang === 'bn';

  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchPurchasedCodes = async () => {
    if (!user) return;
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('orders')
        .select(`
          id,
          created_at,
          amount_paid,
          stat,
          packages:package_id (
            *,
            products:product_id (
              id,
              name
            )
          ),
          custom_bundles:bundle_id (
            name
          ),
          order_items (
            stock_items:stock_item_id (
              id,
              item_type,
              key_value,
              username,
              password
            )
          )
        `)
        .eq('user_id', user.id)
        .in('stat', ['delivered', 'completed'])
        .order('created_at', { ascending: false });

      if (error) throw error;
      setItems(data || []);
    } catch (err: any) {
      console.error('Error loading purchased items:', err);
      showError('Failed to load purchased keys and codes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPurchasedCodes();
  }, [user]);

  const formatDate = (dateString: string) => {
    if (!dateString) return '';
    try {
      const d = new Date(dateString);
      const pad = (n: number) => n.toString().padStart(2, '0');
      return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch {
      return dateString;
    }
  };

  const getDeliverableContent = (stockItem: any) => {
    if (!stockItem) return 'No license data available';
    if (stockItem.item_type === 'key') return stockItem.key_value || 'Key not found';
    if (stockItem.item_type === 'credential') return `USER: ${stockItem.username || ''} PASS: ${stockItem.password || ''}`;
    if (stockItem.item_type === 'custom') return stockItem.key_value || 'No info available';
    return stockItem.key_value || '';
  };

  const handleCopy = (itemId: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(itemId);
    showSuccess(isBn ? 'কোড কপি হয়েছে' : 'Code copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (loading) {
    return (
      <div className="page-enter page-wrap flex items-center justify-center">
        <div className="text-center">
          <div className="flex justify-center mb-2.5">
            <M3CircularProgress size={40} showTrack label="Loading key vault" />
          </div>
          <p className="font-mono text-xs" style={{ color: 'var(--text-mute)' }}>
            {isBn ? 'ভল্ট লোড হচ্ছে…' : 'Loading key vault…'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-enter page-wrap">
      <div className="max-w-[780px] mx-auto px-4 pt-5 pb-10">
        {/* Header */}
        <div
          className="flex items-center justify-between pb-3.5 mb-5"
          style={{ borderBottom: '1px solid var(--line)' }}
        >
          <div>
            <h1 className="m-0 text-xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
              {isBn ? 'আমার কী ভল্ট' : 'My Keys'}
            </h1>
            <p className="m-0 mt-0.5 text-xs" style={{ color: 'var(--text-mute)' }}>
              {items.length} {isBn ? 'টি ডেলিভার্ড আইটেম' : 'delivered licenses & accounts'}
            </p>
          </div>
          <button
            type="button"
            onClick={fetchPurchasedCodes}
            className="w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer"
            style={{
              background: 'var(--bg-1)',
              border: '1px solid var(--line-2)',
              color: 'var(--text-dim)',
            }}
            title="Refresh"
            aria-label="Refresh keys"
          >
            <RefreshCw size={15} />
          </button>
        </div>

        {items.length > 0 ? (
          <div className="flex flex-col gap-4">
            {items.map((order) => {
              let packLabel = '';
              let productName = '';
              let productId: string | null = null;

              if (order.packages) {
                const pkg = order.packages;
                productId = pkg.product_id || pkg.products?.id || null;
                productName = pkg.products?.name || 'Product';
                packLabel = `${productName} · ${formatDurationShort(pkg)}`;
              } else if (order.custom_bundles) {
                productName = order.custom_bundles.name || 'Bundle';
                packLabel = `${productName} · Bundle`;
              } else {
                productName = 'License';
                packLabel = 'License';
              }

              const orderItemsList = order.order_items || [];

              return (
                <div key={order.id} className="glass-card--static p-4 sm:p-5">
                  {/* Order meta header */}
                  <div
                    className="flex justify-between items-start pb-3.5 mb-3.5 flex-wrap gap-2"
                    style={{ borderBottom: '1px solid var(--line)' }}
                  >
                    <div className="min-w-0">
                      <h3 className="m-0 font-semibold text-sm sm:text-base" style={{ color: 'var(--text)' }}>
                        {packLabel}
                      </h3>
                      <div
                        className="mt-1 text-xs font-mono tabular-nums"
                        style={{ color: 'var(--text-faint)' }}
                      >
                        {formatDate(order.created_at)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="badge badge-green inline-flex">
                        <ShieldCheck size={10} /> {isBn ? 'ডেলিভার্ড' : 'Delivered'}
                      </span>
                      <div className="font-mono text-xs tabular-nums mt-1" style={{ color: 'var(--text-mute)' }}>
                        ৳{Number(order.amount_paid).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {/* Keys */}
                  {orderItemsList.length > 0 ? (
                    <div className="flex flex-col gap-3">
                      {orderItemsList.map((itemObj: any, index: number) => {
                        const stockItem = itemObj.stock_items;
                        if (!stockItem) return null;
                        const deliveryVal = getDeliverableContent(stockItem);
                        const keyId = `${order.id}-${stockItem.id}`;
                        const isCopied = copiedId === keyId;
                        const displayIdx = orderItemsList.length > 1 ? ` #${index + 1}` : '';

                        return (
                          <div key={stockItem.id}>
                            <div
                              className="text-[11px] font-medium mb-1.5 font-mono"
                              style={{ color: 'var(--text-mute)' }}
                            >
                              {isBn ? 'অ্যাক্টিভেশন কোড' : 'Activation code'}
                              {displayIdx} · {stockItem.item_type}
                            </div>
                            <div
                              className="flex items-center gap-3 rounded-xl px-3.5 py-3"
                              style={{
                                background: 'var(--code-bg)',
                                border: '1px solid var(--code-border)',
                              }}
                            >
                              <code
                                className="flex-1 font-mono text-[13px] font-semibold break-all select-all"
                                style={{ color: 'var(--accent)' }}
                              >
                                {deliveryVal}
                              </code>
                              <button
                                type="button"
                                onClick={() => handleCopy(keyId, deliveryVal)}
                                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                                style={{
                                  background: isCopied ? 'var(--accent-s)' : 'var(--bg-1)',
                                  border: `1px solid ${isCopied ? 'var(--accent-g)' : 'var(--line-2)'}`,
                                  color: isCopied ? 'var(--accent)' : 'var(--text-dim)',
                                }}
                              >
                                {isCopied ? (
                                  <>
                                    <Check size={12} /> {isBn ? 'কপি' : 'Copied'}
                                  </>
                                ) : (
                                  <>
                                    <Copy size={12} /> {isBn ? 'কপি' : 'Copy'}
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      className="p-4 text-center rounded-xl font-mono text-xs"
                      style={{
                        background: 'var(--code-bg)',
                        border: '1px solid var(--code-border)',
                        color: 'var(--text-mute)',
                      }}
                    >
                      No delivery content available.
                    </div>
                  )}

                  {/* Footer action: jump straight to Product Setup Tutorial & Downloads */}
                  {productId && (
                    <div
                      className="mt-3.5 pt-3 flex items-center justify-end"
                      style={{ borderTop: '1px solid var(--line)' }}
                    >
                      <Link
                        to={`/topup/${productId}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold no-underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        <BookOpen size={13} />
                        <span>{isBn ? 'সেটআপ গাইড ও ফাইল দেখুন' : 'Open Setup Guide & Files'}</span>
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state glass-card--static">
            <Key size={32} color="var(--text-faint)" />
            <h3 className="m-0 font-semibold text-base" style={{ color: 'var(--text-dim)' }}>
              {isBn ? 'এখনও কোনো কী নেই' : 'No keys yet'}
            </h3>
            <Link to="/" className="btn-accent no-underline">
              <span>{isBn ? 'স্টোরে যান' : 'Browse Store'}</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
