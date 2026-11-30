import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { Announcement, NotificationRecord } from '../types';

export const NOTIFICATIONS_SYNC_EVENT = 'pb:notifications-sync';
const STORAGE_PREFIX = 'pb_notif_badge_state_v1:';
const MAX_STORED_IDS = 200;

interface PersistedBadgeState {
  readAtById: Record<string, string>;
  dismissedIds: string[];
  nativeDispatchedIds: string[];
  updatedAt: string;
}

interface BadgeStoreSnapshot {
  userId: string;
  announcements: Announcement[];
  persisted: PersistedBadgeState;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  lastSyncedAt: string | null;
}

const EMPTY_PERSISTED: PersistedBadgeState = {
  readAtById: {},
  dismissedIds: [],
  nativeDispatchedIds: [],
  updatedAt: '',
};

let storeState: BadgeStoreSnapshot = {
  userId: 'guest',
  announcements: [],
  persisted: EMPTY_PERSISTED,
  loading: true,
  syncing: false,
  error: null,
  lastSyncedAt: null,
};

let activeMetadataRef: Record<string, any> | null = null;
let hasCompletedInitialFetch = false;
let inFlightFetch: Promise<void> | null = null;
let storeListenersCount = 0;

const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((cb) => cb());
}

function getStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId || 'guest'}`;
}

function loadPersistedState(userId: string): PersistedBadgeState {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return { ...EMPTY_PERSISTED, readAtById: {}, dismissedIds: [], nativeDispatchedIds: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedBadgeState>;
    return {
      readAtById: parsed.readAtById && typeof parsed.readAtById === 'object' ? parsed.readAtById : {},
      dismissedIds: Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds.filter((x) => typeof x === 'string') : [],
      nativeDispatchedIds: Array.isArray(parsed.nativeDispatchedIds)
        ? parsed.nativeDispatchedIds.filter((x) => typeof x === 'string')
        : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return { ...EMPTY_PERSISTED, readAtById: {}, dismissedIds: [], nativeDispatchedIds: [] };
  }
}

function trimPersistedState(state: PersistedBadgeState): PersistedBadgeState {
  const entries = Object.entries(state.readAtById).slice(-MAX_STORED_IDS);
  return {
    readAtById: Object.fromEntries(entries),
    dismissedIds: Array.from(new Set(state.dismissedIds)).slice(-MAX_STORED_IDS),
    nativeDispatchedIds: Array.from(new Set(state.nativeDispatchedIds)).slice(-MAX_STORED_IDS),
    updatedAt: new Date().toISOString(),
  };
}

function savePersistedState(userId: string, state: PersistedBadgeState): PersistedBadgeState {
  const trimmed = trimPersistedState(state);
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(trimmed));
  } catch {
    // Ignore quota/private-mode storage errors
  }
  return trimmed;
}

function mergeMetadataIntoPersisted(
  local: PersistedBadgeState,
  metadata: Record<string, any> | null | undefined
): PersistedBadgeState {
  if (!metadata || typeof metadata !== 'object') return local;
  const remoteReadIds: string[] = Array.isArray(metadata.pb_notif_read_ids)
    ? metadata.pb_notif_read_ids.filter((x: unknown): x is string => typeof x === 'string')
    : [];
  const remoteDismissedIds: string[] = Array.isArray(metadata.pb_notif_dismissed_ids)
    ? metadata.pb_notif_dismissed_ids.filter((x: unknown): x is string => typeof x === 'string')
    : [];

  if (remoteReadIds.length === 0 && remoteDismissedIds.length === 0) return local;

  const fallbackReadAt = local.updatedAt || new Date().toISOString();
  const nextReadAt = { ...local.readAtById };
  for (const id of remoteReadIds) {
    if (!nextReadAt[id]) nextReadAt[id] = fallbackReadAt;
  }

  return trimPersistedState({
    ...local,
    readAtById: nextReadAt,
    dismissedIds: Array.from(new Set([...local.dismissedIds, ...remoteDismissedIds])),
  });
}

async function syncMetadataToSupabase(userId: string, state: PersistedBadgeState) {
  if (!userId || userId === 'guest') return;
  try {
    const payload = {
      pb_notif_read_ids: Object.keys(state.readAtById).slice(-MAX_STORED_IDS),
      pb_notif_dismissed_ids: state.dismissedIds.slice(-MAX_STORED_IDS),
      pb_notif_synced_at: state.updatedAt || new Date().toISOString(),
    };
    activeMetadataRef = { ...(activeMetadataRef || {}), ...payload };
    await supabase.auth.updateUser({ data: payload });
  } catch {
    // Keep local persistence authoritative if offline or unauthenticated
  }
}

function computeUnreadCount(announcements: Announcement[], persisted: PersistedBadgeState): number {
  const dismissedSet = new Set(persisted.dismissedIds);
  let count = 0;
  for (const a of announcements) {
    if (!a.is_active) continue;
    if (dismissedSet.has(a.id)) continue;
    if (!persisted.readAtById[a.id]) count++;
  }
  return count;
}

function syncOsBadge(unreadCount: number) {
  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & {
      setAppBadge?: (contents?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    try {
      if (unreadCount > 0 && typeof nav.setAppBadge === 'function') {
        nav.setAppBadge(unreadCount).catch(() => {});
      } else if (unreadCount === 0 && typeof nav.clearAppBadge === 'function') {
        nav.clearAppBadge().catch(() => {});
      }
    } catch {
      // Badging API not supported in this browser context
    }
  }

  if (typeof window !== 'undefined' && unreadCount === 0) {
    try {
      window.AndroidBridge?.clearBadge?.();
    } catch {
      // Ignore native bridge invocation error
    }
  }
}

function mapChannelForType(type: Announcement['type']): string {
  if (type === 'emergency') return 'pb_urgent';
  if (type === 'warning') return 'pb_orders';
  return 'pb_announcements';
}

function dispatchNewArrivalToDevice(
  announcements: Announcement[],
  persisted: PersistedBadgeState
): PersistedBadgeState {
  if (typeof window === 'undefined') return persisted;

  const activeUnread = announcements.filter(
    (a) =>
      a.is_active &&
      !persisted.readAtById[a.id] &&
      !persisted.dismissedIds.includes(a.id) &&
      !persisted.nativeDispatchedIds.includes(a.id)
  );

  if (activeUnread.length === 0) return persisted;

  const isFirstEverBoot =
    !persisted.updatedAt && persisted.nativeDispatchedIds.length === 0;

  // On true first-ever boot, baseline already-existing records so fresh installs don't replay old history
  if (!hasCompletedInitialFetch && isFirstEverBoot) {
    return savePersistedState(storeState.userId, {
      ...persisted,
      nativeDispatchedIds: [
        ...persisted.nativeDispatchedIds,
        ...activeUnread.map((a) => a.id),
      ],
    });
  }

  const nextDispatched = [...persisted.nativeDispatchedIds];
  for (const item of activeUnread) {
    nextDispatched.push(item.id);
    if (window.AndroidBridge?.showNotification) {
      try {
        window.AndroidBridge.showNotification(
          item.title,
          item.message,
          mapChannelForType(item.type),
          '/',
          '',
          ''
        );
      } catch {
        // Ignore bridge error
      }
    } else if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      document.visibilityState === 'hidden'
    ) {
      try {
        new Notification(item.title, { body: item.message, tag: item.id });
      } catch {
        // Browsers requiring SW notifications ignore direct constructor
      }
    }
  }

  return savePersistedState(storeState.userId, {
    ...persisted,
    nativeDispatchedIds: nextDispatched,
  });
}

async function fetchStoreNotifications(silent = false): Promise<void> {
  if (inFlightFetch) return inFlightFetch;

  inFlightFetch = (async () => {
    storeState = {
      ...storeState,
      loading: !silent && storeState.announcements.length === 0,
      syncing: true,
      error: null,
    };
    notifySubscribers();

    try {
      const { data, error } = await supabase
        .from('announcements')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const list: Announcement[] = Array.isArray(data) ? (data as Announcement[]) : [];
      const currentPersisted = mergeMetadataIntoPersisted(
        loadPersistedState(storeState.userId),
        activeMetadataRef
      );
      const updatedPersisted = dispatchNewArrivalToDevice(list, currentPersisted);
      hasCompletedInitialFetch = true;

      storeState = {
        ...storeState,
        announcements: list,
        persisted: updatedPersisted,
        loading: false,
        syncing: false,
        error: null,
        lastSyncedAt: new Date().toISOString(),
      };
      syncOsBadge(computeUnreadCount(list, updatedPersisted));
      notifySubscribers();
    } catch (err: any) {
      storeState = {
        ...storeState,
        loading: false,
        syncing: false,
        error: err?.message || 'Failed to sync notifications',
      };
      notifySubscribers();
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}

function updatePersistedAndBroadcast(
  updater: (prev: PersistedBadgeState) => PersistedBadgeState,
  syncRemote = true
) {
  const next = savePersistedState(storeState.userId, updater(storeState.persisted));
  storeState = {
    ...storeState,
    persisted: next,
  };
  syncOsBadge(computeUnreadCount(storeState.announcements, next));
  notifySubscribers();
  if (syncRemote) {
    void syncMetadataToSupabase(storeState.userId, next);
  }
}

export function emitNotificationsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_SYNC_EVENT));
  } else {
    void fetchStoreNotifications(true);
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

let lastSyncedAndroidPair = '';
let lastSyncedWebPair = '';
let cachedPushConfig: { fcmReady: boolean; webPushReady: boolean; vapidPublicKey: string } | null =
  null;

async function fetchNotificationServerConfig(): Promise<{
  fcmReady: boolean;
  webPushReady: boolean;
  vapidPublicKey: string;
}> {
  if (cachedPushConfig) return cachedPushConfig;
  try {
    const res = await fetch('/api/notifications/config');
    if (res.ok) {
      const json = await res.json();
      cachedPushConfig = {
        fcmReady: Boolean(json?.fcmReady),
        webPushReady: Boolean(json?.webPushReady),
        vapidPublicKey: typeof json?.vapidPublicKey === 'string' ? json.vapidPublicKey : '',
      };
      return cachedPushConfig;
    }
  } catch {
    // Non-blocking config check
  }
  return { fcmReady: false, webPushReady: false, vapidPublicKey: '' };
}

async function syncNativeAndroidToken(userId: string): Promise<boolean> {
  if (typeof window === 'undefined' || !userId || userId === 'guest') return false;
  const fcmToken = window.AndroidBridge?.getFcmToken?.()?.trim() || '';
  if (!fcmToken) return false;

  const pairKey = `${userId}:${fcmToken}`;
  if (lastSyncedAndroidPair === pairKey) return true;

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) return false;

    const appVersion = window.AndroidBridge?.getAppVersionName?.()?.trim() || undefined;
    const res = await fetch('/api/notifications/register-device', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        platform: 'android',
        token: fcmToken,
        appVersion,
      }),
    });
    if (res.ok) {
      lastSyncedAndroidPair = pairKey;
      return true;
    }
  } catch {
    // Non-blocking background sync
  }
  return false;
}

async function syncWebPushSubscription(userId: string, promptPermission: boolean): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !userId ||
    userId === 'guest' ||
    window.AndroidBridge?.isNativeApp?.() ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    typeof Notification === 'undefined'
  ) {
    return false;
  }

  const config = await fetchNotificationServerConfig();
  if (!config.webPushReady || !config.vapidPublicKey) return false;

  let permission = Notification.permission;
  if (permission === 'default' && promptPermission) {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') return false;

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) return false;

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const appServerKey = urlBase64ToUint8Array(config.vapidPublicKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });
    }

    const subJson = subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) return false;

    const pairKey = `${userId}:${subJson.endpoint}`;
    if (lastSyncedWebPair === pairKey) return true;

    const res = await fetch('/api/notifications/register-device', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        platform: 'web',
        subscription: {
          endpoint: subJson.endpoint,
          keys: {
            p256dh: subJson.keys.p256dh,
            auth: subJson.keys.auth,
          },
        },
      }),
    });
    if (res.ok) {
      lastSyncedWebPair = pairKey;
      return true;
    }
  } catch {
    // Non-blocking Web Push subscription failure
  }
  return false;
}

let globalListenersAttached = false;
let activeRealtimeChannel: any = null;

function handleGlobalSync() {
  void fetchStoreNotifications(true);
}

function handleGlobalStorage(ev: StorageEvent) {
  if (ev.key === getStorageKey(storeState.userId) || ev.key === 'pb_mock_db_v1') {
    void fetchStoreNotifications(true);
  }
}

function handleGlobalVisibility() {
  if (document.visibilityState === 'visible') {
    void fetchStoreNotifications(true);
  }
}

function attachGlobalListeners() {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;
  window.addEventListener(NOTIFICATIONS_SYNC_EVENT, handleGlobalSync);
  window.addEventListener('storage', handleGlobalStorage);
  document.addEventListener('visibilitychange', handleGlobalVisibility);

  if (typeof (supabase as any).channel === 'function') {
    try {
      activeRealtimeChannel = (supabase as any)
        .channel('pb-admin-notifications-badge')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'announcements' },
          () => {
            void fetchStoreNotifications(true);
          }
        )
        .subscribe();
    } catch {
      activeRealtimeChannel = null;
    }
  }
}

function detachGlobalListeners() {
  if (!globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = false;
  window.removeEventListener(NOTIFICATIONS_SYNC_EVENT, handleGlobalSync);
  window.removeEventListener('storage', handleGlobalStorage);
  document.removeEventListener('visibilitychange', handleGlobalVisibility);

  if (activeRealtimeChannel && typeof (supabase as any).removeChannel === 'function') {
    try {
      (supabase as any).removeChannel(activeRealtimeChannel);
    } catch {
      // Ignore cleanup error
    }
    activeRealtimeChannel = null;
  }
}

function subscribeToStore(listener: () => void) {
  subscribers.add(listener);
  storeListenersCount = subscribers.size;
  if (storeListenersCount === 1) {
    attachGlobalListeners();
  }

  return () => {
    subscribers.delete(listener);
    storeListenersCount = subscribers.size;
    if (storeListenersCount === 0) {
      detachGlobalListeners();
    }
  };
}

function getStoreSnapshot(): BadgeStoreSnapshot {
  return storeState;
}

export interface UseNotificationBadgeResult {
  /** All active admin-controlled notification records enriched with per-user read/dismissed flags */
  records: NotificationRecord[];
  /** Active records not dismissed by the user */
  visibleRecords: NotificationRecord[];
  /** Number of active unread & undismissed admin notifications */
  unreadCount: number;
  /** Number of unread warning/emergency notifications */
  urgentCount: number;
  /** Number of active notifications already read or dismissed */
  readCount: number;
  /** Total active admin notification records */
  totalActiveCount: number;
  /** All raw announcement records (active + inactive) */
  allAdminRecords: Announcement[];
  hasUnread: boolean;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  lastSyncedAt: string | null;
  isNativeApp: boolean;
  pwaBadgeSupported: boolean;
  webPushSupported: boolean;
  webPushPermission: NotificationPermission | 'unsupported';
  enableWebPushNotifications: () => Promise<boolean>;
  refresh: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAsUnread: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  dismissNotification: (id: string) => Promise<void>;
  restoreDismissed: () => Promise<void>;
  resetAllCounters: () => Promise<void>;
}

export function useNotificationBadge(): UseNotificationBadgeResult {
  const { user } = useAuth();
  const userId = user?.id || 'guest';
  const userMetadata = user?.user_metadata || null;

  const snapshot = useSyncExternalStore(subscribeToStore, getStoreSnapshot, getStoreSnapshot);

  useEffect(() => {
    activeMetadataRef = userMetadata;
    if (storeState.userId !== userId) {
      hasCompletedInitialFetch = false;
      const merged = mergeMetadataIntoPersisted(loadPersistedState(userId), userMetadata);
      storeState = {
        ...storeState,
        userId,
        persisted: savePersistedState(userId, merged),
      };
      notifySubscribers();
      void fetchStoreNotifications(false);
    } else if (userMetadata) {
      const merged = mergeMetadataIntoPersisted(storeState.persisted, userMetadata);
      if (
        Object.keys(merged.readAtById).length !== Object.keys(storeState.persisted.readAtById).length ||
        merged.dismissedIds.length !== storeState.persisted.dismissedIds.length
      ) {
        storeState = {
          ...storeState,
          persisted: savePersistedState(userId, merged),
        };
        syncOsBadge(computeUnreadCount(storeState.announcements, storeState.persisted));
        notifySubscribers();
      }
      if (!hasCompletedInitialFetch) {
        void fetchStoreNotifications(false);
      }
    } else if (!hasCompletedInitialFetch) {
      void fetchStoreNotifications(false);
    }
  }, [userId, userMetadata]);

  useEffect(() => {
    if (!userId || userId === 'guest') return;
    let cancelled = false;
    const timers: number[] = [];

    const runSync = async () => {
      if (cancelled) return;
      if (window.AndroidBridge?.isNativeApp?.()) {
        const synced = await syncNativeAndroidToken(userId);
        if (!synced && !cancelled) {
          timers.push(window.setTimeout(() => void syncNativeAndroidToken(userId), 1500));
          timers.push(window.setTimeout(() => void syncNativeAndroidToken(userId), 5000));
        }
      } else {
        await syncWebPushSubscription(userId, false);
      }
    };

    const onNativeTokenReady = () => {
      if (!cancelled) void syncNativeAndroidToken(userId);
    };
    window.addEventListener('pb:fcm-token-ready', onNativeTokenReady);

    void runSync();
    return () => {
      cancelled = true;
      window.removeEventListener('pb:fcm-token-ready', onNativeTokenReady);
      for (const id of timers) window.clearTimeout(id);
    };
  }, [userId]);

  const activeRecords: NotificationRecord[] = snapshot.announcements
    .filter((a) => a.is_active)
    .map((a) => {
      const readAt = snapshot.persisted.readAtById[a.id] || null;
      const isDismissed = snapshot.persisted.dismissedIds.includes(a.id);
      return {
        ...a,
        is_read: Boolean(readAt),
        is_dismissed: isDismissed,
        read_at: readAt,
      };
    });

  const visibleRecords = activeRecords.filter((r) => !r.is_dismissed);
  const unreadRecords = visibleRecords.filter((r) => !r.is_read);
  const unreadCount = unreadRecords.length;
  const urgentCount = unreadRecords.filter(
    (r) => r.type === 'emergency' || r.type === 'warning'
  ).length;
  const readCount = activeRecords.length - unreadCount;

  const refresh = useCallback(async () => {
    await fetchStoreNotifications(true);
  }, []);

  const markAsRead = useCallback(async (id: string) => {
    updatePersistedAndBroadcast((prev) => {
      if (prev.readAtById[id]) return prev;
      return {
        ...prev,
        readAtById: {
          ...prev.readAtById,
          [id]: new Date().toISOString(),
        },
      };
    });
  }, []);

  const markAsUnread = useCallback(async (id: string) => {
    updatePersistedAndBroadcast((prev) => {
      const nextRead = { ...prev.readAtById };
      delete nextRead[id];
      return {
        ...prev,
        readAtById: nextRead,
        dismissedIds: prev.dismissedIds.filter((d) => d !== id),
      };
    });
  }, []);

  const markAllAsRead = useCallback(async () => {
    const nowIso = new Date().toISOString();
    updatePersistedAndBroadcast((prev) => {
      const nextRead = { ...prev.readAtById };
      for (const a of storeState.announcements) {
        if (a.is_active && !nextRead[a.id]) {
          nextRead[a.id] = nowIso;
        }
      }
      return {
        ...prev,
        readAtById: nextRead,
      };
    });
  }, []);

  const dismissNotification = useCallback(async (id: string) => {
    const nowIso = new Date().toISOString();
    updatePersistedAndBroadcast((prev) => ({
      ...prev,
      readAtById: {
        ...prev.readAtById,
        [id]: prev.readAtById[id] || nowIso,
      },
      dismissedIds: prev.dismissedIds.includes(id) ? prev.dismissedIds : [...prev.dismissedIds, id],
    }));
  }, []);

  const restoreDismissed = useCallback(async () => {
    updatePersistedAndBroadcast((prev) => ({
      ...prev,
      dismissedIds: [],
    }));
  }, []);

  const resetAllCounters = useCallback(async () => {
    updatePersistedAndBroadcast(() => ({
      readAtById: {},
      dismissedIds: [],
      nativeDispatchedIds: [],
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const isNativeApp =
    typeof window !== 'undefined' && Boolean(window.AndroidBridge?.isNativeApp?.());
  const pwaBadgeSupported =
    typeof navigator !== 'undefined' &&
    typeof (navigator as Navigator & { setAppBadge?: unknown }).setAppBadge === 'function';
  const webPushSupported =
    typeof window !== 'undefined' &&
    !isNativeApp &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    typeof Notification !== 'undefined';
  const webPushPermission: NotificationPermission | 'unsupported' =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';

  const enableWebPushNotifications = useCallback(async () => {
    return syncWebPushSubscription(userId, true);
  }, [userId]);

  return {
    records: activeRecords,
    visibleRecords,
    unreadCount,
    urgentCount,
    readCount,
    totalActiveCount: activeRecords.length,
    allAdminRecords: snapshot.announcements,
    hasUnread: unreadCount > 0,
    loading: snapshot.loading,
    syncing: snapshot.syncing,
    error: snapshot.error,
    lastSyncedAt: snapshot.lastSyncedAt,
    isNativeApp,
    pwaBadgeSupported,
    webPushSupported,
    webPushPermission,
    enableWebPushNotifications,
    refresh,
    markAsRead,
    markAsUnread,
    markAllAsRead,
    dismissNotification,
    restoreDismissed,
    resetAllCounters,
  };
}
