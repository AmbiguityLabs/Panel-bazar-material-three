import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { supabase, hasRealSupabaseConfig } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { M3CircularProgress } from '../components/M3Progress';

export default function AuthCallback() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));

    // If opened inside a popup from the web iframe preview, forward params to opener
    if (window.opener && window.opener !== window) {
      try {
        window.opener.postMessage(
          {
            type: 'SUPABASE_OAUTH_CALLBACK',
            search: window.location.search,
            hash: window.location.hash,
          },
          window.location.origin
        );
        window.close();
        return;
      } catch {
        // Fall through to in-window handling
      }
    }

    const oauthError =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');

    if (oauthError) {
      setErrorMessage(decodeURIComponent(oauthError.replace(/\+/g, ' ')));
      return;
    }

    if (loading) return;

    if (user) {
      navigate('/', { replace: true });
      return;
    }

    let cancelled = false;
    const finalize = async () => {
      try {
        if (hasRealSupabaseConfig) {
          const code = searchParams.get('code');
          const { data: existing } = await supabase.auth.getSession();
          if (existing.session) {
            if (!cancelled) navigate('/', { replace: true });
            return;
          }
          if (code) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) throw error;
            if (!cancelled) navigate('/', { replace: true });
            return;
          }
          const accessToken = hashParams.get('access_token');
          const refreshToken = hashParams.get('refresh_token');
          if (accessToken && refreshToken) {
            const { error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (error) throw error;
            if (!cancelled) navigate('/', { replace: true });
            return;
          }
        }
        if (!cancelled) {
          navigate('/login', { replace: true });
        }
      } catch (err: any) {
        if (!cancelled) {
          setErrorMessage(err?.message || 'Google sign-in could not be completed. Please try again.');
        }
      }
    };

    finalize();
    return () => {
      cancelled = true;
    };
  }, [user, loading, navigate]);

  return (
    <div
      className="page-enter"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem 1rem',
      }}
    >
      <div className="glass-card--static" style={{ width: '100%', maxWidth: 400, padding: '2rem', textAlign: 'center' }}>
        {errorMessage ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.85rem', color: '#f87171' }}>
              <AlertCircle size={32} />
            </div>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.1rem', fontWeight: 600, color: 'var(--text)' }}>
              Sign-in Interrupted
            </h2>
            <p style={{ margin: '0 0 1.25rem', fontSize: '0.82rem', color: 'var(--text-mute)', lineHeight: 1.5 }}>
              {errorMessage}
            </p>
            <Link to="/login" className="btn-primary" style={{ width: '100%', textDecoration: 'none' }}>
              <ArrowLeft size={15} /> Back to Sign In
            </Link>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.9rem' }}>
              <M3CircularProgress size={40} showTrack label="Completing sign in" />
            </div>
            <h2 style={{ margin: '0 0 0.35rem', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text)' }}>
              Completing Sign In…
            </h2>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-mute)' }}>
              Verifying your Google account and returning you to the store.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
