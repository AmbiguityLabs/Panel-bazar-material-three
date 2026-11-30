/**
 * LUMEN AddFund — Mobile-first topup page + Manual/Screenshot Pay + Tutorial + Fund History Ledger Tab
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLang } from '../context/LangContext';
import { supabase } from '../lib/supabase';
import {
  Coins,
  ChevronRight,
  Loader2,
  ReceiptText,
  BookOpen,
  X,
  Copy,
  Check,
  MessageCircle,
  Send,
  Upload,
  Zap,
  Camera,
  Trash2,
} from 'lucide-react';
import FundHistoryLedger, {
  normalizeTopupStatus,
  type TopupWithUser,
  type TransactionWithUser,
} from '../components/FundHistoryLedger';
import { buildSupportContactLinks } from '../utils/supportContact';
import { compressImageToWebpDataUrl } from '../utils/mediaClient';

export default function AddFund() {
  const { user, balance, refreshBalance, siteSettings } = useAuth();
  const { showSuccess, showError } = useToast();
  const { lang } = useLang();
  const isBn = lang === 'bn';

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'history' ? 'history' : 'add';
  const [activeTab, setActiveTab] = useState<'add' | 'history'>(initialTab);

  const [payMode, setPayMode] = useState<'auto' | 'manual'>('auto');
  const [amount, setAmount] = useState<number | ''>('');
  const [loading, setLoading] = useState(false);

  // Manual / Screenshot payment fields
  const [manualMethod, setManualMethod] = useState<'bKash' | 'Nagad' | 'Rocket' | 'Upay'>('bKash');
  const [manualSender, setManualSender] = useState('');
  const [manualTrxId, setManualTrxId] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [manualScreenshot, setManualScreenshot] = useState('');
  const [compressingShot, setCompressingShot] = useState(false);

  // Tutorial modal + copy state
  const [showTutorial, setShowTutorial] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  const [topupSessions, setTopupSessions] = useState<TopupWithUser[]>([]);
  const [transactions, setTransactions] = useState<TransactionWithUser[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const presets = [50, 100, 200, 300, 500, 1000];
  const support = buildSupportContactLinks(siteSettings?.support_phone);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'history') setActiveTab('history');
    else if (t === 'add') setActiveTab('add');
  }, [searchParams]);

  const loadHistory = useCallback(async () => {
    if (!user) return;
    setHistoryLoading(true);
    try {
      const [sessRes, txnRes] = await Promise.all([
        supabase
          .from('topup_sessions')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('transactions')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
      ]);
      setTopupSessions((sessRes.data as TopupWithUser[]) || []);
      setTransactions((txnRes.data as TransactionWithUser[]) || []);
    } catch {
      // keep silent non-blocking on background preload
    } finally {
      setHistoryLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    const syncPendingTopup = () => {
      if (document.visibilityState === 'hidden') return;
      let pendingTs = 0;
      try {
        pendingTs = Number(sessionStorage.getItem('pb_pending_topup_check') || '0');
      } catch {
        pendingTs = 0;
      }
      if (!pendingTs || Date.now() - pendingTs > 30 * 60 * 1000) return;
      refreshBalance().catch(() => {});
      loadHistory().catch(() => {});
    };

    window.addEventListener('focus', syncPendingTopup);
    document.addEventListener('visibilitychange', syncPendingTopup);
    return () => {
      window.removeEventListener('focus', syncPendingTopup);
      document.removeEventListener('visibilitychange', syncPendingTopup);
    };
  }, [refreshBalance, loadHistory]);

  const switchTab = (tab: 'add' | 'history') => {
    setActiveTab(tab);
    setSearchParams(tab === 'history' ? { tab: 'history' } : {}, { replace: true });
    if (tab === 'history') loadHistory();
  };

  const handleCopySupportPhone = () => {
    navigator.clipboard.writeText(support.displayPhone);
    setCopiedPhone(true);
    showSuccess(isBn ? 'নম্বর কপি হয়েছে' : 'Number copied');
    setTimeout(() => setCopiedPhone(false), 1800);
  };

  const handleScreenshotSelect = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showError(isBn ? 'শুধু ছবি বা স্ক্রিনশট আপলোড করুন' : 'Please upload a valid image screenshot');
      return;
    }
    setCompressingShot(true);
    try {
      const dataUrl = await compressImageToWebpDataUrl(file, 1080, 0.76);
      setManualScreenshot(dataUrl);
      showSuccess(isBn ? 'স্ক্রিনশট যুক্ত হয়েছে' : 'Screenshot attached');
    } catch (err: any) {
      showError(err?.message || (isBn ? 'স্ক্রিনশট প্রসেস করা যায়নি' : 'Failed to process screenshot'));
    } finally {
      setCompressingShot(false);
    }
  };

  const handleProceedPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || amount < 10) {
      showError(isBn ? 'সর্বনিম্ন রিচার্জ ৳১০' : 'Minimum recharge amount is ৳10');
      return;
    }

    if (payMode === 'manual') {
      if (!user) {
        showError(isBn ? 'অনুগ্রহ করে আগে লগইন করুন' : 'Please sign in first');
        return;
      }
      const cleanTrx = manualTrxId.trim();
      const cleanSender = manualSender.trim();
      if (!cleanTrx && !manualScreenshot) {
        showError(
          isBn
            ? 'অনুগ্রহ করে পেমেন্ট স্ক্রিনশট দিন অথবা Transaction ID লিখুন'
            : 'Please attach a payment screenshot or enter a Transaction ID'
        );
        return;
      }

      setLoading(true);
      try {
        const orderRef = `MAN-${Date.now().toString(36).toUpperCase()}`;
        const compactRef = [
          cleanTrx || (manualScreenshot ? 'SCREENSHOT' : 'MANUAL'),
          cleanSender ? `From:${cleanSender}` : '',
        ]
          .filter(Boolean)
          .join(' · ');

        // 1) Try full topup_sessions insert (if screenshot_url / sender_number columns & user insert RLS exist)
        const { error: fullSessErr } = await supabase.from('topup_sessions').insert([
          {
            user_id: user.id,
            amount: Number(amount),
            vt_session_id: manualNote.trim() ? manualNote.trim().slice(0, 120) : null,
            merchant_order_id: orderRef,
            info_type: 'manual',
            status: 'pending',
            txn_id: compactRef,
            mfs_type: manualMethod,
            sender_number: cleanSender || null,
            screenshot_url: manualScreenshot || null,
          } as any,
        ]);

        let savedViaTopupSession = !fullSessErr;

        // 2) If optional columns don't exist AND no screenshot is attached, insert base topup_sessions row
        if (fullSessErr && !manualScreenshot) {
          const msg = String(fullSessErr.message || '');
          if (/column .* does not exist/i.test(msg) || /PGRST204/.test(String(fullSessErr.code || ''))) {
            const { error: baseSessErr } = await supabase.from('topup_sessions').insert([
              {
                user_id: user.id,
                amount: Number(amount),
                merchant_order_id: orderRef,
                info_type: 'manual',
                status: 'pending',
                txn_id: compactRef,
                mfs_type: manualMethod,
              },
            ]);
            savedViaTopupSession = !baseSessErr;
          }
        }

        // 3) Fallback to stock_requests ([MANUAL TOPUP]) so screenshot + details are always safely delivered to Admin
        if (!savedViaTopupSession) {
          const { error: reqErr } = await supabase.from('stock_requests').insert([
            {
              user_id: user.id,
              product_name: `[MANUAL TOPUP] ৳${Number(amount)} · ${manualMethod}`,
              note: JSON.stringify({
                kind: 'manual_topup',
                ref: orderRef,
                amount: Number(amount),
                method: manualMethod,
                senderNumber: cleanSender,
                trxId: cleanTrx,
                note: manualNote.trim(),
                screenshotUrl: manualScreenshot || '',
              }),
              stat: 'pending',
            },
          ]);
          if (reqErr) throw reqErr;
        }

        showSuccess(
          isBn
            ? 'ম্যানুয়াল পেমেন্ট রিকোয়েস্ট জমা হয়েছে! অ্যাডমিন যাচাই করে ব্যালেন্স যোগ করে দেবেন।'
            : 'Manual payment request submitted! Admin will verify and credit your balance shortly.'
        );
        setManualSender('');
        setManualTrxId('');
        setManualNote('');
        setManualScreenshot('');
        await loadHistory();
        if (savedViaTopupSession) {
          switchTab('history');
        }
      } catch (err: any) {
        showError(err?.message || (isBn ? 'রিকোয়েস্ট পাঠানো যায়নি' : 'Failed to submit manual payment'));
      } finally {
        setLoading(false);
      }
      return;
    }

    // Instant Auto Pay flow
    setLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error('Session expired. Please log in again.');
      const response = await fetch(
        'https://wwtsltimoaqgmbvsfbfv.supabase.co/functions/v1/create-topup-session',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ amount: Number(amount) }),
        }
      );
      if (!response.ok) {
        const e2 = await response.json().catch(() => ({}));
        throw new Error(e2.message || e2.error || `Server error (${response.status})`);
      }
      const data = await response.json();
      if (data?.checkout_url) {
        try {
          sessionStorage.setItem('pb_pending_topup_check', String(Date.now()));
        } catch {}
        const bridge = (window as any).AndroidBridge;
        showSuccess('Redirecting to payment…');
        if (bridge?.openPaymentCheckout) {
          bridge.openPaymentCheckout(data.checkout_url);
        } else {
          try {
            bridge?.preparePaymentCheckout?.(data.checkout_url);
          } catch {}
          window.location.href = data.checkout_url;
        }
      } else throw new Error('Checkout URL not received');
    } catch (err: any) {
      showError(err.message || 'Payment session failed');
    } finally {
      setLoading(false);
    }
  };

  const declinedCount = topupSessions.filter((s) => normalizeTopupStatus(s.status) === 'declined').length;

  return (
    <div className="page-enter page-wrap">
      <div
        className="mx-auto px-4 pt-5 pb-12"
        style={{
          maxWidth: activeTab === 'history' ? 920 : 520,
          transition: 'max-width 0.2s ease',
        }}
      >
        {/* Header + Tutorial Button */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4"
          style={{ borderBottom: '1px solid var(--line)' }}
        >
          <div>
            <h1
              className="m-0 text-xl font-semibold tracking-tight"
              style={{ color: 'var(--text)' }}
            >
              {activeTab === 'history'
                ? isBn
                  ? 'লেনদেন'
                  : 'Fund History'
                : isBn
                  ? 'ফান্ড যোগ করুন'
                  : 'Add Funds'}
            </h1>
            {activeTab === 'add' && (
              <span className="text-xs" style={{ color: 'var(--text-mute)' }}>
                bKash · Nagad · Rocket · Upay
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowTutorial(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
            style={{
              background: 'var(--accent-s)',
              border: '1px solid var(--accent-g)',
              color: 'var(--accent)',
            }}
          >
            <BookOpen size={14} />
            <span>{isBn ? 'টিউটোরিয়াল' : 'Tutorial'}</span>
          </button>
        </div>

        {/* 2-Tab Switcher: Add Fund vs Fund History */}
        <div
          className="grid grid-cols-2 p-1 rounded-2xl mb-4"
          style={{
            background: 'var(--bg-1)',
            border: '1px solid var(--line-2)',
          }}
        >
          <button
            type="button"
            onClick={() => switchTab('add')}
            className="flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            style={{
              background: activeTab === 'add' ? 'var(--text)' : 'transparent',
              color: activeTab === 'add' ? 'var(--bg)' : 'var(--text-mute)',
              border: 'none',
            }}
          >
            <Coins size={14} />
            <span>{isBn ? 'ফান্ড যোগ করুন' : 'Add Funds'}</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('history')}
            className="flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            style={{
              background: activeTab === 'history' ? 'var(--text)' : 'transparent',
              color: activeTab === 'history' ? 'var(--bg)' : 'var(--text-mute)',
              border: 'none',
            }}
          >
            <ReceiptText size={14} />
            <span>{isBn ? 'লেনদেনের হিসাব' : 'Fund History'}</span>
            {topupSessions.length > 0 && (
              <span
                className="font-mono text-[11px] tabular-nums"
                style={{
                  color: declinedCount > 0 ? '#ef4444' : activeTab === 'history' ? 'var(--bg)' : 'var(--text-mute)',
                }}
              >
                · {topupSessions.length}
              </span>
            )}
          </button>
        </div>

        {activeTab === 'add' ? (
          <>
            {/* Wallet Balance Hero Strip */}
            <div className="store-hero-bar flex items-center justify-between gap-3 mb-4">
              <div>
                <div className="text-xs font-medium" style={{ color: 'var(--text-mute)' }}>
                  {isBn ? 'বর্তমান ওয়ালেট ব্যালেন্স' : 'Current Wallet Balance'}
                </div>
                <div className="font-mono text-2xl font-semibold tabular-nums mt-0.5" style={{ color: 'var(--accent)' }}>
                  ৳{(balance || 0).toLocaleString()}
                </div>
              </div>
              <span className="text-[11px] font-mono" style={{ color: 'var(--text-mute)' }}>
                {payMode === 'auto' ? (isBn ? 'ইনস্ট্যান্ট' : 'Auto Credit') : (isBn ? 'ম্যানুয়াল' : 'Admin Verify')}
              </span>
            </div>

            <form onSubmit={handleProceedPayment}>
              <div className="glass-card--static flex flex-col gap-4 p-4 sm:p-5">
                {/* Payment Mode Switcher */}
                <div
                  className="grid grid-cols-2 p-1 rounded-xl gap-1"
                  style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}
                >
                  <button
                    type="button"
                    onClick={() => setPayMode('auto')}
                    className="flex items-center justify-center gap-1.5 min-h-[42px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{
                      background: payMode === 'auto' ? 'var(--accent-s)' : 'transparent',
                      color: payMode === 'auto' ? 'var(--accent)' : 'var(--text-mute)',
                      border: payMode === 'auto' ? '1px solid var(--accent-g)' : '1px solid transparent',
                    }}
                  >
                    <Zap size={13} />
                    <span>{isBn ? 'অটো পেমেন্ট' : 'Instant Pay'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayMode('manual')}
                    className="flex items-center justify-center gap-1.5 min-h-[42px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{
                      background: payMode === 'manual' ? 'var(--accent-s)' : 'transparent',
                      color: payMode === 'manual' ? 'var(--accent)' : 'var(--text-mute)',
                      border: payMode === 'manual' ? '1px solid var(--accent-g)' : '1px solid transparent',
                    }}
                  >
                    <Camera size={13} />
                    <span>{isBn ? 'স্ক্রিনশট / ম্যানুয়াল' : 'Manual / Screenshot'}</span>
                  </button>
                </div>

                {/* Amount */}
                <div>
                  <div
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 500,
                      color: 'var(--text-mute)',
                      marginBottom: '0.6rem',
                    }}
                  >
                    {isBn ? 'পরিমাণ' : 'Amount'}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    {presets.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setAmount(p)}
                        className={`preset-btn ${amount === p ? 'active' : ''}`}
                      >
                        ৳{p}
                      </button>
                    ))}
                  </div>

                  <div style={{ position: 'relative' }}>
                    <span
                      style={{
                        position: 'absolute',
                        left: '0.875rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        fontSize: '1rem',
                        fontWeight: 600,
                        color: 'var(--accent)',
                        fontFamily: 'var(--font-mono)',
                        pointerEvents: 'none',
                      }}
                    >
                      ৳
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={10}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
                      aria-label={isBn ? 'পরিমাণ' : 'Amount'}
                      placeholder={isBn ? 'টাকার পরিমাণ লিখুন (সর্বনিম্ন ১০)' : 'Enter amount (min 10)'}
                      className="lumen-input-plain"
                      style={{ paddingLeft: '1.75rem' }}
                    />
                  </div>
                </div>

                {/* Manual / Screenshot Pay Fields */}
                {payMode === 'manual' && (
                  <div
                    className="p-3.5 rounded-xl flex flex-col gap-3"
                    style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}
                  >
                    {/* Payment Number Banner */}
                    <div
                      className="p-3 rounded-lg flex flex-wrap items-center justify-between gap-2"
                      style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                    >
                      <div>
                        <div className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                          {isBn ? 'সেন্ড মানি / মার্চেন্ট নম্বর' : 'Send Money Number'}
                        </div>
                        <div className="font-mono text-sm font-semibold mt-0.5" style={{ color: 'var(--accent)' }}>
                          {support.displayPhone}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopySupportPhone}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                        style={{
                          background: copiedPhone ? 'var(--accent-s)' : 'var(--glass)',
                          border: '1px solid var(--line-2)',
                          color: copiedPhone ? 'var(--accent)' : 'var(--text-dim)',
                        }}
                      >
                        {copiedPhone ? <Check size={12} /> : <Copy size={12} />}
                        <span>{copiedPhone ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'নম্বর কপি' : 'Copy'}</span>
                      </button>
                    </div>

                    {/* MFS Channel */}
                    <div>
                      <div className="text-[11px] font-medium mb-1.5" style={{ color: 'var(--text-mute)' }}>
                        {isBn ? 'পেমেন্ট মাধ্যম' : 'Payment Channel'}
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(['bKash', 'Nagad', 'Rocket', 'Upay'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setManualMethod(m)}
                            className="py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                            style={{
                              background: manualMethod === m ? 'var(--accent-s)' : 'var(--bg-1)',
                              border: `1px solid ${manualMethod === m ? 'var(--accent-g)' : 'var(--line)'}`,
                              color: manualMethod === m ? 'var(--accent)' : 'var(--text-dim)',
                            }}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-mute)' }}>
                          {isBn ? 'যে নম্বর থেকে পাঠিয়েছেন' : 'Sender Number'}
                        </label>
                        <input
                          type="tel"
                          value={manualSender}
                          onChange={(e) => setManualSender(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="lumen-input-plain"
                          style={{ fontSize: '0.8rem' }}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-mute)' }}>
                          {isBn ? 'Transaction ID (TrxID)' : 'Transaction ID (TrxID)'}
                        </label>
                        <input
                          type="text"
                          value={manualTrxId}
                          onChange={(e) => setManualTrxId(e.target.value)}
                          placeholder="e.g. BL72XK91..."
                          className="lumen-input-plain"
                          style={{ fontSize: '0.8rem' }}
                        />
                      </div>
                    </div>

                    {/* Screenshot Upload */}
                    <div>
                      <label className="block text-[11px] font-medium mb-1.5" style={{ color: 'var(--text-mute)' }}>
                        {isBn ? 'পেমেন্ট স্ক্রিনশট (অথবা TrxID দিন)' : 'Payment Screenshot (or enter TrxID)'}
                      </label>
                      {manualScreenshot ? (
                        <div
                          className="p-2 rounded-lg flex items-center gap-3"
                          style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                        >
                          <img
                            src={manualScreenshot}
                            alt="Payment screenshot preview"
                            className="w-16 h-16 rounded-md object-cover shrink-0 bg-black"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                              {isBn ? 'স্ক্রিনশট প্রস্তুত' : 'Screenshot ready'}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                              {isBn ? 'অটো কমপ্রেসড WebP' : 'Auto-compressed WebP'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setManualScreenshot('')}
                            className="p-2 rounded-lg cursor-pointer"
                            style={{
                              background: 'rgba(239,68,68,0.1)',
                              border: '1px solid rgba(239,68,68,0.22)',
                              color: '#ef4444',
                            }}
                            aria-label="Remove screenshot"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ) : (
                        <label
                          className="w-full py-3 px-3 rounded-lg flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer"
                          style={{
                            background: 'var(--bg-1)',
                            border: '1px dashed var(--line-2)',
                            color: 'var(--text-dim)',
                          }}
                        >
                          <Upload size={14} color="var(--accent)" />
                          <span>
                            {compressingShot
                              ? isBn
                                ? 'প্রসেস হচ্ছে...'
                                : 'Processing...'
                              : isBn
                                ? 'স্ক্রিনশট সিলেক্ট / আপলোড করুন'
                                : 'Select Payment Screenshot'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="hidden"
                            disabled={compressingShot}
                            onChange={(e) => {
                              handleScreenshotSelect(e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-mute)' }}>
                        {isBn ? 'অতিরিক্ত নোট (ঐচ্ছিক)' : 'Optional Note'}
                      </label>
                      <input
                        type="text"
                        value={manualNote}
                        onChange={(e) => setManualNote(e.target.value)}
                        placeholder={isBn ? 'যেকোনো নোট লিখতে পারেন' : 'Any note for admin'}
                        className="lumen-input-plain"
                        style={{ fontSize: '0.8rem' }}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || compressingShot || !amount || Number(amount) < 10}
                  className="btn-accent"
                  style={{
                    width: '100%',
                    opacity: loading || compressingShot || !amount || Number(amount) < 10 ? 0.5 : 1,
                    fontSize: '0.875rem',
                    padding: '0.875rem',
                  }}
                >
                  {loading ? (
                    <>
                      <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} />{' '}
                      {isBn ? 'প্রসেসিং…' : 'Processing…'}
                    </>
                  ) : payMode === 'manual' ? (
                    <>
                      {isBn ? 'ম্যানুয়াল পেমেন্ট জমা দিন' : 'Submit Manual Payment'} <ChevronRight size={15} />
                    </>
                  ) : (
                    <>
                      {isBn ? 'পেমেন্ট করুন' : 'Continue'} <ChevronRight size={15} />
                    </>
                  )}
                  <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
                </button>
              </div>
            </form>
          </>
        ) : (
          <FundHistoryLedger
            isBn={isBn}
            topupSessions={topupSessions}
            transactions={transactions}
            loading={historyLoading}
            onRefresh={async () => {
              await Promise.all([refreshBalance(), loadHistory()]);
            }}
          />
        )}
      </div>

      {/* Payout Tutorial Modal */}
      {showTutorial && (
        <div
          className="modal-overlay"
          style={{ zIndex: 85 }}
          onClick={() => setShowTutorial(false)}
        >
          <div
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-4 py-3.5"
              style={{ borderBottom: '1px solid var(--line)' }}
            >
              <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--text)' }}>
                <BookOpen size={15} color="var(--accent)" />
                <span>{isBn ? 'পেমেন্ট / অ্যাড ফান্ড টিউটোরিয়াল' : 'Add Fund & Payment Tutorial'}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowTutorial(false)}
                aria-label="Close tutorial"
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                style={{ background: 'var(--glass)', border: '1px solid var(--line-2)', color: 'var(--text-mute)' }}
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-4 sm:p-5 flex flex-col gap-3.5 text-xs leading-relaxed" style={{ color: 'var(--text-dim)' }}>
              {siteSettings?.payout_tutorial?.trim() ? (
                <div
                  className="p-3.5 rounded-xl whitespace-pre-line"
                  style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}
                >
                  {siteSettings.payout_tutorial}
                </div>
              ) : (
                <>
                  <div
                    className="p-3.5 rounded-xl flex flex-col gap-1.5"
                    style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}
                  >
                    <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                      <Zap size={13} />
                      <span>{isBn ? '১. অটো পেমেন্ট (তাৎক্ষণিক)' : '1. Instant Auto Payment'}</span>
                    </div>
                    <p className="m-0">
                      {isBn
                        ? 'টাকার পরিমাণ সিলেক্ট করে "পেমেন্ট করুন" চাপুন। VerifyTaka গেটওয়ের ভেতর bKash/Nagad/Rocket সিলেক্ট করে পেমেন্ট সম্পন্ন করলেই সাথে সাথে ব্যালেন্স যোগ হবে।'
                        : 'Select your amount and tap Continue. Complete payment inside the VerifyTaka gateway via bKash/Nagad/Rocket and your balance credits automatically.'}
                    </p>
                  </div>

                  <div
                    className="p-3.5 rounded-xl flex flex-col gap-1.5"
                    style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}
                  >
                    <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
                      <Camera size={13} color="var(--accent)" />
                      <span>{isBn ? '২. স্ক্রিনশট / ম্যানুয়াল পেমেন্ট' : '2. Manual / Screenshot Payment'}</span>
                    </div>
                    <p className="m-0">
                      {isBn
                        ? '"স্ক্রিনশট / ম্যানুয়াল" অপশনে গিয়ে নিচের নম্বরে Send Money করুন। এরপর আপনার নম্বর, Transaction ID অথবা পেমেন্টের স্ক্রিনশট আপলোড করে সাবমিট করুন।'
                        : 'Switch to Manual / Screenshot mode, send money to the merchant/support number below, then submit your Sender Number, Transaction ID, or Screenshot.'}
                    </p>
                  </div>
                </>
              )}

              {/* Support Contact Box inside Tutorial */}
              <div
                className="p-3.5 rounded-xl flex flex-col gap-2.5"
                style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                      {isBn ? 'সাপোর্ট ও পেমেন্ট নম্বর' : 'Support & Payment Number'}
                    </div>
                    <div className="font-mono text-sm font-semibold" style={{ color: 'var(--text)' }}>
                      {support.displayPhone}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopySupportPhone}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    style={{
                      background: 'var(--glass)',
                      border: '1px solid var(--line-2)',
                      color: copiedPhone ? 'var(--accent)' : 'var(--text-dim)',
                    }}
                  >
                    {copiedPhone ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedPhone ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={support.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold no-underline"
                    style={{
                      background: 'rgba(37, 211, 102, 0.12)',
                      border: '1px solid rgba(37, 211, 102, 0.3)',
                      color: '#25D366',
                    }}
                  >
                    <MessageCircle size={13} />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={support.telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold no-underline"
                    style={{
                      background: 'rgba(34, 158, 217, 0.12)',
                      border: '1px solid rgba(34, 158, 217, 0.3)',
                      color: '#38bdf8',
                    }}
                  >
                    <Send size={13} />
                    <span>Telegram</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

