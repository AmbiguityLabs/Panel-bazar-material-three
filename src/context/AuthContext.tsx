/**
 * @license SPDX-License-Identifier: Apache-2.0
 * AuthContext — untouched business logic, LUMEN-compatible
 */
import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase, hasRealSupabaseConfig, signInWithGoogleOAuth } from '../lib/supabase';
import { DbUser, SiteSettings } from '../types';

const PENDING_REF_KEY = 'pb_pending_ref';

interface AuthContextType {
  user: (User & Partial<DbUser>) | null;
  dbUser: DbUser | null;
  session: Session | null;
  loading: boolean;
  profileLoading: boolean;
  balance: number;
  siteSettings: SiteSettings;
  refreshBalance: () => Promise<number>;
  fetchSiteSettings: () => Promise<void>;
  updateProfileName: (name: string) => Promise<void>;
  signInWithGoogle: (referrerId?: string | null) => Promise<{ completed: boolean }>;
  isPasswordRecovery: boolean;
  clearPasswordRecovery: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SITE_SETTINGS_CACHE_KEY = 'pb_site_settings_v1';

const DEFAULT_SETTINGS: SiteSettings = {
  site_name: 'Panel Bazaar BD',
  site_logo_url: '',
  primary_color: '#10b981',
  support_phone: '01832538739',
  payout_tutorial: '',
  launcher_icon_style: 'default',
  launcher_icon_url: '',
};

/** Apply primary_color to CSS custom property --accent and derived vars */
function applyAccentColor(hex: string) {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return;
  const root = document.documentElement;
  root.style.setProperty('--accent', hex);
  // Derive rgba variants
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  root.style.setProperty('--accent-s', `rgba(${r},${g},${b},0.12)`);
  root.style.setProperty('--accent-g', `rgba(${r},${g},${b},0.45)`);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  root.style.setProperty('--btn-accent-fg', luminance > 0.65 ? '#0A0B0E' : '#ffffff');
}

function readCachedSiteSettings(): SiteSettings {
  try {
    const raw = localStorage.getItem(SITE_SETTINGS_CACHE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_SETTINGS;
    return {
      ...DEFAULT_SETTINGS,
      site_name: parsed.site_name || DEFAULT_SETTINGS.site_name,
      site_logo_url: parsed.site_logo_url || '',
      primary_color: parsed.primary_color || DEFAULT_SETTINGS.primary_color,
      support_phone: parsed.support_phone || DEFAULT_SETTINGS.support_phone,
      payout_tutorial: parsed.payout_tutorial || '',
      launcher_icon_style: parsed.launcher_icon_style || 'default',
      launcher_icon_url: parsed.launcher_icon_url || '',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function writeCachedSiteSettings(settings: SiteSettings) {
  try {
    const cacheable: SiteSettings = {
      site_name: settings.site_name,
      site_logo_url:
        settings.site_logo_url && settings.site_logo_url.length < 150_000
          ? settings.site_logo_url
          : '',
      primary_color: settings.primary_color,
      support_phone: settings.support_phone,
      payout_tutorial: settings.payout_tutorial,
      launcher_icon_style: settings.launcher_icon_style,
      launcher_icon_url:
        settings.launcher_icon_url && settings.launcher_icon_url.length < 150_000
          ? settings.launcher_icon_url
          : '',
    };
    localStorage.setItem(SITE_SETTINGS_CACHE_KEY, JSON.stringify(cacheable));
  } catch {
    // Ignore storage quota errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<(User & Partial<DbUser>) | null>(null);
  const [dbUser, setDbUser] = useState<DbUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(true);
  const [balance, setBalance] = useState(0);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => {
    const cached = readCachedSiteSettings();
    applyAccentColor(cached.primary_color);
    return cached;
  });
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const clearPasswordRecovery = useCallback(() => setIsPasswordRecovery(false), []);

  const parseAppUpdateConfig = (raw: unknown) => {
    if (!raw) return null;
    try {
      const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!obj || typeof obj !== 'object') return null;
      const versionCode = Number((obj as any).versionCode) || 0;
      const minVersionCode = Number((obj as any).minVersionCode) || 0;
      const rawUrl = String((obj as any).apkUrl || '').trim();
      const apkUrl = rawUrl.startsWith('https://') ? rawUrl : '';
      const forceUpdate = Boolean((obj as any).forceUpdate);
      const parsed = {
        versionCode,
        versionName: String((obj as any).versionName || (versionCode > 0 ? `1.0.${versionCode}` : '')).trim(),
        apkUrl,
        changelog: String((obj as any).changelog || '').trim(),
        forceUpdate,
        minVersionCode,
      };
      try {
        window.AndroidBridge?.syncRemoteUpdateConfig?.(
          parsed.versionCode,
          parsed.versionName,
          parsed.apkUrl,
          parsed.changelog,
          forceUpdate,
          minVersionCode
        );
      } catch {}
      if (versionCode <= 0 && !apkUrl && !forceUpdate && minVersionCode <= 0) return null;
      return parsed;
    } catch {
      return null;
    }
  };

  const fetchSiteSettings = useCallback(async () => {
    try {
      // Try key-value format first
      const { data, error } = await supabase.from('site_settings').select('key, value');
      if (!error && data && data.length > 0 && data[0].key) {
        const settings: Partial<SiteSettings> = {};
        data.forEach((row: any) => {
          if (row.key === 'site_name') settings.site_name = row.value;
          if (row.key === 'site_logo_url') settings.site_logo_url = row.value;
          if (row.key === 'primary_color') settings.primary_color = row.value;
          if (row.key === 'support_phone') settings.support_phone = row.value;
          if (row.key === 'payout_tutorial') settings.payout_tutorial = row.value;
          if (row.key === 'launcher_icon_style') settings.launcher_icon_style = row.value;
          if (row.key === 'launcher_icon_url') settings.launcher_icon_url = row.value;
          if (row.key === 'app_update_config') settings.app_update = parseAppUpdateConfig(row.value);
        });
        const merged: SiteSettings = {
          site_name: settings.site_name || DEFAULT_SETTINGS.site_name,
          site_logo_url: settings.site_logo_url || DEFAULT_SETTINGS.site_logo_url,
          primary_color: settings.primary_color || DEFAULT_SETTINGS.primary_color,
          support_phone: settings.support_phone || DEFAULT_SETTINGS.support_phone,
          payout_tutorial: settings.payout_tutorial || '',
          launcher_icon_style: settings.launcher_icon_style || 'default',
          launcher_icon_url: settings.launcher_icon_url || '',
          app_update: settings.app_update || null,
        };
        setSiteSettings(merged);
        writeCachedSiteSettings(merged);
        applyAccentColor(merged.primary_color);
        try {
          window.AndroidBridge?.setLauncherIconStyle?.(merged.launcher_icon_style || 'default');
        } catch {}
        return;
      }
      // Try row format (id=1)
      const { data: row } = await supabase.from('site_settings').select('*').eq('id', 1).single();
      if (row) {
        const merged: SiteSettings = {
          site_name: row.site_name || DEFAULT_SETTINGS.site_name,
          site_logo_url: row.site_logo_url || DEFAULT_SETTINGS.site_logo_url,
          primary_color: row.primary_color || DEFAULT_SETTINGS.primary_color,
          support_phone: row.support_phone || DEFAULT_SETTINGS.support_phone,
          payout_tutorial: row.payout_tutorial || '',
          launcher_icon_style: row.launcher_icon_style || 'default',
          launcher_icon_url: row.launcher_icon_url || '',
          app_update: parseAppUpdateConfig(row.app_update_config),
        };
        setSiteSettings(merged);
        writeCachedSiteSettings(merged);
        applyAccentColor(merged.primary_color);
        try {
          window.AndroidBridge?.setLauncherIconStyle?.(merged.launcher_icon_style || 'default');
        } catch {}
      }
    } catch (e) { console.warn('Failed to load site settings:', e); }
  }, []);

  const fetchDbUser = useCallback(async (authUser: User) => {
    setProfileLoading(true);
    const meta = (authUser.user_metadata || {}) as Record<string, any>;
    const fallbackName =
      String(meta.display_name || meta.full_name || meta.name || '').trim() ||
      authUser.email?.split('@')[0] ||
      'User';

    const syncUserWithProfile = (profile: DbUser) => {
      setDbUser(profile);
      setBalance(Number(profile.balance) || 0);
      setUser((prev) =>
        prev
          ? {
              ...prev,
              display_name: profile.display_name || fallbackName,
              role: profile.role,
              balance: profile.balance,
              referrer_id: profile.referrer_id,
            }
          : prev
      );
    };

    try {
      const { data, error } = await supabase.from('users').select('*').eq('id', authUser.id).single();
      if (data) {
        const profile = data as DbUser;
        if (!profile.display_name && fallbackName) {
          await supabase.from('users').update({ display_name: fallbackName }).eq('id', authUser.id);
          profile.display_name = fallbackName;
        }
        syncUserWithProfile(profile);
        try { sessionStorage.removeItem(PENDING_REF_KEY); } catch {}
        return;
      }

      if (error) {
        let pendingRef: string | null = null;
        try {
          pendingRef = sessionStorage.getItem(PENDING_REF_KEY);
          sessionStorage.removeItem(PENDING_REF_KEY);
        } catch {}

        const profilePayload: Record<string, any> = {
          id: authUser.id,
          email: authUser.email || '',
          display_name: fallbackName,
        };
        if (pendingRef && pendingRef !== authUser.id) {
          profilePayload.referrer_id = pendingRef;
        }

        const { data: created, error: insertErr } = await supabase
          .from('users')
          .upsert([profilePayload], { onConflict: 'id' })
          .select('*')
          .single();

        if (!insertErr && created) {
          syncUserWithProfile(created as DbUser);
          return;
        }

        // Retry select in case a database trigger created the row concurrently
        const { data: retried } = await supabase.from('users').select('*').eq('id', authUser.id).single();
        if (retried) {
          syncUserWithProfile(retried as DbUser);
        }
      }
    } catch (e) { console.warn('Failed to load user profile:', e); }
    finally { setProfileLoading(false); }
  }, []);

  const refreshBalance = useCallback(async (): Promise<number> => {
    if (!user) return 0;
    try {
      const { data, error } = await supabase.from('users').select('balance').eq('id', user.id).single();
      if (error) throw error;
      const fresh = Number(data?.balance) || 0;
      setBalance(fresh);
      return fresh;
    } catch { return balance; }
  }, [user, balance]);

  const updateProfileName = useCallback(async (name: string) => {
    if (!user) return;
    const { error } = await supabase.from('users').update({ display_name: name }).eq('id', user.id);
    if (error) throw error;
    setUser(prev => prev ? { ...prev, display_name: name } : prev);
    setDbUser(prev => prev ? { ...prev, display_name: name } : prev);
  }, [user]);

  const signInWithGoogle = useCallback(async (referrerId?: string | null) => {
    if (referrerId) {
      try {
        sessionStorage.setItem(PENDING_REF_KEY, referrerId);
      } catch {}
    }
    try {
      return await signInWithGoogleOAuth();
    } catch (err) {
      if (referrerId) {
        try { sessionStorage.removeItem(PENDING_REF_KEY); } catch {}
      }
      throw err;
    }
  }, []);

  useEffect(() => {
    fetchSiteSettings();

    const initSession = async () => {
      try {
        const isPopupCallback =
          typeof window !== 'undefined' &&
          Boolean(window.opener && window.opener !== window) &&
          window.location.pathname === '/auth/callback';
        const searchParams = new URLSearchParams(window.location.search);
        const code = searchParams.get('code');
        if (!isPopupCallback && hasRealSupabaseConfig && code) {
          const { data: existing } = await supabase.auth.getSession();
          if (!existing.session) {
            await supabase.auth.exchangeCodeForSession(code).catch((err) => {
              console.warn('PKCE code exchange warning:', err);
            });
          }
          searchParams.delete('code');
          searchParams.delete('state');
          const nextSearch = searchParams.toString();
          window.history.replaceState({}, '', window.location.pathname + (nextSearch ? `?${nextSearch}` : ''));
        } else if (!isPopupCallback && window.location.hash.includes('access_token=')) {
          window.history.replaceState({}, '', window.location.pathname + window.location.search);
        }
      } catch {}

      const { data: { session } } = await supabase.auth.getSession();
      setSession(session);
      if (session?.user) {
        setUser(session.user as User & Partial<DbUser>);
        await fetchDbUser(session.user);
      } else {
        setProfileLoading(false);
      }
      setLoading(false);
    };

    initSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      setSession(session);
      if (session?.user) {
        const meta = (session.user.user_metadata || {}) as Record<string, any>;
        const metaName = String(meta.display_name || meta.full_name || meta.name || '').trim();
        setUser({
          ...(session.user as User & Partial<DbUser>),
          display_name: metaName || session.user.email?.split('@')[0] || '',
        });
        fetchDbUser(session.user);
      } else {
        setUser(null);
        setDbUser(null);
        setBalance(0);
        setProfileLoading(false);
      }
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, [fetchSiteSettings, fetchDbUser]);

  return (
    <AuthContext.Provider value={{ user, dbUser, session, loading, profileLoading, balance, siteSettings, refreshBalance, fetchSiteSettings, updateProfileName, signInWithGoogle, isPasswordRecovery, clearPasswordRecovery }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
