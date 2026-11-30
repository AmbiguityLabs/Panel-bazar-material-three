/**
 * @license SPDX-License-Identifier: Apache-2.0
 * LUMEN Login — cinematic dark glass card, floating labels
 */

import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { supabase, hasRealSupabaseConfig } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import GoogleAuthButton from '../components/GoogleAuthButton';
import { Loader2, ArrowRight, ArrowLeft, MailCheck } from 'lucide-react';

export default function Login() {
  const { user, signInWithGoogle, isPasswordRecovery } = useAuth();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Forgot password state
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [showOtpStep, setShowOtpStep] = useState(false);
  const [otpToken, setOtpToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const from = location.state?.from?.pathname || '/';

  useEffect(() => {
    if (isPasswordRecovery) {
      navigate('/reset-password', { replace: true });
      return;
    }
    if (user) navigate(from, { replace: true });
  }, [user, isPasswordRecovery, from, navigate]);

  const handleGoogleSignIn = async () => {
    setErrorMessage('');
    setGoogleLoading(true);
    try {
      const { completed } = await signInWithGoogle();
      if (completed) {
        showSuccess('Signed in with Google');
        navigate(from, { replace: true });
      }
    } catch (err: any) {
      console.error('Google login error:', err);
      const msg = err?.message || 'Google sign-in failed. Please try again.';
      setErrorMessage(msg);
      showError(msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMessage('Please enter both your email and password.');
      return;
    }
    setErrorMessage('');
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      showSuccess('Signed in');
      navigate(from, { replace: true });
    } catch (err: any) {
      console.error('Login error:', err);
      setErrorMessage(err.message || 'Failed to sign in. Please verify your email and password.');
      showError(err.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = resetEmail.trim();
    if (!targetEmail) {
      setErrorMessage('Please enter your Gmail / email address.');
      return;
    }
    setErrorMessage('');
    setResetSending(true);
    try {
      const isNativeAndroid =
        Boolean(window.AndroidBridge?.isNativeApp?.()) ||
        window.location.hostname === 'appassets.androidplatform.net';
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: isNativeAndroid
          ? 'panelbazaar://reset-password'
          : `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setResetSent(true);
      showSuccess(
        hasRealSupabaseConfig
          ? 'Recovery link sent to your Gmail'
          : 'Preview mode: recovery email simulated (connect Supabase for live Gmail delivery)'
      );
    } catch (err: any) {
      console.error('Forgot password error:', err);
      const msg = err?.message || 'Could not send password recovery email.';
      setErrorMessage(msg);
      showError(msg);
    } finally {
      setResetSending(false);
    }
  };

  const handleVerifyOtpReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = resetEmail.trim();
    if (!targetEmail || !otpToken.trim()) {
      setErrorMessage('Enter your Gmail and the recovery code from your inbox.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setErrorMessage('New password must contain at least 6 characters.');
      return;
    }
    setErrorMessage('');
    setVerifyingOtp(true);
    try {
      const { error: otpErr } = await supabase.auth.verifyOtp({
        email: targetEmail,
        token: otpToken.trim(),
        type: 'recovery',
      });
      if (otpErr) throw otpErr;

      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateErr) throw updateErr;

      showSuccess('Password updated — signed in');
      navigate(from, { replace: true });
    } catch (err: any) {
      console.error('OTP recovery error:', err);
      const msg = err?.message || 'Invalid or expired recovery code.';
      setErrorMessage(msg);
      showError(msg);
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <div className="page-enter" style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '5rem 1rem 2rem',
    }}>
      <div style={{ width: '100%', maxWidth: 420 }}>

        <div style={{ marginBottom: '1.25rem' }}>
          <h1 style={{
            fontFamily: 'var(--font-sans)',
            fontSize: '1.45rem',
            fontWeight: 600,
            color: 'var(--text)',
            margin: 0,
            letterSpacing: '-0.02em',
          }}>
            {forgotMode ? 'Recover password' : 'Sign in'}
          </h1>
          {forgotMode && (
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: 'var(--text-mute)' }}>
              Enter your Gmail to receive a direct password reset link or code.
            </p>
          )}
        </div>

        {/* Form card */}
        <div className="glass-card--static" style={{ padding: '1.75rem' }}>
          <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>

          {errorMessage && (
            <div style={{
              padding: '0.75rem 1rem',
              background: 'rgba(239,68,68,0.08)',
              border: '1px solid rgba(239,68,68,0.2)',
              borderRadius: 12,
              fontSize: '0.8rem',
              color: '#f87171',
              marginBottom: '1.25rem',
            }}>
              {errorMessage}
            </div>
          )}

          {forgotMode ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {resetSent && (
                <div style={{
                  padding: '0.85rem 1rem',
                  background: 'var(--accent-s)',
                  border: '1px solid var(--accent-g)',
                  borderRadius: 12,
                  fontSize: '0.8rem',
                  color: 'var(--text-dim)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.6rem',
                }}>
                  <MailCheck size={17} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--text)' }}>Check your Gmail inbox</div>
                    <div style={{ marginTop: 2, color: 'var(--text-mute)' }}>
                      We sent a password recovery email to <strong>{resetEmail.trim()}</strong>. Click the link inside to set a new password immediately.
                    </div>
                  </div>
                </div>
              )}

              <form onSubmit={handleSendResetEmail} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="lumen-field">
                  <input
                    type="email"
                    id="resetEmail"
                    value={resetEmail}
                    onChange={e => setResetEmail(e.target.value)}
                    className="lumen-input"
                    placeholder=" "
                    autoComplete="email"
                  />
                  <label htmlFor="resetEmail" className="lumen-label">Gmail / Email address</label>
                </div>

                <button
                  type="submit"
                  disabled={resetSending}
                  className="btn-primary"
                  style={{ width: '100%', opacity: resetSending ? 0.7 : 1 }}
                >
                  {resetSending ? (
                    <><Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Sending to Gmail…</>
                  ) : (
                    <>{resetSent ? 'Resend recovery email' : 'Send recovery email'} <ArrowRight size={15} /></>
                  )}
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setShowOtpStep(v => !v);
                  setErrorMessage('');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  fontSize: '0.78rem',
                  color: 'var(--accent)',
                  fontWeight: 600,
                  textAlign: 'left',
                }}
              >
                {showOtpStep ? 'Hide 6-digit recovery code form' : 'Have a 6-digit code from Gmail? Enter it here'}
              </button>

              {showOtpStep && (
                <form onSubmit={handleVerifyOtpReset} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', paddingTop: '0.25rem' }}>
                  <div className="lumen-field">
                    <input
                      type="text"
                      id="otpToken"
                      value={otpToken}
                      onChange={e => setOtpToken(e.target.value)}
                      className="lumen-input"
                      placeholder=" "
                      inputMode="numeric"
                    />
                    <label htmlFor="otpToken" className="lumen-label">6-digit code from Gmail</label>
                  </div>

                  <div className="lumen-field">
                    <input
                      type="password"
                      id="otpNewPassword"
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      className="lumen-input"
                      placeholder=" "
                      autoComplete="new-password"
                    />
                    <label htmlFor="otpNewPassword" className="lumen-label">New password (min 6 chars)</label>
                  </div>

                  <button
                    type="submit"
                    disabled={verifyingOtp}
                    className="btn-ghost"
                    style={{ width: '100%', opacity: verifyingOtp ? 0.7 : 1 }}
                  >
                    {verifyingOtp ? (
                      <><Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Verifying code…</>
                    ) : (
                      <>Verify code &amp; reset password <ArrowRight size={15} /></>
                    )}
                  </button>
                </form>
              )}

              <hr className="lumen-divider" />

              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setErrorMessage('');
                  setResetSent(false);
                  setShowOtpStep(false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  color: 'var(--text-mute)',
                  fontWeight: 500,
                }}
              >
                <ArrowLeft size={14} /> Back to Sign In
              </button>
            </div>
          ) : (
            <>
              {/* Direct Google Sign-In via Supabase Auth */}
              <GoogleAuthButton
                onClick={handleGoogleSignIn}
                loading={googleLoading}
                disabled={submitting}
                label="Continue with Google"
              />

              {!hasRealSupabaseConfig && (
                <div style={{
                  marginTop: '0.55rem',
                  fontSize: '0.72rem',
                  color: 'var(--text-faint)',
                  textAlign: 'center',
                }}>
                  Preview mode active — connect Supabase URL &amp; Key for live Google OAuth.
                </div>
              )}

              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                margin: '1.25rem 0',
              }}>
                <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
                <span style={{ fontSize: '0.72rem', color: 'var(--text-faint)', fontWeight: 500 }}>
                  or sign in with email
                </span>
                <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
              </div>

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

                {/* Email field */}
                <div className="lumen-field">
                  <input
                    type="email"
                    id="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="lumen-input"
                    placeholder=" "
                    autoComplete="email"
                  />
                  <label htmlFor="email" className="lumen-label">Email address</label>
                </div>

                {/* Password field */}
                <div>
                  <div className="lumen-field">
                    <input
                      type="password"
                      id="password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      className="lumen-input"
                      placeholder=" "
                      autoComplete="current-password"
                    />
                    <label htmlFor="password" className="lumen-label">Password</label>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.4rem' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(email);
                        setForgotMode(true);
                        setErrorMessage('');
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        fontSize: '0.76rem',
                        color: 'var(--accent)',
                        fontWeight: 500,
                      }}
                    >
                      Forgot password?
                    </button>
                  </div>
                </div>

                {/* Submit */}
                <button
                  type="submit"
                  disabled={submitting || googleLoading}
                  className="btn-primary"
                  style={{ width: '100%', marginTop: '0.25rem', opacity: submitting || googleLoading ? 0.7 : 1 }}
                >
                  {submitting ? (
                    <><Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Signing in…</>
                  ) : (
                    <>Sign In <ArrowRight size={15} /></>
                  )}
                </button>
              </form>

              <hr className="lumen-divider" />

              <div style={{ textAlign: 'center' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-mute)' }}>No account? </span>
                <Link to="/register" style={{ fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>
                  Register <ArrowRight size={12} style={{ display: 'inline', verticalAlign: 'middle' }} />
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
