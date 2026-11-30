// Supabase Edge Function: push-notifications
// Zero external package imports — runs directly on Deno / Supabase Edge Runtime.
// Required Supabase Secret: FCM_SERVICE_ACCOUNT_JSON (full Firebase Service Account JSON or Base64)

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

interface FcmCredentials {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

interface PushDeviceRow {
  id: string;
  user_id: string;
  user_email: string;
  platform: 'android' | 'web';
  token: string | null;
  app_version: string | null;
  updated_at: string;
}

interface DeliveryLogRow {
  id: string;
  title: string;
  channel: string;
  target_path: string;
  audience: string;
  fcm_topic_sent: boolean;
  fcm_direct_sent: number;
  fcm_failed: number;
  web_push_sent: number;
  web_push_failed: number;
  note?: string | null;
  created_at: string;
}

let cachedFcmToken: { accessToken: string; expiresAtMs: number; cacheKey: string } | null = null;

function isAllowedOrigin(origin: string): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = (req.headers.get('origin') || '').trim();
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };
  if (isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function jsonResponse(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...buildCorsHeaders(req),
    },
  });
}

function getSupabaseEnv(): { url: string; serviceRoleKey: string } {
  const url = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  if (!url || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Edge runtime');
  }
  return { url, serviceRoleKey };
}

function parseServiceAccountJson(raw: string): Partial<{
  project_id: string;
  client_email: string;
  private_key: string;
}> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidates = [trimmed];
  if (!trimmed.startsWith('{')) {
    try {
      const bin = atob(trimmed);
      candidates.push(bin);
    } catch {
      // Ignore invalid base64
    }
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    } catch {
      // Try next
    }
  }
  return null;
}

