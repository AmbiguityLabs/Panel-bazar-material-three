import { Component, type ErrorInfo, type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

const rootEl = document.getElementById('root')!;

function renderStartupError(message: string) {
  const safeMsg = String(message || 'Unknown error')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  rootEl.innerHTML = `
    <div style="min-height:100vh;background:#000;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;color:#f87171;text-align:center;padding:2rem;">
      <div style="max-width:420px;width:100%;">
        <div style="font-size:1rem;font-weight:700;margin-bottom:0.5rem;color:#F4F4F6;">অ্যাপ শুরু হয়নি / Failed to start</div>
        <pre style="font-size:0.72rem;color:#A1A1AA;white-space:pre-wrap;word-break:break-word;text-align:left;background:#111;padding:1rem;border-radius:12px;border:1px solid rgba(255,255,255,0.08);margin:0 0 1rem 0;">${safeMsg}</pre>
        <button onclick="window.location.reload()" style="background:#10b981;color:#fff;border:none;border-radius:10px;padding:0.65rem 1.25rem;font-size:0.85rem;font-weight:600;cursor:pointer;">আবার চেষ্টা করুন / Retry</button>
      </div>
    </div>
  `;
}

class StartupErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[App ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: '100vh',
            background: '#000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            textAlign: 'center',
            padding: '2rem',
          }}
        >
          <div style={{ maxWidth: 420, width: '100%' }}>
            <div style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.5rem', color: '#F4F4F6' }}>
              অ্যাপ লোড হতে সমস্যা হয়েছে
            </div>
            <pre
              style={{
                fontSize: '0.72rem',
                color: '#A1A1AA',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                textAlign: 'left',
                background: '#111',
                padding: '1rem',
                borderRadius: 12,
                border: '1px solid rgba(255,255,255,0.08)',
                margin: '0 0 1rem 0',
              }}
            >
              {this.state.error.message || 'Unexpected application error'}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                background: '#10b981',
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                padding: '0.65rem 1.25rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              আবার চেষ্টা করুন
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

window.addEventListener('error', (event) => {
  if (!rootEl.hasChildNodes()) {
    renderStartupError(event.message || 'Startup script error');
  }
});

window.addEventListener('unhandledrejection', (event) => {
  if (!rootEl.hasChildNodes()) {
    const reason = (event.reason && (event.reason.message || String(event.reason))) || 'Unhandled startup rejection';
    renderStartupError(reason);
  }
});

try {
  createRoot(rootEl).render(
    <StrictMode>
      <StartupErrorBoundary>
        <App />
      </StartupErrorBoundary>
    </StrictMode>
  );
} catch (err: any) {
  renderStartupError(err?.message || 'Unknown error');
}

const isNativeOrStandalone =
  Boolean((window as any).Capacitor?.isNativePlatform?.()) ||
  Boolean((window as any).AndroidBridge) ||
  window.location.hostname === 'appassets.androidplatform.net';

// PWA: Service Worker Registration (browser only, never inside native Android APK)
if ('serviceWorker' in navigator && !isNativeOrStandalone) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('SW registration failed:', err);
    });
  });
}
