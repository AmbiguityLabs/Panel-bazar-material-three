import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Copy,
  Check,
  RefreshCw,
  Download,
  Wallet,
  Gift,
  RotateCcw,
  Filter,
} from 'lucide-react';
import type { TopupSession, Transaction } from '../types';
import { formatTransactionNote } from '../utils/duration';
import { M3CircularProgress } from './M3Progress';

export type LedgerStatusBucket = 'successful' | 'declined' | 'pending';
export type LedgerFilterTab = 'all' | 'successful' | 'declined' | 'pending' | 'wallet';

export interface TopupWithUser extends TopupSession {
  user_email?: string;
  users?: { email?: string; display_name?: string | null } | null;
}

export interface TransactionWithUser extends Transaction {
  user_email?: string;
  users?: { email?: string; display_name?: string | null } | null;
}

interface FundHistoryLedgerProps {
  isBn: boolean;
  isAdmin?: boolean;
  topupSessions: TopupWithUser[];
  transactions: TransactionWithUser[];
  loading?: boolean;
  initialSearch?: string;
  onRefresh?: () => void;
}

export function normalizeTopupStatus(status?: string | null): LedgerStatusBucket {
  const s = String(status || '').trim().toLowerCase();
  if (['completed', 'complete', 'success', 'succeeded', 'paid', 'approved', 'delivered'].includes(s)) {
    return 'successful';
  }
  if (['failed', 'fail', 'declined', 'decline', 'cancelled', 'canceled', 'rejected', 'expired', 'error'].includes(s)) {
    return 'declined';
  }
  return 'pending';
}

