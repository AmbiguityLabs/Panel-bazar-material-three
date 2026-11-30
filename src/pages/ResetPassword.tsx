/**
 * @license SPDX-License-Identifier: Apache-2.0
 * LUMEN ResetPassword — direct password update after Gmail recovery link
 */

import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Loader2, ArrowRight, CheckCircle2 } from 'lucide-react';

export default function ResetPassword() {
  const { user, loading, clearPasswordRecovery } = useAuth();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    return () => {
      clearPasswordRecovery();
    };
  }, [clearPasswordRecovery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      setErrorMessage('Password must contain at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setErrorMessage('');
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      clearPasswordRecovery();
      setUpdated(true);
      showSuccess('Password updated — you are now signed in');
      setTimeout(() => navigate('/', { replace: true }), 1200);
    } catch (err: any) {
      console.error('Reset password error:', err);
      const msg = err?.message || 'Failed to update password. Please request a fresh reset link.';
      setErrorMessage(msg);
      showError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="page-enter"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '5rem 1rem 2rem',
      }}
    >
      <div style={{ width: '100%', maxWidth: 420 }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <h1
            style={{
              fontFamily: 'var(--font-sans)',
              fontSize: '1.45rem',
              fontWeight: 600,
              color: 'var(--text)',
              margin: 0,
              letterSpacing: '-0.02em',
            }}
          >
            Set new password
          </h1>
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: 'var(--text-mute)' }}>
            Choose a new password for your account.
          </p>
        </div>

        <div className="glass-card--static" style={{ padding: '1.75rem' }}>
          <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>

          {loading ? (
            <div style={{ padding: '2rem 0', display: 'flex', justifyContent: 'center' }}>
              <Loader2 size={24} color="var(--accent)" style={{ animation: 'spin 1s linear infinite' }} />
            </div>
          ) : updated ? (
            <div style={{ textAlign: 'center', padding: '1rem 0' }}>
              <CheckCircle2 size={32} color="var(--accent)" style={{ margin: '0 auto 0.75rem' }} />
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text)' }}>
                Password updated
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-mute)', marginTop: '0.35rem' }}>
                Redirecting you to the store…
              </p>
            </div>
          ) : !user ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div
                style={{
                  padding: '0.85rem 1rem',
                  background: 'rgba(245,158,11,0.08)',
                  border: '1px solid rgba(245,158,11,0.22)',
                  borderRadius: 12,
                  fontSize: '0.8rem',
                  color: '#fbbf24',
                }}
              >
                Your recovery link is missing or expired. Request a new password recovery email from the Sign In page.
              </div>
              <Link to="/login" className="btn-primary" style={{ width: '100%', textDecoration: 'none' }}>
                Back to Sign In <ArrowRight size={15} />
              </Link>
            </div>
          ) : (
            <>
              {errorMessage && (
                <div
                  style={{
                    padding: '0.75rem 1rem',
                    background: 'rgba(239,68,68,0.08)',
                    border: '1px solid rgba(239,68,68,0.2)',
                    borderRadius: 12,
                    fontSize: '0.8rem',
                    color: '#f87171',
                    marginBottom: '1.25rem',
                  }}
                >
                  {errorMessage}
                </div>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="lumen-field">
                  <input
                    type="password"
                    id="newPassword"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="lumen-input"
                    placeholder=" "
                    autoComplete="new-password"
                  />
                  <label htmlFor="newPassword" className="lumen-label">
                    New password (min 6 chars)
                  </label>
                </div>

                <div className="lumen-field">
                  <input
                    type="password"
                    id="confirmPassword"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="lumen-input"
                    placeholder=" "
                    autoComplete="new-password"
                  />
                  <label htmlFor="confirmPassword" className="lumen-label">
                    Confirm new password
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary"
                  style={{ width: '100%', marginTop: '0.5rem', opacity: submitting ? 0.7 : 1 }}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Updating…
                    </>
                  ) : (
                    <>
                      Update password <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
