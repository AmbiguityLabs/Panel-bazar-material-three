import { getSupabaseRuntimeConfig } from '../lib/supabase';

export type PushBackendMode = 'supabase-edge' | 'node' | 'none';

export interface PushPublicConfig {
  fcmReady: boolean;
  fcmProjectId?: string | null;
  webPushReady: boolean;
  vapidPublicKey: string;
  backendMode: PushBackendMode;
}

export interface DeliveryLogItem {
  id: string;
  title: string;
  channel: string;
  targetPath: string;
  audience: string;
  fcmTopicSent: boolean;
  fcmDirectSent: number;
  fcmFailed: number;
  webPushSent: number;
  webPushFailed: number;
  note?: string;
  createdAt: string;
}

export interface AdminPushStatus {
  fcmConfigured: boolean;
  fcmProjectId: string | null;
  webPushConfigured: boolean;
  registeredAndroidCount: number;
  registeredWebPushCount: number;
  uniqueUsersCount: number;
  recentDeliveries: DeliveryLogItem[];
  backendMode?: PushBackendMode;
}

export interface AdminPushPayload {
  title: string;
  message: string;
  channel: 'pb_announcements' | 'pb_orders' | 'pb_urgent';
  targetPath?: string;
  imageUrl?: string;
  copyText?: string;
  copyLabel?: string;
  audience?: 'all' | 'android' | 'web' | 'user';
  targetUserQuery?: string;
}

export interface AdminPushResult {
  fcmConfigured: boolean;
  webPushConfigured: boolean;
  fcmTopicSent: boolean;
  fcmDirectSent: number;
  fcmFailed: number;
  webPushSent: number;
  webPushFailed: number;
  fcmError?: string | null;
  webPushError?: string | null;
  backendMode?: PushBackendMode;
}

let cachedConfig: PushPublicConfig | null = null;

function isStandaloneOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname === 'appassets.androidplatform.net';
}

async function callEdgeFunction<T>(
  action: string,
  accessToken?: string,
  payload?: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const cfg = getSupabaseRuntimeConfig();
  if (!cfg) {
    return { ok: false, status: 0, data: { error: 'Supabase not configured' } as T & { error?: string } };
  }

  const res = await fetch(`${cfg.url}/functions/v1/push-notifications`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: cfg.anonKey,
      Authorization: `Bearer ${accessToken || cfg.anonKey}`,
    },
    body: JSON.stringify({ action, ...(payload || {}) }),
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { ok: res.ok, status: res.status, data };
}

export function resetPushConfigCache(): void {
  cachedConfig = null;
}

export async function fetchPushConfig(forceRefresh = false): Promise<PushPublicConfig> {
  if (cachedConfig && !forceRefresh) return cachedConfig;

  const supaCfg = getSupabaseRuntimeConfig();
  let nodeConfig: PushPublicConfig | null = null;

  if (!isStandaloneOrigin() && typeof fetch !== 'undefined') {
    try {
      const res = await fetch('/api/notifications/config');
      if (res.ok) {
        const json = await res.json();
        nodeConfig = {
          fcmReady: Boolean(json?.fcmReady),
          fcmProjectId: json?.fcmProjectId || null,
          webPushReady: Boolean(json?.webPushReady),
          vapidPublicKey: typeof json?.vapidPublicKey === 'string' ? json.vapidPublicKey : '',
          backendMode: 'node',
        };
        if (nodeConfig.fcmReady) {
          cachedConfig = nodeConfig;
          return nodeConfig;
        }
      }
    } catch {
      // Node backend unavailable
    }
  }

  if (supaCfg) {
    try {
      const edgeRes = await callEdgeFunction<{
        fcmReady?: boolean;
        fcmProjectId?: string | null;
        webPushReady?: boolean;
        vapidPublicKey?: string;
      }>('config');
      if (edgeRes.ok) {
        const edgeConfig: PushPublicConfig = {
          fcmReady: Boolean(edgeRes.data?.fcmReady),
          fcmProjectId: edgeRes.data?.fcmProjectId || null,
          webPushReady: Boolean(edgeRes.data?.webPushReady || nodeConfig?.webPushReady),
          vapidPublicKey:
            typeof edgeRes.data?.vapidPublicKey === 'string' && edgeRes.data.vapidPublicKey
              ? edgeRes.data.vapidPublicKey
              : nodeConfig?.vapidPublicKey || '',
          backendMode: 'supabase-edge',
        };
        cachedConfig = edgeConfig;
        return edgeConfig;
      }
    } catch {
      // Edge function not deployed yet
    }
  }

  if (nodeConfig) {
    cachedConfig = nodeConfig;
    return nodeConfig;
  }

  const empty: PushPublicConfig = {
    fcmReady: false,
    fcmProjectId: null,
    webPushReady: false,
    vapidPublicKey: '',
    backendMode: 'none',
  };
  return empty;
}

export async function registerPushDevice(
  accessToken: string,
  payload:
    | { platform: 'android'; token: string; appVersion?: string }
    | { platform: 'web'; subscription: { endpoint: string; keys: { p256dh: string; auth: string } } }
): Promise<boolean> {
  const config = await fetchPushConfig();

  if (config.backendMode === 'supabase-edge' && payload.platform === 'android') {
    const res = await callEdgeFunction('register-device', accessToken, {
      platform: payload.platform,
      token: payload.token,
      appVersion: payload.appVersion,
    });
    return res.ok;
  }

  if (config.backendMode === 'node' || (!isStandaloneOrigin() && payload.platform === 'web')) {
    const res = await fetch('/api/notifications/register-device', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  }

  // Fallback: try Supabase Edge directly for Android even before config cache warmed up
  if (payload.platform === 'android' && getSupabaseRuntimeConfig()) {
    const res = await callEdgeFunction('register-device', accessToken, {
      platform: payload.platform,
      token: payload.token,
      appVersion: payload.appVersion,
    });
    return res.ok;
  }

  return false;
}

export async function fetchAdminPushStatus(accessToken: string): Promise<AdminPushStatus | null> {
  const config = await fetchPushConfig(true);

  if (config.backendMode === 'supabase-edge') {
    const res = await callEdgeFunction<AdminPushStatus>('admin-status', accessToken);
    if (res.ok) {
      return { ...res.data, backendMode: 'supabase-edge' };
    }
  }

  if (config.backendMode === 'node' || !isStandaloneOrigin()) {
    try {
      const res = await fetch('/api/admin/notification-status', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        const json = (await res.json()) as AdminPushStatus;
        return { ...json, backendMode: 'node' };
      }
    } catch {
      // Ignore node fallback failure
    }
  }

  return null;
}

export async function sendAdminPushNotification(
  accessToken: string,
  payload: AdminPushPayload
): Promise<AdminPushResult> {
  const config = await fetchPushConfig(true);

  if (config.backendMode === 'supabase-edge') {
    const res = await callEdgeFunction<AdminPushResult>('admin-send', accessToken, { ...payload });
    if (!res.ok) {
      throw new Error(res.data?.error || 'Failed to send push via Supabase Edge Function');
    }
    return { ...res.data, backendMode: 'supabase-edge' };
  }

  if (config.backendMode === 'node') {
    const res = await fetch('/api/admin/send-notification', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error || 'Failed to send server push');
    }
    return { ...json, backendMode: 'node' };
  }

  throw new Error(
    getSupabaseRuntimeConfig()
      ? 'Deploy Supabase Edge Function "push-notifications" to send native pushes without a Node.js server.'
      : 'Push backend is not configured.'
  );
}
