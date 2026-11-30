/**
 * @license SPDX-License-Identifier: Apache-2.0
 * Orders — operational order log with key vault deep links
 */

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLang } from '../context/LangContext';
import { Order } from '../types';
import { ShoppingBag, ArrowRight, CreditCard, Key } from 'lucide-react';
import { M3CircularProgress } from '../components/M3Progress';
import { formatDurationShort } from '../utils/duration';

export default function Orders() {
  const { user } = useAuth();
  const { showError } = useToast();
  const { lang } = useLang();
  const isBn = lang === 'bn';

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadUserOrders() {
      if (!user) return;
      try {
        setLoading(true);
        const { data, error } = await supabase
          .from('orders')
          .select(`
            id,
            user_id,
            source,
            package_id,
            bundle_id,
            amount_paid,
            status:stat,
            created_at,
            delivered_at,
            packages:package_id (
              *,
              products:product_id (
                id,
                name,
                image_url
              )
            ),
            custom_bundles:bundle_id (
              name
            )
          `)
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });

        if (error) throw error;
        setOrders((data as any[]) || []);
      } catch (err: any) {
        console.error('Error fetching orders:', err);
        showError('Failed to load orders from database');
      } finally {
        setLoading(false);
      }
    }
    loadUserOrders();
  }, [user, showError]);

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

  const statusCfg = {
    pending: { label: isBn ? 'পেন্ডিং' : 'Pending', cls: 'badge-yellow' },
    completed: { label: isBn ? 'ডেলিভার্ড' : 'Delivered', cls: 'badge-green' },
    delivered: { label: isBn ? 'ডেলিভার্ড' : 'Delivered', cls: 'badge-green' },
    cancelled: { label: isBn ? 'বাতিল' : 'Cancelled', cls: 'badge-dim' },
  };

  if (loading) {
    return (
      <div className="page-enter page-wrap flex items-center justify-center">
        <div className="text-center">
          <div className="flex justify-center mb-2.5">
            <M3CircularProgress size={40} showTrack label="Loading orders" />
          </div>
          <p className="font-mono text-xs" style={{ color: 'var(--text-mute)' }}>
            {isBn ? 'অর্ডার লোড হচ্ছে…' : 'Loading orders…'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-enter page-wrap">
      <div className="max-w-[780px] mx-auto px-4 pt-5 pb-10">
        {/* Page header */}
        <div
          className="flex items-center justify-between pb-3.5 mb-5"
          style={{ borderBottom: '1px solid var(--line)' }}
        >
          <div>
            <h1 className="m-0 text-xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
              {isBn ? 'আমার অর্ডারসমূহ' : 'Orders'}
            </h1>
            <p className="m-0 mt-0.5 text-xs" style={{ color: 'var(--text-mute)' }}>
              {orders.length} {isBn ? 'টি মোট অর্ডার' : 'total orders'}
            </p>
          </div>
          <Link
            to="/codes"
            className="btn-ghost no-underline text-xs"
            style={{ minHeight: 38, padding: '0.45rem 0.85rem' }}
          >
            <Key size={13} color="var(--accent)" />
            <span>{isBn ? 'কী ভল্ট' : 'Key Vault'}</span>
          </Link>
        </div>

        {orders.length > 0 ? (
          <div className="flex flex-col gap-3">
            {orders.map((order) => {
              let productName = '';
              let coverUrl = '';
              let daysStr = '';

              if (order.source === 'bundle' && order.custom_bundles) {
                productName = order.custom_bundles.name || 'Bundle';
                daysStr = 'Bundle';
              } else if (order.packages) {
                const pkg = order.packages as any;
                productName = pkg.products?.name || 'Product';
                coverUrl = pkg.products?.image_url || '';
                daysStr = formatDurationShort(pkg);
              } else {
                productName = 'Digital item';
              }

              const displayId = order.id.slice(-5).toUpperCase();
              const cfg = (statusCfg as any)[order.status] || { label: order.status, cls: 'badge-dim' };
              const isDelivered = String(order.status) === 'delivered' || order.status === 'completed';

              return (
                <div
                  key={order.id}
                  className="glass-card--static p-4 flex items-center justify-between gap-3.5 flex-wrap"
                >
                  <div className="flex items-center gap-3.5 flex-1 min-w-0">
                    <div
                      className="w-12 h-12 rounded-xl overflow-hidden shrink-0 flex items-center justify-center"
                      style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}
                    >
                      {coverUrl ? (
                        <img
                          src={coverUrl}
                          alt={productName}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <ShoppingBag size={18} color="var(--text-mute)" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums" style={{ color: 'var(--text-faint)' }}>
                        <span>#ORD-{displayId}</span>
                        <span>·</span>
                        <span>{formatDate(order.created_at)}</span>
                      </div>
                      <div className="font-semibold text-sm truncate mt-0.5" style={{ color: 'var(--text)' }}>
                        {productName}
                      </div>
                      {daysStr && (
                        <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--accent)' }}>
                          {daysStr}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div className="font-mono font-semibold text-base tabular-nums" style={{ color: 'var(--text)' }}>
                      ৳{Number(order.amount_paid).toLocaleString()}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`badge ${cfg.cls}`}>{cfg.label}</span>
                      {isDelivered && (
                        <Link
                          to="/codes"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold no-underline"
                          style={{
                            background: 'var(--accent-s)',
                            border: '1px solid var(--accent-g)',
                            color: 'var(--accent)',
                          }}
                        >
                          <Key size={11} />
                          <span>{isBn ? 'কী দেখুন' : 'Key'}</span>
                        </Link>
                      )}
                      {order.status === 'pending' && (
                        <Link
                          to="/add-fund"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold no-underline font-mono"
                          style={{
                            background: 'rgba(245,158,11,0.12)',
                            border: '1px solid rgba(245,158,11,0.28)',
                            color: '#fbbf24',
                          }}
                        >
                          <CreditCard size={11} />
                          <span>{isBn ? 'পে করুন' : 'Pay'}</span>
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state glass-card--static">
            <ShoppingBag size={32} color="var(--text-faint)" />
            <h3 className="m-0 font-semibold text-base" style={{ color: 'var(--text-dim)' }}>
              {isBn ? 'এখনও কোনো অর্ডার নেই' : 'No orders yet'}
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