function formatDateTime(iso?: string | null, isBn = false): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toLocaleString(isBn ? 'bn-BD' : 'en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

function getChannelLabel(session: TopupSession, isBn: boolean): string {
  const raw = [session.mfs_type, session.info_type].filter(Boolean).join(' · ').trim();
  if (raw) return raw;
  return isBn ? 'পেমেন্ট গেটওয়ে' : 'Payment Gateway';
}

interface UnifiedRow {
  rowKey: string;
  sourceKind: 'topup_session' | 'wallet_txn';
  createdAt: string;
  completedAt?: string | null;
  amount: number;
  where: string;
  channelTag: string;
  statusBucket: LedgerStatusBucket | 'wallet_debit' | 'wallet_credit';
  statusLabelEn: string;
  statusLabelBn: string;
  rawStatus: string;
  refCode: string;
  secondaryRef?: string | null;
  userEmail?: string;
  balanceAfter?: number;
  note?: string | null;
  isCredit: boolean;
  isDeclinedAttempt: boolean;
}

export default function FundHistoryLedger({
  isBn,
  isAdmin = false,
  topupSessions,
  transactions,
  loading = false,
  initialSearch = '',
  onRefresh,
}: FundHistoryLedgerProps) {
  const [filterTab, setFilterTab] = useState<LedgerFilterTab>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [search, setSearch] = useState(initialSearch);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialSearch) setSearch(initialSearch);
  }, [initialSearch]);

  // Metrics calculated separately so wallet topup + session topup never double-count
  const metrics = useMemo(() => {
    let successCount = 0;
    let successAmount = 0;
    let declinedCount = 0;
    let declinedAmount = 0;
    let pendingCount = 0;
    let pendingAmount = 0;

    for (const s of topupSessions) {
      const bucket = normalizeTopupStatus(s.status);
      const amt = Number(s.amount || 0);
      if (bucket === 'successful') {
        successCount += 1;
        successAmount += amt;
      } else if (bucket === 'declined') {
        declinedCount += 1;
        declinedAmount += amt;
      } else {
        pendingCount += 1;
        pendingAmount += amt;
      }
    }

    let purchaseTotal = 0;
    let bonusRefundTotal = 0;
    for (const tx of transactions) {
      const amt = Math.abs(Number(tx.amount || 0));
      if (tx.type === 'purchase') purchaseTotal += amt;
      else if (tx.type === 'bonus' || tx.type === 'refund') bonusRefundTotal += amt;
    }

    return {
      successCount,
      successAmount,
      declinedCount,
      declinedAmount,
      pendingCount,
      pendingAmount,
      purchaseTotal,
      bonusRefundTotal,
      walletCount: transactions.length,
    };
  }, [topupSessions, transactions]);

  const channels = useMemo(() => {
    const set = new Set<string>();
    topupSessions.forEach((s) => {
      const label = (s.mfs_type || '').trim();
      if (label) set.add(label);
    });
    return ['all', ...Array.from(set)];
  }, [topupSessions]);

  const unifiedRows = useMemo<UnifiedRow[]>(() => {
    const rows: UnifiedRow[] = [];

    for (const s of topupSessions) {
      const bucket = normalizeTopupStatus(s.status);
      const where = getChannelLabel(s, isBn);
      const channelTag = (s.mfs_type || s.info_type || 'Gateway').trim();
      const userEmail = s.user_email || s.users?.email || '';

      rows.push({
        rowKey: `topup:${s.id}`,
        sourceKind: 'topup_session',
        createdAt: s.created_at,
        completedAt: s.completed_at,
        amount: Number(s.amount || 0),
        where,
        channelTag,
        statusBucket: bucket,
        statusLabelEn:
          bucket === 'successful'
            ? 'Successful'
            : bucket === 'declined'
              ? `Declined (${s.status})`
              : 'Pending',
        statusLabelBn:
          bucket === 'successful'
            ? 'সফল'
            : bucket === 'declined'
              ? `ডিক্লাইন (${s.status})`
              : 'পেন্ডিং',
        rawStatus: s.status || 'pending',
        refCode: s.txn_id || s.merchant_order_id || s.id,
        secondaryRef: s.merchant_order_id && s.txn_id ? s.merchant_order_id : s.vt_session_id,
        userEmail,
        note: null,
        isCredit: bucket === 'successful',
        isDeclinedAttempt: bucket === 'declined',
      });
    }

    for (const tx of transactions) {
      const isDebit = tx.type === 'purchase';
      const userEmail = tx.user_email || tx.users?.email || '';
      const whereMap: Record<string, { en: string; bn: string }> = {
        topup: { en: 'Wallet Top-up Credit', bn: 'ওয়ালেট টপ-আপ ক্রেডিট' },
        purchase: { en: 'Store Order Purchase', bn: 'স্টোর থেকে প্রোডাক্ট ক্রয়' },
        bonus: { en: 'Referral / Bonus Credit', bn: 'রেফারেল / বোনাস' },
        refund: { en: 'Order Refund Credit', bn: 'অর্ডার রিফান্ড' },
      };
      const label = whereMap[tx.type] || { en: tx.type, bn: tx.type };

      rows.push({
        rowKey: `txn:${tx.id}`,
        sourceKind: 'wallet_txn',
        createdAt: tx.created_at,
        amount: Math.abs(Number(tx.amount || 0)),
        where: isBn ? label.bn : label.en,
        channelTag: tx.type.toUpperCase(),
        statusBucket: isDebit ? 'wallet_debit' : 'wallet_credit',
        statusLabelEn: isDebit ? 'Debited (Completed)' : 'Credited (Completed)',
        statusLabelBn: isDebit ? 'খরচ / ডেবিট' : 'জমা / ক্রেডিট',
        rawStatus: tx.type,
        refCode: tx.ref_id || tx.id,
        userEmail,
        balanceAfter: Number(tx.balance_after ?? 0),
        note: formatTransactionNote(tx.note),
        isCredit: !isDebit,
        isDeclinedAttempt: false,
      });
    }

    return rows.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [topupSessions, transactions, isBn]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedRows.filter((row) => {
      if (filterTab === 'successful') {
        if (row.sourceKind !== 'topup_session' || row.statusBucket !== 'successful') return false;
      } else if (filterTab === 'declined') {
        if (row.sourceKind !== 'topup_session' || row.statusBucket !== 'declined') return false;
      } else if (filterTab === 'pending') {
        if (row.sourceKind !== 'topup_session' || row.statusBucket !== 'pending') return false;
      } else if (filterTab === 'wallet') {
        if (row.sourceKind !== 'wallet_txn') return false;
      }

      if (channelFilter !== 'all') {
        if (row.sourceKind === 'topup_session') {
          if (!row.where.toLowerCase().includes(channelFilter.toLowerCase())) return false;
        } else {
          return false;
        }
      }

      if (!q) return true;
      const hay = [
        row.where,
        row.channelTag,
        row.statusLabelEn,
        row.statusLabelBn,
        row.rawStatus,
        row.refCode,
        row.secondaryRef || '',
        row.userEmail || '',
        row.note || '',
        String(row.amount),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [unifiedRows, filterTab, channelFilter, search]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleExportCsv = () => {
    const headers = [
      'Type',
      'Date',
      'CompletedAt',
      ...(isAdmin ? ['UserEmail'] : []),
      'Where',
      'AmountBDT',
      'Status',
      'ReferenceID',
      'BalanceAfter',
      'Note',
    ];
    const escapeCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...filteredRows.map((r) =>
        [
          r.sourceKind,
          r.createdAt,
          r.completedAt || '',
          ...(isAdmin ? [r.userEmail || ''] : []),
          r.where,
          r.isDeclinedAttempt ? r.amount : r.isCredit ? `+${r.amount}` : `-${r.amount}`,
          r.statusLabelEn,
          r.refCode,
          r.balanceAfter ?? '',
          r.note || '',
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fund-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabItems: { key: LedgerFilterTab; label: string; count: number; tone?: string }[] = [
    { key: 'all', label: isBn ? 'সব' : 'All', count: unifiedRows.length },
    { key: 'successful', label: isBn ? 'সফল' : 'Successful', count: metrics.successCount, tone: '#10b981' },
    { key: 'declined', label: isBn ? 'ডিক্লাইন' : 'Declined', count: metrics.declinedCount, tone: '#ef4444' },
    { key: 'pending', label: isBn ? 'পেন্ডিং' : 'Pending', count: metrics.pendingCount, tone: '#f59e0b' },
    { key: 'wallet', label: isBn ? 'ওয়ালেট' : 'Wallet', count: metrics.walletCount },
  ];

  const renderStatusBadge = (row: UnifiedRow) => {
    if (row.statusBucket === 'successful') {
      return (
        <span className="badge badge-green">
          <CheckCircle2 size={11} />
          {isBn ? 'সফল' : 'Successful'}
        </span>
      );
    }
    if (row.statusBucket === 'declined') {
      return (
        <span className="badge badge-red">
          <XCircle size={11} />
          {isBn ? 'ডিক্লাইন' : 'Declined'}
        </span>
      );
    }
    if (row.statusBucket === 'pending') {
      return (
        <span className="badge badge-yellow">
          <Clock size={11} />
          {isBn ? 'পেন্ডিং' : 'Pending'}
        </span>
      );
    }
    if (row.statusBucket === 'wallet_debit') {
      return (
        <span className="badge badge-yellow">
          <ArrowUpRight size={11} />
          {isBn ? 'ক্রয়' : 'Purchase'}
        </span>
      );
    }
    return (
      <span className="badge badge-blue">
        <ArrowDownLeft size={11} />
        {row.rawStatus === 'bonus'
          ? isBn
            ? 'বোনাস'
            : 'Bonus'
          : row.rawStatus === 'refund'
            ? isBn
              ? 'রিফান্ড'
              : 'Refund'
            : isBn
              ? 'ক্রেডিট'
              : 'Credited'}
      </span>
    );
  };

  const renderWhereIcon = (row: UnifiedRow) => {
    if (row.statusBucket === 'declined') return <XCircle size={15} color="#ef4444" />;
    if (row.statusBucket === 'successful') return <CheckCircle2 size={15} color="var(--accent)" />;
    if (row.statusBucket === 'pending') return <Clock size={15} color="#f59e0b" />;
    if (row.rawStatus === 'bonus') return <Gift size={15} color="var(--accent)" />;
    if (row.rawStatus === 'refund') return <RotateCcw size={15} color="#38bdf8" />;
    if (row.rawStatus === 'purchase') return <ArrowUpRight size={15} color="#f59e0b" />;
    return <Wallet size={15} color="var(--accent)" />;
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div
          className="rounded-xl p-3.5 sm:p-4"
          style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium" style={{ color: 'var(--text-mute)' }}>
            <span>{isBn ? 'সফল টপ-আপ' : 'Top-ups'}</span>
            <CheckCircle2 size={14} color="var(--accent)" />
          </div>
          <div className="font-mono text-lg sm:text-xl font-semibold mt-1.5 tabular-nums" style={{ color: 'var(--accent)' }}>
            ৳{metrics.successAmount.toLocaleString()}
          </div>
          <div className="text-[11px] mt-0.5 font-mono tabular-nums" style={{ color: 'var(--text-faint)' }}>
            {metrics.successCount}
          </div>
        </div>

        <div
          className="rounded-xl p-3.5 sm:p-4"
          style={{
            background: 'var(--bg-1)',
            border: metrics.declinedCount > 0 ? '1px solid rgba(239,68,68,0.28)' : '1px solid var(--line)',
          }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium" style={{ color: 'var(--text-mute)' }}>
            <span>{isBn ? 'ডিক্লাইন' : 'Declined'}</span>
            <XCircle size={14} color="#ef4444" />
          </div>
          <div className="font-mono text-lg sm:text-xl font-semibold mt-1.5 tabular-nums" style={{ color: '#ef4444' }}>
            ৳{metrics.declinedAmount.toLocaleString()}
          </div>
          <div className="text-[11px] mt-0.5 font-mono tabular-nums" style={{ color: 'var(--text-faint)' }}>
            {metrics.declinedCount}
          </div>
        </div>

        <div
          className="rounded-xl p-3.5 sm:p-4"
          style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium" style={{ color: 'var(--text-mute)' }}>
            <span>{isBn ? 'পেন্ডিং' : 'Pending'}</span>
            <Clock size={14} color="#f59e0b" />
          </div>
          <div className="font-mono text-lg sm:text-xl font-semibold mt-1.5 tabular-nums" style={{ color: '#f59e0b' }}>
            ৳{metrics.pendingAmount.toLocaleString()}
          </div>
          <div className="text-[11px] mt-0.5 font-mono tabular-nums" style={{ color: 'var(--text-faint)' }}>
            {metrics.pendingCount}
          </div>
        </div>

        <div
          className="rounded-xl p-3.5 sm:p-4"
          style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium" style={{ color: 'var(--text-mute)' }}>
            <span>{isBn ? 'ওয়ালেট খরচ' : 'Spent'}</span>
            <Wallet size={14} color="#818cf8" />
          </div>
          <div className="font-mono text-lg sm:text-xl font-semibold mt-1.5 tabular-nums" style={{ color: 'var(--text)' }}>
            ৳{metrics.purchaseTotal.toLocaleString()}
          </div>
          <div className="text-[11px] mt-0.5 font-mono tabular-nums" style={{ color: 'var(--text-faint)' }}>
            +৳{metrics.bonusRefundTotal.toLocaleString()} {isBn ? 'বোনাস' : 'bonus'}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-faint)' }}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={isBn ? 'খুঁজুন' : 'Search'}
              className="w-full rounded-xl py-2.5 pl-9 pr-3 text-xs sm:text-sm outline-none"
              style={{
                background: 'var(--input-bg)',
                border: '1px solid var(--line-2)',
                color: 'var(--text)',
              }}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {channels.length > 1 && (
              <div className="relative flex items-center">
                <Filter size={12} className="absolute left-2.5 pointer-events-none" style={{ color: 'var(--text-faint)' }} />
                <select
                  value={channelFilter}
                  onChange={(e) => setChannelFilter(e.target.value)}
                  aria-label="Filter payment channel"
                  className="rounded-xl py-2 pl-7 pr-3 text-xs font-medium outline-none cursor-pointer"
                  style={{
                    background: 'var(--bg-1)',
                    border: '1px solid var(--line-2)',
                    color: 'var(--text-dim)',
                  }}
                >
                  {channels.map((c) => (
                    <option key={c} value={c}>
                      {c === 'all' ? (isBn ? 'সব মাধ্যম' : 'All Methods') : c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredRows.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-40"
                style={{
                  background: 'var(--glass)',
                  border: '1px solid var(--line-2)',
                  color: 'var(--text-dim)',
                }}
              >
                <Download size={13} />
                <span className="hidden sm:inline">CSV</span>
              </button>
            )}

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl cursor-pointer"
                style={{
                  background: 'var(--glass)',
                  border: '1px solid var(--line-2)',
                  color: 'var(--text-dim)',
                }}
                title={isBn ? 'রিফ্রেশ করুন' : 'Refresh'}
              >
                {loading ? (
                  <M3CircularProgress size={13} color="currentColor" label="Refreshing" />
                ) : (
                  <RefreshCw size={13} />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Status Tabs */}
        <div
          className="flex items-center p-1 rounded-xl gap-1 overflow-x-auto scrollbar-none"
          style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
        >
          {tabItems.map((tab) => {
            const active = filterTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterTab(tab.key)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                style={{
                  background: active ? 'var(--accent-s)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-mute)',
                  border: active ? '1px solid var(--accent-g)' : '1px solid transparent',
                }}
              >
                <span>{tab.label}</span>
                <span
                  className="font-mono text-[11px] px-1.5 py-0.2 rounded-md tabular-nums"
                  style={{
                    background: 'var(--glass)',
                    color: tab.tone || (active ? 'var(--accent)' : 'var(--text-faint)'),
                  }}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Ledger Table / Cards */}
      <div
        className="rounded-xl overflow-hidden"
        style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
      >
        {loading ? (
          <div className="p-4 flex flex-col gap-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="sk h-16 rounded-xl" />
            ))}
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-10 text-center">
            <div className="text-sm font-semibold" style={{ color: 'var(--text-dim)' }}>
              {isBn ? 'কোনো রেকর্ড নেই' : 'No records found'}
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y" style={{ borderColor: 'var(--line)' }}>
              {filteredRows.map((row) => (
                <div
                  key={row.rowKey}
                  className="p-3.5 flex flex-col gap-2"
                  style={{ borderBottom: '1px solid var(--line)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                        style={{ background: 'var(--glass)', border: '1px solid var(--line)' }}
                      >
                        {renderWhereIcon(row)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>
                          {row.where}
                        </div>
                        {isAdmin && row.userEmail && (
                          <div className="text-[11px] font-mono truncate" style={{ color: 'var(--text-dim)' }}>
                            {row.userEmail}
                          </div>
                        )}
                        <div className="text-[11px] mt-0.5 font-mono" style={{ color: 'var(--text-mute)' }}>
                          {formatDateTime(row.createdAt, isBn)}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className="font-mono text-sm font-semibold tabular-nums"
                        style={{
                          color: row.isDeclinedAttempt
                            ? '#ef4444'
                            : row.statusBucket === 'pending'
                              ? '#f59e0b'
                              : row.isCredit
                                ? 'var(--accent)'
                                : '#f87171',
                          textDecoration: row.isDeclinedAttempt ? 'line-through' : 'none',
                        }}
                      >
                        {row.isDeclinedAttempt ? '' : row.isCredit ? '+' : '-'}৳{row.amount.toLocaleString()}
                      </div>
                      {typeof row.balanceAfter === 'number' && (
                        <div className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--text-faint)' }}>
                          Bal: ৳{row.balanceAfter.toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    {renderStatusBadge(row)}
                    <button
                      type="button"
                      onClick={() => handleCopy(row.rowKey, row.refCode)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono cursor-pointer"
                      style={{
                        background: 'var(--glass)',
                        border: '1px solid var(--line)',
                        color: copiedKey === row.rowKey ? 'var(--accent)' : 'var(--text-mute)',
                      }}
                    >
                      {copiedKey === row.rowKey ? <Check size={10} /> : <Copy size={10} />}
                      <span className="truncate max-w-[140px]">{row.refCode}</span>
                    </button>
                  </div>

                  {row.note && (
                    <div className="text-[11px] leading-snug" style={{ color: 'var(--text-mute)' }}>
                      {row.note}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Ledger Table */}
            <div className="hidden md:block table-wrap">
              <table className="lumen-table">
                <thead>
                  <tr>
                    <th>{isBn ? 'মাধ্যম' : 'Channel'}</th>
                    {isAdmin && <th>{isBn ? 'ইউজার' : 'User'}</th>}
                    <th>{isBn ? 'সময়' : 'Date'}</th>
                    <th>{isBn ? 'রেফারেন্স' : 'Reference'}</th>
                    <th>{isBn ? 'অবস্থা' : 'Status'}</th>
                    <th style={{ textAlign: 'right' }}>{isBn ? 'টাকা' : 'Amount'}</th>
                    <th style={{ textAlign: 'right' }}>{isBn ? 'ব্যালেন্স' : 'Balance'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => (
                    <tr key={row.rowKey}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                            style={{ background: 'var(--glass)', border: '1px solid var(--line)' }}
                          >
                            {renderWhereIcon(row)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-xs" style={{ color: 'var(--text)' }}>
                              {row.where}
                            </div>
                            {row.note && (
                              <div className="text-[11px] truncate max-w-[260px]" style={{ color: 'var(--text-mute)' }}>
                                {row.note}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {isAdmin && (
                        <td className="text-xs font-mono" style={{ color: 'var(--text-dim)' }}>
                          {row.userEmail || '—'}
                        </td>
                      )}

                      <td>
                        <div className="font-mono text-xs tabular-nums" style={{ color: 'var(--text-dim)' }}>
                          {formatDateTime(row.createdAt, isBn)}
                        </div>
                        {row.completedAt && (
                          <div className="font-mono text-[11px] tabular-nums mt-0.5" style={{ color: 'var(--accent)' }}>
                            {isBn ? 'সম্পন্ন: ' : 'Done: '}
                            {formatDateTime(row.completedAt, isBn)}
                          </div>
                        )}
                      </td>

                      <td>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs" style={{ color: 'var(--text-dim)' }}>
                            {row.refCode.length > 18 ? `${row.refCode.slice(0, 16)}…` : row.refCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(row.rowKey, row.refCode)}
                            title="Copy Reference"
                            className="p-1 rounded cursor-pointer"
                            style={{
                              background: 'var(--glass)',
                              border: '1px solid var(--line)',
                              color: copiedKey === row.rowKey ? 'var(--accent)' : 'var(--text-mute)',
                            }}
                          >
                            {copiedKey === row.rowKey ? <Check size={11} /> : <Copy size={11} />}
                          </button>
                        </div>
                        {row.secondaryRef && (
                          <div className="font-mono text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                            {row.secondaryRef}
                          </div>
                        )}
                      </td>

                      <td>{renderStatusBadge(row)}</td>

                      <td style={{ textAlign: 'right' }}>
                        <span
                          className="font-mono text-xs font-semibold tabular-nums"
                          style={{
                            color: row.isDeclinedAttempt
                              ? '#ef4444'
                              : row.statusBucket === 'pending'
                                ? '#f59e0b'
                                : row.isCredit
                                  ? 'var(--accent)'
                                  : '#f87171',
                            textDecoration: row.isDeclinedAttempt ? 'line-through' : 'none',
                          }}
                        >
                          {row.isDeclinedAttempt ? '' : row.isCredit ? '+' : '-'}৳{row.amount.toLocaleString()}
                        </span>
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        {typeof row.balanceAfter === 'number' ? (
                          <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--text-mute)' }}>
                            ৳{row.balanceAfter.toLocaleString()}
                          </span>
                        ) : row.statusBucket === 'successful' ? (
                          <span className="text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                            {isBn ? 'যোগ হয়েছে' : 'Added'}
                          </span>
                        ) : row.statusBucket === 'declined' ? (
                          <span className="text-[11px]" style={{ color: '#ef4444' }}>
                            {isBn ? 'যোগ হয়নি' : 'Not added'}
                          </span>
                        ) : (
                          <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
