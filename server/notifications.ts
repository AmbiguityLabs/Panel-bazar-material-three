import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type webpushTypes from 'web-push';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof webpushTypes;

export type NotificationChannelId = 'pb_announcements' | 'pb_orders' | 'pb_urgent';
export type NotificationAudience = 'all' | 'android' | 'web' | 'user';

export interface StoredAndroidDevice {
  id: string;
  userId: string;
  userEmail: string;
  token: string;
  appVersion?: string;
  updatedAt: string;
}

export interface StoredWebPushDevice {
  id: string;
  userId: string;
  userEmail: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  updatedAt: string;
}

export interface DeliveryLogEntry {
  id: string;
  title: string;
  channel: NotificationChannelId;
  targetPath: string;
  audience: NotificationAudience;
  fcmTopicSent: boolean;
  fcmDirectSent: number;
  fcmFailed: number;
  webPushSent: number;
  webPushFailed: number;
  note?: string;
  createdAt: string;
}

interface NotificationDeviceStore {
  androidTokens: StoredAndroidDevice[];
  webPushSubscriptions: StoredWebPushDevice[];
  deliveryLogs: DeliveryLogEntry[];
}

interface FcmCredentials {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'notification-devices.json');
const VAPID_CACHE_PATH = path.resolve(DATA_DIR, 'vapid-keys.json');
const MAX_LOGS = 25;

let cachedFcmToken: { accessToken: string; expiresAtMs: number; cacheKey: string } | null = null;
let vapidInitializedKey = '';
let ephemeralVapidKeys: { publicKey: string; privateKey: string } | null = null;

function emptyStore(): NotificationDeviceStore {
  return {
    androidTokens: [],
    webPushSubscriptions: [],
    deliveryLogs: [],
  };
}

function assertStorePathSafe(): void {
  if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid notification store path');
  }
}

async function readStore(): Promise<NotificationDeviceStore> {
  assertStorePathSafe();
  try {
    const raw = await fs.promises.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<NotificationDeviceStore>;
    return {
      androidTokens: Array.isArray(parsed.androidTokens) ? parsed.androidTokens : [],
      webPushSubscriptions: Array.isArray(parsed.webPushSubscriptions)
        ? parsed.webPushSubscriptions
        : [],
      deliveryLogs: Array.isArray(parsed.deliveryLogs) ? parsed.deliveryLogs : [],
    };
  } catch {
    return emptyStore();
  }
}

