/**
 * @license SPDX-License-Identifier: Apache-2.0
 * LUMEN Register — dark glass card, floating labels
 */

import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase, hasRealSupabaseConfig } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import GoogleAuthButton from '../components/GoogleAuthButton';
import { Loader2, ArrowRight } from 'lucide-react';

export default function Register() {
  const { user, signInWithGoogle } = useAuth();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const referrerId = searchParams.get('ref');

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  const handleGoogleSignUp = async () => {
    setErrorMessage('');
    setGoogleLoading(true);
    try {
      const { completed } = await signInWithGoogle(referrerId);
      if (completed) {
        showSuccess('Signed in with Google');
        navigate('/', { replace: true });
      }
    } catch (err: any) {
      console.error('Google sign-up error:', err);
      const msg = err?.message || 'Google sign-in failed. Please try again.';
      setErrorMessage(msg);
      showError(msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName || !email || !password) {
      setErrorMessage('Please fill in all requested fields.');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Password must contain at least 6 characters.');
      return;
    }

    setErrorMessage('');
    setSubmitting(true);

    try {
      // 1. SignUp user credentials via Supabase auth engine
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password: password,
        options: {
          data: {
            full_name: displayName.trim(),
            display_name: displayName.trim(),
          },
        },
      });

      if (signUpError) throw signUpError;

      const authUser = signUpData.user;
      if (!authUser) {
        throw new Error('Account was created, but no user session was found. Please log in.');
      }

      // 2. Insert corresponding record into users profile table
      const profileData: any = {
        id: authUser.id,
        email: email.trim(),
        display_name: displayName.trim(),
      };

      if (referrerId) {
        profileData.referrer_id = referrerId;
      }

      const { error: dbError } = await supabase
        .from('users')
        .insert([profileData]);

      if (dbError) {
        console.warn('Custom profile database insert failed/skipped:', dbError.message);
      }

      showSuccess('Account created');
      navigate('/', { replace: true });
    } catch (err: any) {
      console.error('Registration error:', err);
      setErrorMessage(err.message || 'Failed to create account. This email address might already be registered.');
      showError(err.message || 'Registration failed');
    } finally {
      setSubmitting(false);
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
            Create account
          </h1>
          {referrerId && (
            <div style={{
              marginTop: '0.6rem',
              display: 'inline-block',
              padding: '0.2rem 0.6rem',
              background: 'var(--accent-s)',
              border: '1px solid var(--accent-g)',
              borderRadius: 6,
              fontSize: '0.72rem',
              color: 'var(--accent)',
              fontFamily: 'var(--font-mono)',
            }}>
              Referral active
            </div>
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

          {/* Direct Google Sign-In via Supabase Auth */}
          <GoogleAuthButton
            onClick={handleGoogleSignUp}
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
              or register with email
            </span>
            <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

            {/* Display name */}
            <div className="lumen-field">
              <input
                type="text"
                id="displayName"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                className="lumen-input"
                placeholder=" "
                autoComplete="name"
              />
              <label htmlFor="displayName" className="lumen-label">Display name</label>
            </div>

            {/* Email */}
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

            {/* Password */}
            <div className="lumen-field">
              <input
                type="password"
                id="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="lumen-input"
                placeholder=" "
                autoComplete="new-password"
              />
              <label htmlFor="password" className="lumen-label">Password (min 6 chars)</label>
            </div>

            <button
              type="submit"
              disabled={submitting || googleLoading}
              className="btn-primary"
              style={{ width: '100%', marginTop: '0.5rem', opacity: submitting || googleLoading ? 0.7 : 1 }}
            >
              {submitting ? (
                <><Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Creating account…</>
              ) : (
                <>Create account <ArrowRight size={15} /></>
              )}
            </button>
          </form>

          <hr className="lumen-divider" />

          <div style={{ textAlign: 'center' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-mute)' }}>Have an account? </span>
            <Link to="/login" style={{ fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>
              Sign in <ArrowRight size={12} style={{ display: 'inline', verticalAlign: 'middle' }} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
