/**
 * @license SPDX-License-Identifier: Apache-2.0
 * LUMEN TopupSuccess — cinematic payment result page
 */

import React, { useEffect, useState, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CheckCircle, AlertTriangle, ArrowRight, Wallet, Home } from 'lucide-react';
import { M3CircularProgress } from '../components/M3Progress';

export default function TopupSuccess() {
  const [searchParams] = useSearchParams();
  const { user, refreshBalance, balance } = useAuth();
  const { showSuccess, showError, showInfo } = useToast();

  const [verificationState, setVerificationState] = useState<'verifying' | 'completed' | 'pending_processing' | 'failed' | 'signature_mismatch'>('verifying');
  const [errorMessage, setErrorMessage] = useState('');
  const [currentBalance, setCurrentBalance] = useState<number | null>(null);
  const [fetchedTxnId, setFetchedTxnId] = useState<string>('');
  const [fetchedAmount, setFetchedAmount] = useState<string>('');

  const txnId = searchParams.get('txn_id') || '';
  const amount = searchParams.get('amount') || '';
  const sessionId = searchParams.get('session_id') || '';

  const pollingTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    let active = true;

    async function verifyAndPoll() {
      if (!sessionId) {
        setVerificationState('failed');
        setErrorMessage('Required payment session identifier is missing from the URL.');
        return;
      }

      let attempts = 0;
      const maxAttempts = 15;

      async function checkForStatus() {
        if (!active) return;
        try {
          const { data, error } = await supabase
            .from('topup_sessions').select('*').eq('id', sessionId).single();
          if (error) console.warn('Session query warning:', error.message);
          if (data) {
            const status = data.status;
            if (data.txn_id) setFetchedTxnId(data.txn_id);
            if (data.amount) setFetchedAmount(String(data.amount));
            if (status === 'completed') {
              const freshBal = await refreshBalance();
              if (active) { setCurrentBalance(freshBal); setVerificationState('completed'); showSuccess('Balance topped up'); }
              if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
              return;
            } else if (status === 'failed') {
              if (active) { setVerificationState('failed'); setErrorMessage('The gateway reported this payment session status as failed.'); }
              if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
              return;
            }
          }
          attempts++;
          if (attempts >= maxAttempts) {
            if (active) {
              setVerificationState('pending_processing');
              showInfo('Verifying your payment status. Please wait or refresh the page.');
              const fallbackBal = await refreshBalance();
              setCurrentBalance(fallbackBal);
            }
            if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
          }
        } catch (e) { console.error('Error polling status:', e); }
      }

      await checkForStatus();
      if (active) { pollingTimerRef.current = setInterval(async () => { await checkForStatus(); }, 2000); }
    }

    if (user) verifyAndPoll();
    return () => {
      active = false;
      if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
    };
  }, [user, sessionId, refreshBalance, showError, showSuccess, showInfo]);

  const displayTxnId = fetchedTxnId || txnId;
  const displayAmount = fetchedAmount || amount;
  const displayBalance = currentBalance !== null ? currentBalance : balance;

  return (
    <div className="page-enter" style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '5rem 1.25rem 2rem',
    }}>
      <div style={{ width: '100%', maxWidth: 460 }}>
        {verificationState === 'verifying' && (
          <div className="glass-card--static" style={{ padding: '2.5rem', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
              <M3CircularProgress size={44} showTrack label="Verifying payment" />
            </div>
            <h1 style={{ fontFamily: 'var(--font-sans)', fontSize: '1.35rem', fontWeight: 600, color: 'var(--text)', margin: '0 0 0.4rem' }}>
              Verifying payment
            </h1>
            <p style={{ color: 'var(--text-mute)', fontSize: '0.8rem', margin: 0 }}>
              Confirming transaction…
            </p>
          </div>
        )}

        {verificationState === 'completed' && (
          <div className="glass-card--static" style={{ padding: '2rem', textAlign: 'center' }}>
            <CheckCircle size={36} color="var(--accent)" style={{ margin: '0 auto 0.85rem' }} />
            <h1 style={{ fontFamily: 'var(--font-sans)', fontSize: '1.35rem', fontWeight: 600, color: 'var(--text)', margin: '0 0 1.25rem' }}>
              Payment confirmed
            </h1>

            {/* Balance display */}
            <div style={{
              background: 'var(--bg-2)', border: '1px solid var(--line)',
              borderRadius: 10, padding: '1rem', marginBottom: '1.25rem',
            }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-mute)', marginBottom: '0.35rem' }}>
                New balance
              </div>
              <div className="balance-glow">৳{(displayBalance || 0).toLocaleString()}</div>
              {displayAmount && (
                <div style={{ fontSize: '0.75rem', color: 'var(--accent)', marginTop: 4, fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                  +৳{displayAmount} added
                </div>
              )}
            </div>

            {displayTxnId && (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text-faint)', marginBottom: '1.25rem' }}>
                TXN ID: {displayTxnId}
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Link to="/" className="btn-ghost" style={{ flex: 1, textDecoration: 'none', fontSize: '0.8rem' }}>
                <Home size={14} /> Home
              </Link>
              <Link to="/add-fund" className="btn-accent" style={{ flex: 1, textDecoration: 'none', fontSize: '0.8rem' }}>
                Add more <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        )}

        {verificationState === 'pending_processing' && (
          <div className="glass-card--static" style={{ padding: '2rem', textAlign: 'center' }}>
            <AlertTriangle size={34} color="#fbbf24" style={{ margin: '0 auto 0.85rem' }} />
            <h1 style={{ fontFamily: 'var(--font-sans)', fontSize: '1.35rem', fontWeight: 600, color: 'var(--text)', margin: '0 0 0.4rem' }}>
              Processing…
            </h1>
            <p style={{ color: 'var(--text-mute)', fontSize: '0.8rem', marginBottom: '1.25rem' }}>
              Balance will update shortly.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Link to="/" className="btn-ghost" style={{ flex: 1, textDecoration: 'none', fontSize: '0.8rem' }}>Home</Link>
              <Link to="/account" className="btn-accent" style={{ flex: 1, textDecoration: 'none', fontSize: '0.8rem' }}>Check balance</Link>
            </div>
          </div>
        )}

        {(verificationState === 'failed' || verificationState === 'signature_mismatch') && (
          <div className="glass-card--static" style={{ padding: '2rem', textAlign: 'center' }}>
            <AlertTriangle size={34} color="#f87171" style={{ margin: '0 auto 0.85rem' }} />
            <h1 style={{ fontFamily: 'var(--font-sans)', fontSize: '1.35rem', fontWeight: 600, color: 'var(--text)', margin: '0 0 0.4rem' }}>
              Payment failed
            </h1>
            <p style={{ color: 'var(--text-mute)', fontSize: '0.8rem', marginBottom: '1.25rem' }}>
              {errorMessage || 'Something went wrong. Please try again.'}
            </p>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Link to="/" className="btn-ghost" style={{ flex: 1, textDecoration: 'none', fontSize: '0.8rem' }}>Home</Link>
              <Link to="/add-fund" className="btn-accent" style={{ flex: 1, textDecoration: 'none', fontSize: '0.8rem' }}>Try again</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
