import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLang } from '../context/LangContext';
import { M3CircularProgress } from './M3Progress';

interface PullToRefreshProps {
  children: React.ReactNode;
  onRefresh?: () => Promise<void> | void;
  disabled?: boolean;
}

const THRESHOLD = 68;
const MAX_PULL = 112;

function hasScrolledAncestor(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    const isScrollable = overflowY === 'auto' || overflowY === 'scroll';
    if (isScrollable && el.scrollHeight > el.clientHeight && el.scrollTop > 0) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export default function PullToRefresh({
  children,
  onRefresh,
  disabled = false,
}: PullToRefreshProps) {
  const { lang } = useLang();
  const containerRef = useRef<HTMLDivElement>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startYRef = useRef(0);
  const startXRef = useRef(0);
  const trackingRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const refreshingRef = useRef(false);

  const isNativeHost =
    typeof window !== 'undefined' &&
    Boolean((window as any).AndroidBridge?.isNativeApp?.());

  const isDisabled = disabled || isNativeHost;

  useEffect(() => {
    pullDistanceRef.current = pullDistance;
  }, [pullDistance]);

  useEffect(() => {
    refreshingRef.current = refreshing;
  }, [refreshing]);

  const triggerRefresh = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    setPullDistance(56);

    try {
      if (onRefresh) {
        await onRefresh();
      } else {
        window.location.reload();
        // Safety fallback in case reload is blocked or deferred
        await new Promise((resolve) => setTimeout(resolve, 3500));
      }
    } catch {
      // Ignore refresh error; UI resets below
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
      setPullDistance(0);
    }
  }, [onRefresh]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || isDisabled) return;

    const onTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current || e.touches.length !== 1) {
        trackingRef.current = false;
        return;
      }
      if (window.scrollY > 1 || hasScrolledAncestor(e.target)) {
        trackingRef.current = false;
        return;
      }
      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      trackingRef.current = true;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!trackingRef.current || refreshingRef.current || e.touches.length !== 1) return;

      if (window.scrollY > 1) {
        trackingRef.current = false;
        if (pullDistanceRef.current !== 0) setPullDistance(0);
        return;
      }

      const dy = e.touches[0].clientY - startYRef.current;
      const dx = Math.abs(e.touches[0].clientX - startXRef.current);

      if (dy <= 0 || (dx > dy && pullDistanceRef.current === 0)) {
        if (dy < -8 || dx > dy) trackingRef.current = false;
        if (pullDistanceRef.current !== 0) setPullDistance(0);
        return;
      }

      const damped = Math.min(MAX_PULL, dy * 0.48);
      if (damped > 6 && e.cancelable) {
        e.preventDefault();
      }
      pullDistanceRef.current = damped;
      setPullDistance(damped);
    };

    const onTouchEnd = () => {
      if (!trackingRef.current) return;
      trackingRef.current = false;
      const dist = pullDistanceRef.current;
      if (dist >= THRESHOLD) {
        triggerRefresh();
      } else if (dist > 0) {
        setPullDistance(0);
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [isDisabled, triggerRefresh]);

  if (isDisabled) {
    return <div style={{ position: 'relative', zIndex: 2 }}>{children}</div>;
  }

  const progress = Math.min(1, pullDistance / THRESHOLD);
  const ready = pullDistance >= THRESHOLD || refreshing;
  const visible = pullDistance > 6 || refreshing;

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        zIndex: 2,
        minHeight: '100vh',
        overscrollBehaviorY: pullDistance > 0 ? 'contain' : undefined,
      }}
    >
      {visible && (
        <div
          aria-live="polite"
          style={{
            position: 'fixed',
            top: 'calc(14px + var(--sat))',
            left: '50%',
            transform: `translate(-50%, ${Math.max(0, pullDistance - 42)}px)`,
            zIndex: 110,
            pointerEvents: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.45rem 0.8rem',
            borderRadius: 999,
            background: 'var(--bg-1)',
            border: `1px solid ${ready ? 'var(--accent-g)' : 'var(--line-2)'}`,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
            color: ready ? 'var(--accent)' : 'var(--text-mute)',
            fontSize: '0.75rem',
            fontWeight: 600,
            opacity: refreshing ? 1 : Math.min(1, progress * 1.15),
            transition: pullDistance === 0 ? 'opacity 180ms ease, transform 180ms ease' : undefined,
          }}
        >
          {refreshing ? (
            <M3CircularProgress size={15} color="var(--accent)" label="Refreshing" />
          ) : (
            <RefreshCw
              size={14}
              style={{
                transform: `rotate(${Math.round(progress * 270)}deg)`,
                flexShrink: 0,
              }}
            />
          )}
          <span>
            {refreshing
              ? lang === 'bn'
                ? 'রিফ্রেশ হচ্ছে...'
                : 'Refreshing...'
              : ready
                ? lang === 'bn'
                  ? 'ছেড়ে দিন'
                  : 'Release to refresh'
                : lang === 'bn'
                  ? 'রিফ্রেশ করতে টানুন'
                  : 'Pull to refresh'}
          </span>
        </div>
      )}

      <div
        style={{
          transform: pullDistance > 0 ? `translateY(${pullDistance}px)` : undefined,
          transition:
            pullDistance === 0 || refreshing
              ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
              : undefined,
        }}
      >
        {children}
      </div>
    </div>
  );
}