function getFcmCredentials(): FcmCredentials | null {
  const rawJson =
    Deno.env.get('FCM_SERVICE_ACCOUNT_JSON') ||
    Deno.env.get('GOOGLE_APPLICATION_CREDENTIALS_JSON') ||
    '';

  if (rawJson.trim()) {
    const parsed = parseServiceAccountJson(rawJson);
    const projectId = String(parsed?.project_id || Deno.env.get('FCM_PROJECT_ID') || '').trim();
    const clientEmail = String(parsed?.client_email || Deno.env.get('FCM_CLIENT_EMAIL') || '').trim();
    const privateKey = String(parsed?.private_key || Deno.env.get('FCM_PRIVATE_KEY') || '')
      .replace(/\\n/g, '\n')
      .trim();
    if (projectId && clientEmail && privateKey.includes('BEGIN PRIVATE KEY')) {
      return { projectId, clientEmail, privateKey };
    }
  }

  const projectId = (Deno.env.get('FCM_PROJECT_ID') || '').trim();
  const clientEmail = (Deno.env.get('FCM_CLIENT_EMAIL') || '').trim();
  const privateKey = (Deno.env.get('FCM_PRIVATE_KEY') || '').replace(/\\n/g, '\n').trim();
  if (projectId && clientEmail && privateKey.includes('BEGIN PRIVATE KEY')) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlEncodeString(input: string): string {
  return base64UrlEncodeBytes(new TextEncoder().encode(input));
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getFcmAccessToken(creds: FcmCredentials): Promise<string> {
  const cacheKey = `${creds.projectId}:${creds.clientEmail}`;
  if (
    cachedFcmToken &&
    cachedFcmToken.cacheKey === cacheKey &&
    Date.now() < cachedFcmToken.expiresAtMs - 60_000
  ) {
    return cachedFcmToken.accessToken;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncodeString(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncodeString(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const unsigned = `${header}.${payload}`;

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(creds.privateKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signatureBuf = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(unsigned)
  );
  const assertion = `${unsigned}.${base64UrlEncodeBytes(new Uint8Array(signatureBuf))}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };

  if (!res.ok || !json.access_token) {
    throw new Error(
      json.error_description || json.error || `OAuth token request failed (${res.status})`
    );
  }

  cachedFcmToken = {
    accessToken: json.access_token,
    expiresAtMs: Date.now() + (Number(json.expires_in) || 3600) * 1000,
    cacheKey,
  };
  return json.access_token;
}

function isDisallowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }
  const match172 = host.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function sanitizeTargetPath(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str || !str.startsWith('/') || str.startsWith('//') || str.includes('..')) {
    return '/';
  }
  if (/[\r\n\t\0]/.test(str)) return '/';
  return str.slice(0, 200);
}

function normalizeChannel(raw: unknown): 'pb_announcements' | 'pb_orders' | 'pb_urgent' {
  if (raw === 'pb_orders' || raw === 'warning') return 'pb_orders';
  if (raw === 'pb_urgent' || raw === 'emergency') return 'pb_urgent';
  return 'pb_announcements';
}

function sanitizeImageUrl(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str) return '';
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== 'https:') return '';
    if (isDisallowedHost(parsed.hostname)) return '';
    return parsed.toString().slice(0, 1000);
  } catch {
    return '';
  }
}

async function authenticateUser(req: Request): Promise<{ id: string; email: string } | null> {
  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const { url, serviceRoleKey } = getSupabaseEnv();
  const res = await fetch(`${url}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) return null;
  const user = (await res.json().catch(() => null)) as { id?: string; email?: string } | null;
  if (!user?.id) return null;
  return { id: user.id, email: user.email || '' };
}

async function isAdminUser(userId: string): Promise<boolean> {
  const { url, serviceRoleKey } = getSupabaseEnv();
  const res = await fetch(
    `${url}/rest/v1/users?id=eq.${encodeURIComponent(userId)}&select=role&limit=1`,
    {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
    }
  );
  if (!res.ok) return false;
  const rows = (await res.json().catch(() => [])) as Array<{ role?: string }>;
  return Array.isArray(rows) && rows[0]?.role === 'admin';
}

async function restFetch<T>(pathWithQuery: string, init?: RequestInit): Promise<T> {
  const { url, serviceRoleKey } = getSupabaseEnv();
  const headers = new Headers(init?.headers || {});
  headers.set('apikey', serviceRoleKey);
  headers.set('Authorization', `Bearer ${serviceRoleKey}`);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${url}/rest/v1/${pathWithQuery}`, {
    ...init,
    headers,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Supabase REST error (${res.status}): ${text.slice(0, 200)}`);
  }
  if (res.status === 204) return [] as unknown as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : []) as T;
}

async function sendSingleFcmMessage(
  creds: FcmCredentials,
  accessToken: string,
  target: { topic: string } | { token: string },
  dataPayload: Record<string, string>
): Promise<{ ok: boolean; unregistered?: boolean; error?: string }> {
  const message: Record<string, unknown> = {
    ...target,
    data: dataPayload,
    android: {
      priority: 'HIGH',
      ttl: '86400s',
    },
  };

  const res = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(creds.projectId)}/messages:send`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message }),
    }
  );

  if (res.ok) return { ok: true };

  const errJson = (await res.json().catch(() => ({}))) as {
    error?: {
      status?: string;
      message?: string;
      details?: Array<{ errorCode?: string }>;
    };
  };
  const errorCode = errJson.error?.details?.[0]?.errorCode || errJson.error?.status || '';
  const unregistered =
    res.status === 404 || errorCode === 'UNREGISTERED' || errorCode === 'INVALID_ARGUMENT';
  return {
    ok: false,
    unregistered,
    error: errJson.error?.message || `FCM HTTP ${res.status}`,
  };
}

function mapLogEntry(row: DeliveryLogRow) {
  return {
    id: row.id,
    title: row.title,
    channel: row.channel,
    targetPath: row.target_path,
    audience: row.audience,
    fcmTopicSent: row.fcm_topic_sent,
    fcmDirectSent: row.fcm_direct_sent,
    fcmFailed: row.fcm_failed,
    webPushSent: row.web_push_sent,
    webPushFailed: row.web_push_failed,
    note: row.note || undefined,
    createdAt: row.created_at,
  };
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req) });
  }

  try {
    let body: Record<string, unknown> = {};
    if (req.method === 'POST') {
      body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    }
    const action = req.method === 'GET' ? 'config' : String(body.action || 'config').trim();

    if (action === 'config') {
      const creds = getFcmCredentials();
      return jsonResponse(req, 200, {
        fcmReady: Boolean(creds),
        fcmProjectId: creds?.projectId || null,
        webPushReady: false,
        webPushPersistent: false,
        vapidPublicKey: '',
        backendMode: 'supabase-edge',
      });
    }

    const authUser = await authenticateUser(req);
    if (!authUser) {
      return jsonResponse(req, 401, { error: 'Authentication required' });
    }

    if (action === 'register-device') {
      const platform = String(body.platform || '').trim();
      if (platform !== 'android') {
        return jsonResponse(req, 400, { error: 'Unsupported push platform in serverless mode' });
      }
      const token = typeof body.token === 'string' ? body.token.trim() : '';
      if (!token || token.length > 4096 || /\s/.test(token)) {
        return jsonResponse(req, 400, { error: 'Invalid FCM token format' });
      }
      const appVersion =
        typeof body.appVersion === 'string' ? body.appVersion.trim().slice(0, 40) : null;

      await restFetch('push_devices?on_conflict=token', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify([
          {
            user_id: authUser.id,
            user_email: authUser.email,
            platform: 'android',
            token,
            app_version: appVersion,
            updated_at: new Date().toISOString(),
          },
        ]),
      });

      const androidDevices = await restFetch<Array<{ id: string }>>(
        'push_devices?platform=eq.android&select=id'
      );
      return jsonResponse(req, 200, {
        ok: true,
        totalAndroidDevices: androidDevices.length,
      });
    }

    if (action === 'unregister-device') {
      const token = typeof body.token === 'string' ? body.token.trim() : '';
      if (token) {
        await restFetch(
          `push_devices?user_id=eq.${encodeURIComponent(authUser.id)}&token=eq.${encodeURIComponent(token)}`,
          { method: 'DELETE' }
        );
      }
      return jsonResponse(req, 200, { ok: true });
    }

    if (action === 'admin-status' || action === 'admin-send') {
      const isAdmin = await isAdminUser(authUser.id);
      if (!isAdmin) {
        return jsonResponse(req, 403, { error: 'Admin access required' });
      }

      if (action === 'admin-status') {
        const creds = getFcmCredentials();
        const [devices, logs] = await Promise.all([
          restFetch<PushDeviceRow[]>('push_devices?select=id,user_id,platform'),
          restFetch<DeliveryLogRow[]>(
            'push_delivery_logs?select=*&order=created_at.desc&limit=10'
          ),
        ]);
        const androidCount = devices.filter((d) => d.platform === 'android').length;
        const webCount = devices.filter((d) => d.platform === 'web').length;
        const uniqueUsers = new Set(devices.map((d) => d.user_id));

        return jsonResponse(req, 200, {
          fcmConfigured: Boolean(creds),
          fcmProjectId: creds?.projectId || null,
          webPushConfigured: false,
          webPushPersistent: false,
          registeredAndroidCount: androidCount,
          registeredWebPushCount: webCount,
          uniqueUsersCount: uniqueUsers.size,
          recentDeliveries: logs.map(mapLogEntry),
          backendMode: 'supabase-edge',
        });
      }

      // action === 'admin-send'
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
      const rawBody =
        typeof body.message === 'string'
          ? body.message
          : typeof body.body === 'string'
            ? body.body
            : '';
      const messageBody = rawBody.trim().slice(0, 1000);
      if (!title || !messageBody) {
        return jsonResponse(req, 400, {
          error: 'Notification title and message body are required',
        });
      }

      const channel = normalizeChannel(body.channel);
      const targetPath = sanitizeTargetPath(body.targetPath);
      const imageUrl = sanitizeImageUrl(body.imageUrl);
      const copyText = typeof body.copyText === 'string' ? body.copyText.trim().slice(0, 300) : '';
      const copyLabel = typeof body.copyLabel === 'string' ? body.copyLabel.trim().slice(0, 40) : '';
      const actionLabel =
        typeof body.actionLabel === 'string' ? body.actionLabel.trim().slice(0, 40) : '';
      const rawAudience = String(body.audience || 'all');
      const audience =
        rawAudience === 'android' || rawAudience === 'web' || rawAudience === 'user'
          ? rawAudience
          : 'all';
      const targetQuery =
        typeof body.targetUserQuery === 'string'
          ? body.targetUserQuery.trim().toLowerCase()
          : '';

      const creds = getFcmCredentials();
      const androidDevices = await restFetch<PushDeviceRow[]>(
        'push_devices?platform=eq.android&select=id,user_id,user_email,platform,token'
      );

      let fcmTopicSent = false;
      let fcmDirectSent = 0;
      let fcmFailed = 0;
      let fcmError: string | null = null;

      const shouldSendAndroid =
        audience === 'all' || audience === 'android' || audience === 'user';

      if (shouldSendAndroid && creds) {
        try {
          const accessToken = await getFcmAccessToken(creds);
          const dataPayload: Record<string, string> = {
            title,
            body: messageBody,
            channel,
            path: targetPath,
          };
          if (imageUrl) dataPayload.image = imageUrl;
          if (copyText) dataPayload.copy_text = copyText;
          if (copyLabel) dataPayload.copy_label = copyLabel;
          if (actionLabel) dataPayload.action_label = actionLabel;

          if (audience === 'user') {
            const matching = androidDevices.filter(
              (d) =>
                d.token &&
                (d.user_id.toLowerCase() === targetQuery ||
                  d.user_email.toLowerCase() === targetQuery)
            );
            const invalidTokens: string[] = [];
            for (const device of matching) {
              if (!device.token) continue;
              const result = await sendSingleFcmMessage(
                creds,
                accessToken,
                { token: device.token },
                dataPayload
              );
              if (result.ok) {
                fcmDirectSent++;
              } else {
                fcmFailed++;
                fcmError = result.error || fcmError;
                if (result.unregistered) invalidTokens.push(device.token);
              }
            }
            for (const badToken of invalidTokens) {
              await restFetch(`push_devices?token=eq.${encodeURIComponent(badToken)}`, {
                method: 'DELETE',
              }).catch(() => {});
            }
          } else {
            const topicRes = await sendSingleFcmMessage(
              creds,
              accessToken,
              { topic: 'all_users' },
              dataPayload
            );
            if (topicRes.ok) {
              fcmTopicSent = true;
            } else {
              fcmError = topicRes.error || 'Topic broadcast failed';
              const invalidTokens: string[] = [];
              for (const device of androidDevices) {
                if (!device.token) continue;
                const directRes = await sendSingleFcmMessage(
                  creds,
                  accessToken,
                  { token: device.token },
                  dataPayload
                );
                if (directRes.ok) {
                  fcmDirectSent++;
                } else {
                  fcmFailed++;
                  if (directRes.unregistered) invalidTokens.push(device.token);
                }
              }
              for (const badToken of invalidTokens) {
                await restFetch(`push_devices?token=eq.${encodeURIComponent(badToken)}`, {
                  method: 'DELETE',
                }).catch(() => {});
              }
            }
          }
        } catch (err) {
          fcmError = err instanceof Error ? err.message : 'FCM delivery error';
        }
      }

      const insertedLogs = await restFetch<DeliveryLogRow[]>('push_delivery_logs', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify([
          {
            title,
            channel,
            target_path: targetPath,
            audience,
            fcm_topic_sent: fcmTopicSent,
            fcm_direct_sent: fcmDirectSent,
            fcm_failed: fcmFailed,
            web_push_sent: 0,
            web_push_failed: 0,
            note: fcmError,
          },
        ]),
      });

      const logRow = insertedLogs[0] || {
        id: crypto.randomUUID(),
        title,
        channel,
        target_path: targetPath,
        audience,
        fcm_topic_sent: fcmTopicSent,
        fcm_direct_sent: fcmDirectSent,
        fcm_failed: fcmFailed,
        web_push_sent: 0,
        web_push_failed: 0,
        note: fcmError,
        created_at: new Date().toISOString(),
      };

      return jsonResponse(req, 200, {
        fcmConfigured: Boolean(creds),
        webPushConfigured: false,
        fcmTopicSent,
        fcmDirectSent,
        fcmFailed,
        webPushSent: 0,
        webPushFailed: 0,
        fcmError,
        webPushError: null,
        deliveryLog: mapLogEntry(logRow),
        backendMode: 'supabase-edge',
      });
    }

    return jsonResponse(req, 400, { error: 'Unsupported push action' });
  } catch (err) {
    return jsonResponse(req, 500, {
      error: err instanceof Error ? err.message : 'Push notification service error',
    });
  }
});
