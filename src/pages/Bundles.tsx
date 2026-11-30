/**
 * @license SPDX-License-Identifier: Apache-2.0
 * LUMEN Bundles — custom bundle purchase page
 */

import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Package, ShieldCheck, Zap, Coins, Check, Copy, ArrowLeft, Loader2, AlertCircle, Wrench } from 'lucide-react';
import { findProductCategory, getEffectiveMaintenance } from '../utils/maintenance';
import { formatDurationShort } from '../utils/duration';
import type { Category } from '../types';

export default function Bundles() {
  const { user, dbUser, balance, refreshBalance } = useAuth();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();

  const [bundles, setBundles] = useState<any[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [purchaseSuccess, setPurchaseSuccess] = useState(false);
  const [deliveredItems, setDeliveredItems] = useState<any[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchBundles = async () => {
    try {
      setLoading(true);
      const [{ data, error }, { data: catData }] = await Promise.all([
        supabase
          .from('custom_bundles')
          .select(`
            *,
            bundle_components (
              id,
              package_id,
              packages:package_id (
                *,
                products:product_id (
                  id,
                  name,
                  category,
                  category_id,
                  image_url,
                  is_maintenance,
                  maintenance_note
                )
              )
            )
          `)
          .eq('is_active', true),
        supabase.from('categories').select('*'),
      ]);
      if (error) throw error;
      setBundles(data || []);
      setCategories((catData as Category[]) || []);
    } catch (err: any) {
      showError('Failed to load custom bundles list');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchBundles(); }, []);

  const getBundleMaintenance = (bundle: any) => {
    const components = bundle?.bundle_components || [];
    for (const comp of components) {
      const pkg = comp.packages;
      const product = pkg?.products;
      const cat = findProductCategory(product, categories);
      const res = getEffectiveMaintenance({ category: cat, product, pkg });
      if (res.inMaintenance) return res;
    }
    return { inMaintenance: false, scope: null, note: '' };
  };

  const handleBuyBundle = async (bundle: any) => {
    if (!user) { navigate('/login'); return; }
    const maint = getBundleMaintenance(bundle);
    if (maint.inMaintenance) {
      showError(maint.note || 'One or more items in this bundle are under maintenance.');
      return;
    }
    const price = Number(bundle.price);
    setPurchasingId(bundle.id);
    let freshBalance = balance;
    try { freshBalance = await refreshBalance(); } catch (e) { console.warn('Refresh err:', e); }
    if (freshBalance < price) {
      showError('Insufficient wallet balance. Add funds to proceed.');
      setPurchasingId(null);
      return;
    }
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('process_action', {
        p_action: 'buy_bundle',
        p_data: { bundle_id: bundle.id },
      });
      if (rpcError) throw rpcError;
      if (!rpcData?.success) throw new Error('Bundle purchase failed');
      showSuccess('Bundle purchased');
      const deliveredList = (rpcData.delivered || []).map((stk: any, idx: number) => ({
        id: `${rpcData.order_id || 'bundle'}-${idx}`,
        ...stk,
      }));
      setDeliveredItems(deliveredList);
      setPurchaseSuccess(true);
      await refreshBalance();
    } catch (err: any) {
      showError(err.message || 'Bundle processing failed');
    } finally {
      setPurchasingId(null);
    }
  };

  const handleCopyCode = (idStr: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(idStr);
    showSuccess('Code copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (loading) {
    return (
      <div className="page-enter page-wrap flex items-center justify-center">
        <div className="text-center">
          <Loader2 size={30} color="var(--accent)" style={{ animation: 'spin 1s linear infinite', margin: '0 auto 10px' }} />
          <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
          <p className="font-mono text-xs" style={{ color: 'var(--text-mute)' }}>
            Loading bundles…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-enter page-wrap">
      <div className="max-w-[920px] mx-auto px-4 pt-5 pb-10">

        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 mb-5" style={{ borderBottom: '1px solid var(--line)' }}>
          <div>
            <h1 className="m-0 text-xl font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
              Bundles
            </h1>
            <p className="m-0 mt-0.5 text-xs" style={{ color: 'var(--text-mute)' }}>
              {bundles.length} curated value packs
            </p>
          </div>
          <Link to="/" className="btn-ghost no-underline text-xs" style={{ minHeight: 38, padding: '0.45rem 0.85rem' }}>
            <ArrowLeft size={13} /> Store
          </Link>
        </div>

        {/* Purchase success */}
        {purchaseSuccess && deliveredItems.length > 0 && (
          <div style={{
            background: 'var(--accent-s)',
            border: '1px solid var(--accent-g)',
            borderRadius: 20, padding: '1.75rem', marginBottom: '2rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem', marginBottom: '1.25rem' }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <ShieldCheck size={20} color="#000" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontWeight: 600, fontSize: '1rem', color: 'var(--accent)' }}>Bundle acquired</h3>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {deliveredItems.map(item => {
                let displayVal = '';
                if (item.item_type === 'key') displayVal = item.key_value || '';
                else if (item.item_type === 'credential') displayVal = `USER: ${item.username || ''} PASS: ${item.password || ''}`;
                else displayVal = item.key_value || '';
                const isCopied = copiedId === item.id;
                return (
                  <div key={item.id} style={{
                    background: 'var(--code-bg)', border: '1px solid var(--code-border)',
                    borderRadius: 14, padding: '1rem',
                  }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-mute)', fontFamily: 'var(--font-mono)', marginBottom: '0.5rem' }}>
                      {item.product_name} · {item.item_type}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <code style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent)', wordBreak: 'break-all', userSelect: 'all' }}>
                        {displayVal}
                      </code>
                      <button onClick={() => handleCopyCode(item.id, displayVal)} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5, padding: '0.4rem 0.75rem',
                        background: isCopied ? 'var(--accent-s)' : 'var(--glass)',
                        border: `1px solid ${isCopied ? 'var(--accent-g)' : 'var(--line-2)'}`,
                        borderRadius: 8, cursor: 'pointer',
                        color: isCopied ? 'var(--accent)' : 'var(--text-mute)',
                        fontSize: '0.72rem', fontWeight: 600, flexShrink: 0,
                      }}>
                        {isCopied ? <><Check size={11} /> Done</> : <><Copy size={11} /> Copy</>}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.25rem' }}>
              <Link to="/codes" className="btn-accent" style={{ textDecoration: 'none', fontSize: '0.8rem' }}>
                View all keys
              </Link>
              <Link to="/" className="btn-ghost" style={{ textDecoration: 'none', fontSize: '0.8rem' }}>
                Continue shopping
              </Link>
            </div>
          </div>
        )}

        {/* Bundle cards */}
        {bundles.length === 0 ? (
          <div className="empty-state">
            <Package size={32} color="var(--text-faint)" />
            <div>
              <h3 style={{ margin: 0, fontWeight: 600, fontSize: '1rem', color: 'var(--text-dim)' }}>No bundles available</h3>
            </div>
            <Link to="/" className="btn-ghost" style={{ textDecoration: 'none', fontSize: '0.8rem' }}>Store</Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 380px), 1fr))', gap: '1.25rem' }}>
            {bundles.map(bundle => {
              const components = bundle.bundle_components || [];
              const isPurchasing = purchasingId === bundle.id;
              const bundleMaint = getBundleMaintenance(bundle);
              return (
                <div key={bundle.id} style={{
                  background: 'var(--card-bg)',
                  border: '1px solid var(--card-border)', borderRadius: 12,
                  boxShadow: 'var(--shadow-card)',
                  overflow: 'hidden',
                }}>
                  <div style={{ padding: '1.25rem' }}>
                    {/* Bundle header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                      <div>
                        <h3 style={{ margin: '0 0 0.25rem', fontSize: '1rem', fontWeight: 600, color: 'var(--text)' }}>
                          {bundle.name}
                        </h3>
                        {bundle.description && (
                          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-mute)' }}>
                            {bundle.description}
                          </p>
                        )}
                      </div>
                      <div style={{
                        fontFamily: 'var(--font-mono)', fontSize: '1.15rem', fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                        color: 'var(--text)',
                        flexShrink: 0, marginLeft: '1rem',
                      }}>
                        ৳{Number(bundle.price).toLocaleString()}
                      </div>
                    </div>

                    {bundleMaint.inMaintenance && (
                      <div style={{
                        marginBottom: '1rem',
                        padding: '0.65rem 0.85rem',
                        borderRadius: 10,
                        background: 'rgba(245,158,11,0.1)',
                        border: '1px solid rgba(245,158,11,0.3)',
                        color: '#f59e0b',
                        fontSize: '0.75rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                      }}>
                        <Wrench size={14} />
                        <span>{bundleMaint.note || 'Under Maintenance'}</span>
                      </div>
                    )}

                    {/* Components */}
                    {components.length > 0 && (
                      <div style={{ marginBottom: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        {components.map((comp: any) => {
                          const pkg = comp.packages;
                          const product = pkg?.products;
                          return (
                            <div key={comp.id} style={{
                              display: 'flex', alignItems: 'center', gap: '0.6rem',
                              padding: '0.5rem 0.75rem',
                              background: 'var(--bg-2)',
                              border: '1px solid var(--line)',
                              borderRadius: 8,
                            }}>
                              {product?.image_url && (
                                <img src={product.image_url} alt={product.name} style={{ width: 24, height: 24, borderRadius: 5, objectFit: 'cover' }} referrerPolicy="no-referrer" />
                              )}
                              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-dim)', flex: 1 }}>
                                {product?.name || 'Product'}
                              </span>
                              {pkg && formatDurationShort(pkg) !== '—' && (
                                <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', color: 'var(--text-mute)', fontWeight: 600 }}>
                                  {formatDurationShort(pkg)}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Buy button */}
                    {bundleMaint.inMaintenance ? (
                      <button
                        type="button"
                        disabled
                        className="btn-ghost"
                        style={{ width: '100%', opacity: 0.75, cursor: 'not-allowed', color: '#f59e0b', borderColor: 'rgba(245,158,11,0.35)' }}
                      >
                        <Wrench size={14} /> Under Maintenance
                      </button>
                    ) : user ? (
                      <button
                        onClick={() => handleBuyBundle(bundle)}
                        disabled={isPurchasing}
                        className="btn-accent"
                        style={{ width: '100%', opacity: isPurchasing ? 0.7 : 1 }}
                      >
                        {isPurchasing ? (
                          <><Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Purchasing…</>
                        ) : (
                          <><Zap size={15} /> Buy bundle · ৳{Number(bundle.price).toLocaleString()}</>
                        )}
                        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
                      </button>
                    ) : (
                      <Link to="/login" className="btn-primary" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, textDecoration: 'none', width: '100%' }}>
                        Sign in
                      </Link>
                    )}

                    {user && !bundleMaint.inMaintenance && balance < Number(bundle.price) && (
                      <p style={{ margin: '0.75rem 0 0', fontSize: '0.75rem', color: '#fbbf24', display: 'flex', alignItems: 'center', gap: 5 }}>
                        <AlertCircle size={12} /> Low balance.{' '}
                        <Link to="/add-fund" style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>Add funds →</Link>
                      </p>
                    )}
                    {user && dbUser?.role === 'admin' && !bundleMaint.inMaintenance && (
                      <p style={{ margin: '0.6rem 0 0', fontSize: '0.72rem', color: 'var(--accent)' }}>
                        Admin mode: bundle keys stay in stock for customers.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
