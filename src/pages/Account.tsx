/**
 * @license SPDX-License-Identifier: Apache-2.0
 * LUMEN Account — editorial dark profile page
 */

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Transaction } from '../types';
import { User as UserIcon, RefreshCw, Copy, Check, LogOut, Settings, Award, History, TrendingUp, KeyRound, Loader2, Wallet, ShoppingBag, ShieldCheck, Smartphone, Download } from 'lucide-react';
import { formatTransactionNote } from '../utils/duration';

export default function Account() {
  const { user, dbUser, balance, siteSettings, refreshBalance, updateProfileName } = useAuth();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [bonusHistory, setBonusHistory] = useState<Transaction[]>([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [totalSpent, setTotalSpent] = useState(0);
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [statsLoading, setStatsLoading] = useState(true);
  const [savingName, setSavingName] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const fetchUserData = async () => {
    if (!user) return;
    try {
      setStatsLoading(true);
      const { data: completedOrders, error: ordersErr } = await supabase
        .from('orders').select('amount_paid').eq('user_id', user.id).in('stat', ['delivered', 'completed']);
      if (ordersErr) throw ordersErr;
      if (completedOrders) {
        setTotalOrders(completedOrders.length);
        setTotalSpent(completedOrders.reduce((sum, o) => sum + Number(o.amount_paid), 0));
      }
      const { data: txns, error: txnsErr } = await supabase
        .from('transactions').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (txnsErr) throw txnsErr;
      if (txns) {
        setTransactions(txns);
        setBonusHistory(txns.filter(t => t.type === 'bonus'));
      }
    } catch (err: any) {
      showError('Failed to load user accounts and statistics');
    } finally {
      setStatsLoading(false);
    }
  };

  useEffect(() => {
    if (user) { setNewName(user.display_name || ''); fetchUserData(); }
  }, [user]);

  const handleRefreshBalance = async () => {
    setRefreshing(true);
    try {
      await refreshBalance();
      await fetchUserData();
      showSuccess('Balances and wallet records updated');
    } catch { showError('Failed to refresh latest ledger'); }
    finally { setRefreshing(false); }
  };

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSavingName(true);
    try {
      await updateProfileName(newName.trim());
      showSuccess('Profile name updated');
    } catch (err: any) { showError(err.message || 'Failed to apply name changes'); }
    finally { setSavingName(false); }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) { showError('Password must be at least 6 characters long'); return; }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      showSuccess('Password updated');
      setNewPassword('');
    } catch (err: any) { showError(err.message || 'Failed to update security password'); }
    finally { setSavingPassword(false); }
  };

  const handleLogout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      showSuccess('Signed out');
      navigate('/');
    } catch (err: any) { showError(err.message || 'Error signing out'); }
  };

  const referralLink = user ? `${window.location.origin}/register?ref=${user.id}` : '';
  const handleCopyReferral = () => {
    if (!referralLink) return;
    navigator.clipboard.writeText(referralLink);
    setCopiedLink(true);
    showSuccess('Referral link copied');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const getMemberSince = () => {
    if (!user?.created_at) return 'Member';
    try {
      const d = new Date(user.created_at);
      const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      return `Member since ${months[d.getMonth()]} ${d.getFullYear()}`;
    } catch { return 'Member'; }
  };

  if (!user) {
    return (
      <div className="page-enter page-wrap flex items-center justify-center">
        <Loader2 size={32} color="var(--accent)" style={{ animation: 'spin 1s linear infinite' }} />
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  const txnTypeCfg: Record<string, { cls: string }> = {
    topup:    { cls: 'badge-blue'   },
    purchase: { cls: 'badge-yellow' },
    bonus:    { cls: 'badge-green'  },
    refund:   { cls: 'badge-dim'    },
  };

  return (
    <div className="page-enter page-wrap">
      <div className="max-w-[780px] mx-auto px-4 pt-5 pb-10 flex flex-col gap-4">
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>

        {/* ── Profile Header ── */}
        <div className="glass-card--static p-4 sm:p-5 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Avatar */}
            {(() => {
              const rawAvatar = typeof user.user_metadata?.avatar_url === 'string' ? user.user_metadata.avatar_url : '';
              const safeAvatar = rawAvatar.startsWith('https://') ? rawAvatar : '';
              return safeAvatar ? (
                <img
                  src={safeAvatar}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover shrink-0"
                  style={{ border: '1px solid var(--line-2)' }}
                />
              ) : (
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center font-mono text-lg font-semibold shrink-0"
                  style={{
                    background: 'var(--bg-2)',
                    border: '1px solid var(--line-2)',
                    color: 'var(--text)',
                  }}
                >
                  {user.display_name ? user.display_name.charAt(0).toUpperCase() : (user.email?.charAt(0).toUpperCase() || 'U')}
                </div>
              );
            })()}
            <div className="min-w-0">
              <h1 className="m-0 text-lg font-semibold truncate" style={{ color: 'var(--text)' }}>
                {user.display_name || user.email?.split('@')[0]}
              </h1>
              <p className="m-0 mt-0.5 text-xs truncate" style={{ color: 'var(--text-mute)' }}>{user.email}</p>
              <span
                className="inline-block mt-1 text-[11px] font-mono"
                style={{ color: 'var(--text-faint)' }}
              >
                {getMemberSince()}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {dbUser?.role === 'admin' && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="btn-accent text-xs"
                style={{ minHeight: 38, padding: '0.45rem 0.9rem' }}
              >
                <ShieldCheck size={14} /> Admin console
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                background: 'rgba(239,68,68,0.08)',
                border: '1px solid rgba(239,68,68,0.22)',
                color: '#f87171',
              }}
            >
              <LogOut size={13} /> Log out
            </button>
          </div>
        </div>

        {/* ── Balance + Stats ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* Balance card */}
          <div className="glass-card--static p-4 sm:p-5 col-span-2 flex flex-col justify-between gap-3">
            <div className="flex justify-between items-start">
              <div>
                <div className="text-xs font-medium mb-1" style={{ color: 'var(--text-mute)' }}>
                  Wallet Balance
                </div>
                <div className="balance-glow">৳{balance.toLocaleString()}</div>
              </div>
              <button
                type="button"
                onClick={handleRefreshBalance}
                disabled={refreshing}
                aria-label="Refresh balance"
                className="w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
                style={{ background: 'var(--bg-2)', border: '1px solid var(--line-2)', color: 'var(--text-mute)' }}
              >
                <RefreshCw size={14} style={{ animation: refreshing ? 'spin 1s linear infinite' : 'none' }} />
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => navigate('/add-fund')}
                className="btn-accent flex-1 text-xs"
                style={{ minHeight: 40, padding: '0.5rem 0.75rem' }}
              >
                Add funds
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="btn-ghost flex-1 text-xs"
                style={{ minHeight: 40, padding: '0.5rem 0.75rem' }}
              >
                Store
              </button>
            </div>
          </div>

          {/* Stat: Orders */}
          <div className="glass-card--static p-4 flex flex-col justify-between">
            <ShoppingBag size={18} color="var(--accent)" />
            <div className="mt-3">
              <div className="font-mono text-xl font-semibold tabular-nums" style={{ color: 'var(--text)' }}>
                {statsLoading ? '—' : totalOrders}
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text-mute)' }}>Total orders</div>
            </div>
          </div>

          {/* Stat: Spent */}
          <div className="glass-card--static p-4 flex flex-col justify-between">
            <TrendingUp size={18} color="#818cf8" />
            <div className="mt-3">
              <div className="font-mono text-xl font-semibold tabular-nums" style={{ color: 'var(--text)' }}>
                {statsLoading ? '—' : `৳${totalSpent.toLocaleString()}`}
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text-mute)' }}>Total spent</div>
            </div>
          </div>
        </div>

        {/* Referral Row */}
        <div className="glass-card--static p-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <Award size={18} color="#fbbf24" className="shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold" style={{ color: 'var(--text)' }}>Referral Program</div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-mute)' }}>Share your invite link with friends</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyReferral}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
            style={{
              background: copiedLink ? 'var(--accent-s)' : 'var(--bg-2)',
              border: `1px solid ${copiedLink ? 'var(--accent-g)' : 'var(--line-2)'}`,
              color: copiedLink ? 'var(--accent)' : 'var(--text-dim)',
            }}
          >
            {copiedLink ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy invite link</>}
          </button>
        </div>

        {/* ── App Updates (In-App OTA) ── */}
        {(() => {
          const isNativeApp = Boolean(window.AndroidBridge?.isNativeApp?.());
          const installedCode = window.AndroidBridge?.getAppVersionCode?.() || 0;
          const installedName = window.AndroidBridge?.getAppVersionName?.() || '';
          const remoteUpdate = siteSettings?.app_update;
          const hasRemoteNewer = Boolean(
            remoteUpdate &&
            remoteUpdate.apkUrl?.startsWith('https://') &&
            remoteUpdate.versionCode > installedCode
          );
          if (!isNativeApp && !remoteUpdate?.apkUrl) return null;

          const handleCheckOrUpdate = () => {
            if (isNativeApp) {
              if (hasRemoteNewer && remoteUpdate && window.AndroidBridge?.installRemoteUpdate) {
                window.AndroidBridge.installRemoteUpdate(
                  remoteUpdate.versionCode,
                  remoteUpdate.versionName,
                  remoteUpdate.apkUrl,
                  remoteUpdate.changelog || '',
                  Boolean(remoteUpdate.forceUpdate)
                );
                return;
              }
              if (window.AndroidBridge?.checkForUpdate) {
                showSuccess('Checking for app updates…');
                window.AndroidBridge.checkForUpdate();
                return;
              }
            }
            if (remoteUpdate?.apkUrl) {
              window.location.href = remoteUpdate.apkUrl;
            }
          };

          return (
            <div style={{
              background: 'var(--card-bg)',
              border: hasRemoteNewer ? '1px solid var(--accent-g)' : '1px solid var(--card-border)',
              borderRadius: 12,
              padding: '1.125rem 1.25rem',
              boxShadow: 'var(--shadow-card)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.85rem',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', minWidth: 0 }}>
                <div style={{
                  width: 38, height: 38, borderRadius: 10,
                  background: hasRemoteNewer ? 'var(--accent-s)' : 'var(--bg-2)',
                  border: `1px solid ${hasRemoteNewer ? 'var(--accent-g)' : 'var(--line-2)'}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: hasRemoteNewer ? 'var(--accent)' : 'var(--text-mute)',
                  flexShrink: 0,
                }}>
                  <Smartphone size={18} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text)' }}>
                      {isNativeApp ? 'App Version & Updates' : 'Android App'}
                    </span>
                    {isNativeApp && installedName && (
                      <span className="badge badge-dim" style={{ fontFamily: 'var(--font-mono)' }}>
                        v{installedName}
                      </span>
                    )}
                    {hasRemoteNewer && remoteUpdate && (
                      <span className="badge badge-green">
                        v{remoteUpdate.versionName} Available
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-mute)', marginTop: 3 }}>
                    {hasRemoteNewer && remoteUpdate?.changelog
                      ? remoteUpdate.changelog
                      : isNativeApp
                        ? `Build #${installedCode || 1} — update in-app without losing data`
                        : 'Download the latest signed APK release'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCheckOrUpdate}
                className={hasRemoteNewer ? 'btn-accent' : 'btn-ghost'}
                style={{ fontSize: '0.75rem', padding: '0.55rem 0.95rem', flexShrink: 0 }}
              >
                <Download size={14} />
                {hasRemoteNewer
                  ? `Update to v${remoteUpdate?.versionName}`
                  : isNativeApp
                    ? 'Check for Update'
                    : 'Download APK'}
              </button>
            </div>
          );
        })()}

        {/* ── Settings ── */}
        <div style={{
          background: 'var(--card-bg)', border: '1px solid var(--card-border)',
          borderRadius: 12, overflow: 'hidden', boxShadow: 'var(--shadow-card)',
        }}>
          <button
            onClick={() => setSettingsOpen(o => !o)}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '1.125rem 1.25rem',
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--text)', fontSize: '0.875rem', fontWeight: 600,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <Settings size={16} color="var(--text-mute)" />
              Settings
            </div>
            <span style={{ color: 'var(--text-mute)', fontSize: '0.75rem', transform: settingsOpen ? 'rotate(180deg)' : 'none', transition: 'transform 150ms cubic-bezier(0.22, 1, 0.36, 1)' }}>▾</span>
          </button>

          {settingsOpen && (
            <div style={{ padding: '0 1.25rem 1.25rem', borderTop: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Change name */}
              <form onSubmit={handleSaveDisplayName} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingTop: '1rem' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-mute)' }}>
                  Display name
                </div>
                <div style={{ display: 'flex', gap: '0.6rem' }}>
                  <input type="text" value={newName} onChange={e => setNewName(e.target.value)} className="lumen-input-plain" aria-label="Display name" style={{ flex: 1 }} />
                  <button type="submit" disabled={savingName} className="btn-accent" style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', flexShrink: 0 }}>
                    {savingName ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : 'Save'}
                  </button>
                </div>
              </form>

              {/* Change password */}
              <form onSubmit={handleSavePassword} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-mute)' }}>
                  New password
                </div>
                <div style={{ display: 'flex', gap: '0.6rem' }}>
                  <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className="lumen-input-plain" aria-label="New password" style={{ flex: 1 }} />
                  <button type="submit" disabled={savingPassword} className="btn-ghost" style={{ padding: '0.75rem 1rem', fontSize: '0.75rem', flexShrink: 0 }}>
                    {savingPassword ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : 'Update'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* ── Transaction History ── */}
        <div style={{
          background: 'var(--card-bg)', border: '1px solid var(--card-border)',
          borderRadius: 12, boxShadow: 'var(--shadow-card)',
        }}>
          <div style={{ padding: '1.125rem 1.25rem', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <History size={16} color="var(--text-mute)" />
              <h2 style={{ margin: 0, fontSize: '0.875rem', fontWeight: 600, color: 'var(--text)' }}>Transactions</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/transactions')}
              style={{
                background: 'var(--accent-s)',
                border: '1px solid var(--accent-g)',
                color: 'var(--accent)',
                borderRadius: 8,
                padding: '0.35rem 0.7rem',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Full ledger →
            </button>
          </div>

          {statsLoading ? (
            <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {Array.from({length: 4}).map((_,i) => (
                <div key={i} className="sk" style={{ height: 56, borderRadius: 12 }} />
              ))}
            </div>
          ) : transactions.length > 0 ? (
            <div>
              {transactions.slice(0, 20).map(txn => {
                const isDebit = txn.type === 'purchase';
                const cfg = txnTypeCfg[txn.type] || { cls: 'badge-dim' };
                return (
                  <div key={txn.id} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '0.875rem 1.25rem',
                    borderBottom: '1px solid var(--line)',
                    gap: '0.75rem',
                  }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: 3 }}>
                        <span className={`badge ${cfg.cls}`}>{txn.type}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text-faint)' }}>
                          #{txn.id.slice(0, 5).toUpperCase()}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {formatTransactionNote(txn.note) || 'Transaction'}
                      </div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', fontVariantNumeric: 'tabular-nums', color: 'var(--text-faint)', marginTop: 2 }}>
                        {new Date(txn.created_at).toLocaleString()}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{
                        fontFamily: 'var(--font-mono)', fontSize: '0.95rem', fontWeight: 600, fontVariantNumeric: 'tabular-nums',
                        color: isDebit ? '#f87171' : 'var(--accent)',
                      }}>
                        {isDebit ? '' : '+'}{Number(txn.amount).toLocaleString()} ৳
                      </div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', fontVariantNumeric: 'tabular-nums', color: 'var(--text-faint)' }}>
                        Bal: ৳{Number(txn.balance_after).toLocaleString()}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.8rem' }}>
              No transactions yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