async function writeStore(store: NotificationDeviceStore): Promise<void> {
  assertStorePathSafe();
  await fs.promises.mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  const trimmed: NotificationDeviceStore = {
    androidTokens: store.androidTokens.slice(-5000),
    webPushSubscriptions: store.webPushSubscriptions.slice(-5000),
    deliveryLogs: store.deliveryLogs.slice(0, MAX_LOGS),
  };
  await fs.promises.writeFile(STORE_PATH, JSON.stringify(trimmed, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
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
      candidates.push(Buffer.from(trimmed, 'base64').toString('utf8'));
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

export function getFcmCredentials(): FcmCredentials | null {
  const rawJson =
    process.env.FCM_SERVICE_ACCOUNT_JSON ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON ||
    '';

  if (rawJson.trim()) {
    const parsed = parseServiceAccountJson(rawJson);
    const projectId = String(parsed?.project_id || process.env.FCM_PROJECT_ID || '').trim();
    const clientEmail = String(parsed?.client_email || process.env.FCM_CLIENT_EMAIL || '').trim();
    const privateKey = String(parsed?.private_key || process.env.FCM_PRIVATE_KEY || '')
      .replace(/\\n/g, '\n')
      .trim();
    if (projectId && clientEmail && privateKey.includes('BEGIN PRIVATE KEY')) {
      return { projectId, clientEmail, privateKey };
    }
  }

  const projectId = (process.env.FCM_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FCM_CLIENT_EMAIL || '').trim();
  const privateKey = (process.env.FCM_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();

  if (projectId && clientEmail && privateKey.includes('BEGIN PRIVATE KEY')) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

function loadOrCreateLocalVapidKeys(): { publicKey: string; privateKey: string } {
  if (ephemeralVapidKeys) return ephemeralVapidKeys;
  try {
    if (VAPID_CACHE_PATH.startsWith(DATA_DIR + path.sep) && fs.existsSync(VAPID_CACHE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_CACHE_PATH, 'utf8')) as {
        publicKey?: string;
        privateKey?: string;
      };
      if (parsed.publicKey && parsed.privateKey) {
        ephemeralVapidKeys = { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
        return ephemeralVapidKeys;
      }
    }
  } catch {
    // Ignore cache read error and regenerate
  }

  const generated = webpush.generateVAPIDKeys();
  ephemeralVapidKeys = generated;
  try {
    if (VAPID_CACHE_PATH.startsWith(DATA_DIR + path.sep)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
      fs.writeFileSync(VAPID_CACHE_PATH, JSON.stringify(generated, null, 2), {
        encoding: 'utf8',
        mode: 0o600,
      });
    }
  } catch {
    // Ignore write failures on read-only filesystems
  }
  return generated;
}

export function getVapidConfig(): {
  configured: boolean;
  persistent: boolean;
  publicKey: string;
  subject: string;
} {
  const envPublicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:support@panelbazaar.local').trim();

  let publicKey = envPublicKey;
  let privateKey = envPrivateKey;
  const fromEnv = Boolean(envPublicKey && envPrivateKey);

  if (!fromEnv) {
    const localPair = loadOrCreateLocalVapidKeys();
    publicKey = localPair.publicKey;
    privateKey = localPair.privateKey;
  }

  const cacheKey = `${subject}|${publicKey}|${privateKey}`;
  if (vapidInitializedKey !== cacheKey) {
    try {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      vapidInitializedKey = cacheKey;
    } catch (err) {
      console.error('Invalid VAPID configuration:', err);
      return { configured: false, persistent: false, publicKey: '', subject };
    }
  }

  return { configured: true, persistent: true, publicKey, subject };
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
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
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = base64UrlEncode(signer.sign(creds.privateKey));
  const assertion = `${unsigned}.${signature}`;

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
  if (/^127\./.test(host)) return true;
  if (/^10\./.test(host)) return true;
  if (/^192\.168\./.test(host)) return true;
  if (/^169\.254\./.test(host)) return true;
  const match172 = host.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function sanitizeTargetPath(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str || !str.startsWith('/') || str.startsWith('//') || str.includes('..')) {
    return '/';
  }
  if (/[\r\n\t\0]/.test(str)) return '/';
  return str.slice(0, 200);
}

export function normalizeNotificationChannel(raw: unknown): NotificationChannelId {
  if (raw === 'pb_orders' || raw === 'warning') return 'pb_orders';
  if (raw === 'pb_urgent' || raw === 'emergency') return 'pb_urgent';
  return 'pb_announcements';
}

export function sanitizeNotificationImageUrl(raw: unknown, requestOrigin?: string): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str) return '';

  if (str.startsWith('/api/media/') && !str.includes('..')) {
    const appBase = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    const candidateOrigin = appBase.startsWith('https://')
      ? appBase
      : requestOrigin && requestOrigin.startsWith('https://')
        ? requestOrigin.replace(/\/+$/, '')
        : '';
    return candidateOrigin ? `${candidateOrigin}${str}` : str;
  }

  try {
    const parsed = new URL(str);
    if (parsed.protocol !== 'https:') return '';
    if (isDisallowedHost(parsed.hostname)) return '';
    return parsed.toString().slice(0, 1000);
  } catch {
    return '';
  }
}

export function isValidPushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1500) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (isDisallowedHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function registerAndroidDevice(params: {
  userId: string;
  userEmail: string;
  token: string;
  appVersion?: string;
}): Promise<{ totalAndroidDevices: number }> {
  const token = params.token.trim();
  if (!token || token.length > 4096 || /\s/.test(token)) {
    throw new Error('Invalid FCM token format');
  }

  const store = await readStore();
  const now = new Date().toISOString();
  const existingIdx = store.androidTokens.findIndex((item) => item.token === token);
  const entry: StoredAndroidDevice = {
    id: existingIdx >= 0 ? store.androidTokens[existingIdx].id : crypto.randomUUID(),
    userId: params.userId,
    userEmail: params.userEmail,
    token,
    appVersion: params.appVersion?.trim().slice(0, 40) || undefined,
    updatedAt: now,
  };

  if (existingIdx >= 0) {
    store.androidTokens[existingIdx] = entry;
  } else {
    store.androidTokens.push(entry);
  }

  await writeStore(store);
  return { totalAndroidDevices: store.androidTokens.length };
}

export async function registerWebPushDevice(params: {
  userId: string;
  userEmail: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
}): Promise<{ totalWebPushDevices: number }> {
  if (!isValidPushEndpoint(params.endpoint)) {
    throw new Error('Invalid Web Push endpoint URL');
  }
  const p256dh = params.keys?.p256dh?.trim() || '';
  const auth = params.keys?.auth?.trim() || '';
  if (!p256dh || !auth || p256dh.length > 512 || auth.length > 512) {
    throw new Error('Invalid Web Push subscription keys');
  }

  const store = await readStore();
  const now = new Date().toISOString();
  const existingIdx = store.webPushSubscriptions.findIndex(
    (item) => item.endpoint === params.endpoint
  );
  const entry: StoredWebPushDevice = {
    id: existingIdx >= 0 ? store.webPushSubscriptions[existingIdx].id : crypto.randomUUID(),
    userId: params.userId,
    userEmail: params.userEmail,
    endpoint: params.endpoint,
    keys: { p256dh, auth },
    updatedAt: now,
  };

  if (existingIdx >= 0) {
    store.webPushSubscriptions[existingIdx] = entry;
  } else {
    store.webPushSubscriptions.push(entry);
  }

  await writeStore(store);
  return { totalWebPushDevices: store.webPushSubscriptions.length };
}

export async function unregisterUserDevice(params: {
  userId: string;
  token?: string;
  endpoint?: string;
}): Promise<void> {
  const store = await readStore();
  let changed = false;

  if (params.token) {
    const before = store.androidTokens.length;
    store.androidTokens = store.androidTokens.filter(
      (item) => !(item.userId === params.userId && item.token === params.token)
    );
    if (store.androidTokens.length !== before) changed = true;
  }

  if (params.endpoint) {
    const before = store.webPushSubscriptions.length;
    store.webPushSubscriptions = store.webPushSubscriptions.filter(
      (item) => !(item.userId === params.userId && item.endpoint === params.endpoint)
    );
    if (store.webPushSubscriptions.length !== before) changed = true;
  }

  if (changed) {
    await writeStore(store);
  }
}

export async function getAdminNotificationStatus(): Promise<{
  fcmConfigured: boolean;
  fcmProjectId: string | null;
  webPushConfigured: boolean;
  webPushPersistent: boolean;
  registeredAndroidCount: number;
  registeredWebPushCount: number;
  uniqueUsersCount: number;
  recentDeliveries: DeliveryLogEntry[];
}> {
  const creds = getFcmCredentials();
  const vapid = getVapidConfig();
  const store = await readStore();
  const uniqueUsers = new Set<string>();
  for (const d of store.androidTokens) uniqueUsers.add(d.userId);
  for (const d of store.webPushSubscriptions) uniqueUsers.add(d.userId);

  return {
    fcmConfigured: Boolean(creds),
    fcmProjectId: creds?.projectId || null,
    webPushConfigured: vapid.configured,
    webPushPersistent: vapid.persistent,
    registeredAndroidCount: store.androidTokens.length,
    registeredWebPushCount: store.webPushSubscriptions.length,
    uniqueUsersCount: uniqueUsers.size,
    recentDeliveries: store.deliveryLogs.slice(0, 10),
  };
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

  if (res.ok) {
    return { ok: true };
  }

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

export interface DispatchPushInput {
  title: string;
  body: string;
  channel: NotificationChannelId;
  targetPath: string;
  imageUrl?: string;
  copyText?: string;
  copyLabel?: string;
  actionLabel?: string;
  audience: NotificationAudience;
  targetUserQuery?: string;
  requestOrigin?: string;
}

export async function dispatchServerNotification(input: DispatchPushInput): Promise<{
  fcmConfigured: boolean;
  webPushConfigured: boolean;
  fcmTopicSent: boolean;
  fcmDirectSent: number;
  fcmFailed: number;
  webPushSent: number;
  webPushFailed: number;
  fcmError: string | null;
  webPushError: string | null;
  deliveryLog: DeliveryLogEntry;
}> {
  const title = input.title.trim().slice(0, 120);
  const body = input.body.trim().slice(0, 1000);
  if (!title || !body) {
    throw new Error('Notification title and message body are required');
  }

  const channel = normalizeNotificationChannel(input.channel);
  const targetPath = sanitizeTargetPath(input.targetPath);
  const imageUrl = sanitizeNotificationImageUrl(input.imageUrl, input.requestOrigin);
  const copyText = (input.copyText || '').trim().slice(0, 300);
  const copyLabel = (input.copyLabel || '').trim().slice(0, 40);
  const actionLabel = (input.actionLabel || '').trim().slice(0, 40);
  const targetQuery = (input.targetUserQuery || '').trim().toLowerCase();

  const store = await readStore();
  const fcmCreds = getFcmCredentials();
  const vapid = getVapidConfig();

  let fcmTopicSent = false;
  let fcmDirectSent = 0;
  let fcmFailed = 0;
  let fcmError: string | null = null;

  let webPushSent = 0;
  let webPushFailed = 0;
  let webPushError: string | null = null;

  const shouldSendAndroid =
    input.audience === 'all' || input.audience === 'android' || input.audience === 'user';
  const shouldSendWeb =
    input.audience === 'all' || input.audience === 'web' || input.audience === 'user';

  // 1. Native Android FCM HTTP v1 Delivery
  if (shouldSendAndroid && fcmCreds) {
    try {
      const accessToken = await getFcmAccessToken(fcmCreds);
      const dataPayload: Record<string, string> = {
        title,
        body,
        channel,
        path: targetPath,
      };
      if (imageUrl) dataPayload.image = imageUrl;
      if (copyText) dataPayload.copy_text = copyText;
      if (copyLabel) dataPayload.copy_label = copyLabel;
      if (actionLabel) dataPayload.action_label = actionLabel;

      if (input.audience === 'user') {
        const matchingAndroid = store.androidTokens.filter(
          (d) =>
            d.userId.toLowerCase() === targetQuery ||
            d.userEmail.toLowerCase() === targetQuery
        );
        const invalidTokens = new Set<string>();
        for (const device of matchingAndroid) {
          const result = await sendSingleFcmMessage(
            fcmCreds,
            accessToken,
            { token: device.token },
            dataPayload
          );
          if (result.ok) {
            fcmDirectSent++;
          } else {
            fcmFailed++;
            fcmError = result.error || fcmError;
            if (result.unregistered) invalidTokens.add(device.token);
          }
        }
        if (invalidTokens.size > 0) {
          store.androidTokens = store.androidTokens.filter(
            (d) => !invalidTokens.has(d.token)
          );
        }
      } else {
        // Broadcast to Firebase topic "all_users" (every Android APK install auto-subscribes on boot)
        const topicResult = await sendSingleFcmMessage(
          fcmCreds,
          accessToken,
          { topic: 'all_users' },
          dataPayload
        );
        if (topicResult.ok) {
          fcmTopicSent = true;
        } else {
          fcmError = topicResult.error || 'Topic broadcast failed';
          // Fallback: attempt direct delivery to registered Android tokens if topic fails
          const invalidTokens = new Set<string>();
          for (const device of store.androidTokens) {
            const directRes = await sendSingleFcmMessage(
              fcmCreds,
              accessToken,
              { token: device.token },
              dataPayload
            );
            if (directRes.ok) {
              fcmDirectSent++;
            } else {
              fcmFailed++;
              if (directRes.unregistered) invalidTokens.add(device.token);
            }
          }
          if (invalidTokens.size > 0) {
            store.androidTokens = store.androidTokens.filter(
              (d) => !invalidTokens.has(d.token)
            );
          }
        }
      }
    } catch (err) {
      fcmError = err instanceof Error ? err.message : 'FCM delivery error';
    }
  }

  // 2. Web / PWA VAPID Push Delivery
  if (shouldSendWeb && vapid.configured) {
    const matchingWeb =
      input.audience === 'user'
        ? store.webPushSubscriptions.filter(
            (d) =>
              d.userId.toLowerCase() === targetQuery ||
              d.userEmail.toLowerCase() === targetQuery
          )
        : store.webPushSubscriptions;

    const webPayload = JSON.stringify({
      title,
      body,
      url: targetPath,
      image: imageUrl || undefined,
      channel,
      copyText: copyText || undefined,
      tag: `pb-${channel}-${Date.now()}`,
    });

    const expiredEndpoints = new Set<string>();
    await Promise.all(
      matchingWeb.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: sub.keys,
            },
            webPayload,
            { TTL: 86400 }
          );
          webPushSent++;
        } catch (err: unknown) {
          webPushFailed++;
          const statusCode =
            typeof err === 'object' && err !== null && 'statusCode' in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            expiredEndpoints.add(sub.endpoint);
          } else if (!webPushError) {
            webPushError = err instanceof Error ? err.message : 'Web Push failed';
          }
        }
      })
    );

    if (expiredEndpoints.size > 0) {
      store.webPushSubscriptions = store.webPushSubscriptions.filter(
        (d) => !expiredEndpoints.has(d.endpoint)
      );
    }
  }

  const deliveryLog: DeliveryLogEntry = {
    id: crypto.randomUUID(),
    title,
    channel,
    targetPath,
    audience: input.audience,
    fcmTopicSent,
    fcmDirectSent,
    fcmFailed,
    webPushSent,
    webPushFailed,
    note: fcmError || webPushError || undefined,
    createdAt: new Date().toISOString(),
  };

  store.deliveryLogs = [deliveryLog, ...store.deliveryLogs].slice(0, MAX_LOGS);
  await writeStore(store);

  return {
    fcmConfigured: Boolean(fcmCreds),
    webPushConfigured: vapid.configured,
    fcmTopicSent,
    fcmDirectSent,
    fcmFailed,
    webPushSent,
    webPushFailed,
    fcmError,
    webPushError,
    deliveryLog,
  };
}
