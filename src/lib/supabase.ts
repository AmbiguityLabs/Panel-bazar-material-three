import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { formatDurationFull } from '../utils/duration';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const rawSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

const isValidHttpUrl = (val?: string): val is string => {
  if (!val) return false;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const supabaseUrl = isValidHttpUrl(rawSupabaseUrl) ? rawSupabaseUrl : undefined;
const supabaseAnonKey = rawSupabaseAnonKey && rawSupabaseAnonKey.length > 10 ? rawSupabaseAnonKey : undefined;

const hasRealConfig = Boolean(supabaseUrl && supabaseAnonKey);

export const hasRealSupabaseConfig = hasRealConfig;

export function getSupabaseRuntimeConfig(): { url: string; anonKey: string } | null {
  if (!hasRealConfig || !supabaseUrl || !supabaseAnonKey) return null;
  return {
    url: supabaseUrl.replace(/\/+$/, ''),
    anonKey: supabaseAnonKey,
  };
}

function createMockSupabase(): SupabaseClient {
  console.warn(
    '[AI Studio] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not set — running with local demo fallback.'
  );

  const STORAGE_KEY = 'pb_mock_db_v1';
  const SESSION_KEY = 'pb_mock_session_v1';

  const now = new Date().toISOString();

  const defaultDb = {
    site_settings: [
      {
        id: 1,
        site_name: 'Panel Bazaar BD',
        site_logo_url: '',
        primary_color: '#10b981',
      },
    ],
    categories: [
      { id: 'cat-1', name: 'Streaming', slug: 'streaming', sort_order: 1, is_active: true, is_maintenance: false, maintenance_note: '', created_at: now },
      { id: 'cat-2', name: 'Gaming', slug: 'gaming', sort_order: 2, is_active: true, is_maintenance: false, maintenance_note: '', created_at: now },
      { id: 'cat-3', name: 'VPN', slug: 'vpn', sort_order: 3, is_active: true, is_maintenance: false, maintenance_note: '', created_at: now },
      { id: 'cat-4', name: 'Productivity', slug: 'productivity', sort_order: 4, is_active: true, is_maintenance: false, maintenance_note: '', created_at: now },
    ],
    products: [
      {
        id: 'prod-1',
        name: 'Netflix 4K UHD Panel',
        description: 'Private UHD 4K streaming profile with instant automated credential delivery and full validity warranty.',
        category: 'Streaming',
        category_id: 'cat-1',
        image_url: '',
        is_active: true,
        is_maintenance: false,
        maintenance_note: '',
        setup_guide: '1. Download the companion player/app below.\n2. Sign in using the credential delivered in My Keys.\n3. Do not change profile PIN or password.',
        app_download_url: 'https://netflix.com/download',
        app_download_label: 'Download Streaming App',
        resources: [],
        sort_order: 1,
        created_at: now,
      },
      {
        id: 'prod-2',
        name: 'Spotify Premium Individual',
        description: 'Ad-free music streaming activation key. Instant delivery directly to your My Keys vault.',
        category: 'Streaming',
        category_id: 'cat-1',
        image_url: '',
        is_active: true,
        is_maintenance: false,
        maintenance_note: '',
        setup_guide: '',
        app_download_url: '',
        app_download_label: '',
        resources: [],
        sort_order: 2,
        created_at: now,
      },
      {
        id: 'prod-3',
        name: 'NordVPN Pro Access',
        description: 'High-speed encrypted VPN access across 60+ countries with multi-device support.',
        category: 'VPN',
        category_id: 'cat-3',
        image_url: '',
        is_active: true,
        is_maintenance: false,
        maintenance_note: '',
        setup_guide: '',
        app_download_url: '',
        app_download_label: '',
        resources: [],
        sort_order: 3,
        created_at: now,
      },
      {
        id: 'prod-4',
        name: 'Canva Pro Team License',
        description: 'Full Canva Pro creative suite invite link & license activation for designers.',
        category: 'Productivity',
        category_id: 'cat-4',
        image_url: '',
        is_active: true,
        is_maintenance: false,
        maintenance_note: '',
        setup_guide: '',
        app_download_url: '',
        app_download_label: '',
        resources: [],
        sort_order: 4,
        created_at: now,
      },
    ],
    packages: [
      { id: 'pkg-1', product_id: 'prod-1', days: 7, duration_value: 7, duration_unit: 'days', price: 120, is_active: true, is_maintenance: false, maintenance_note: '' },
      { id: 'pkg-2', product_id: 'prod-1', days: 30, duration_value: 30, duration_unit: 'days', price: 380, is_active: true, is_maintenance: false, maintenance_note: '' },
      { id: 'pkg-3', product_id: 'prod-2', days: 30, duration_value: 30, duration_unit: 'days', price: 199, is_active: true, is_maintenance: false, maintenance_note: '' },
      { id: 'pkg-4', product_id: 'prod-3', days: 30, duration_value: 30, duration_unit: 'days', price: 249, is_active: true, is_maintenance: false, maintenance_note: '' },
      { id: 'pkg-5', product_id: 'prod-4', days: 30, duration_value: 30, duration_unit: 'days', price: 149, is_active: true, is_maintenance: false, maintenance_note: '' },
    ],
    stock_items: [] as any[],
    custom_bundles: [
      {
        id: 'bnd-1',
        name: 'Streamer Starter Pack',
        description: 'Netflix 4K + Spotify Premium (30 Days)',
        price: 520,
        is_active: true,
        created_at: now,
      },
    ],
    bundle_components: [
      { id: 'bc-1', bundle_id: 'bnd-1', package_id: 'pkg-2' },
      { id: 'bc-2', bundle_id: 'bnd-1', package_id: 'pkg-3' },
    ],
    users: [
      {
        id: 'demo-user-1',
        email: 'demo@panelbazaar.bd',
        display_name: 'Demo User',
        balance: 1500,
        role: 'admin',
        referrer_id: null,
        created_at: now,
      },
    ],
    orders: [] as any[],
    order_items: [] as any[],
    transactions: [
      {
        id: 'txn-demo-1',
        user_id: 'demo-user-1',
        type: 'topup',
        amount: 1000,
        balance_after: 1000,
        ref_id: 'top-demo-1',
        note: 'bKash Instant Top-up (TXN: BKS9284102)',
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
      },
      {
        id: 'txn-demo-2',
        user_id: 'demo-user-1',
        type: 'topup',
        amount: 500,
        balance_after: 1500,
        ref_id: 'top-demo-3',
        note: 'Rocket Wallet Top-up (TXN: RKT7712041)',
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
      },
      {
        id: 'txn-demo-3',
        user_id: 'demo-user-1',
        type: 'bonus',
        amount: 120,
        balance_after: 1620,
        ref_id: 'ref-bonus-1',
        note: 'Referral Commission Bonus',
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
      },
    ] as any[],
    stock_requests: [] as any[],
    topup_sessions: [
      {
        id: 'top-demo-1',
        user_id: 'demo-user-1',
        amount: 1000,
        vt_session_id: 'vt-sess-9901',
        merchant_order_id: 'PB-ORD-1041',
        info_type: 'MFS Checkout',
        status: 'completed',
        txn_id: 'BKS9284102',
        mfs_type: 'bKash',
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
        completed_at: new Date(Date.now() - 1000 * 60 * 60 * 48 + 45000).toISOString(),
      },
      {
        id: 'top-demo-2',
        user_id: 'demo-user-1',
        amount: 350,
        vt_session_id: 'vt-sess-9902',
        merchant_order_id: 'PB-ORD-1042',
        info_type: 'MFS Checkout',
        status: 'failed',
        txn_id: 'NGD4410293',
        mfs_type: 'Nagad',
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
        completed_at: null,
      },
      {
        id: 'top-demo-3',
        user_id: 'demo-user-1',
        amount: 500,
        vt_session_id: 'vt-sess-9903',
        merchant_order_id: 'PB-ORD-1043',
        info_type: 'MFS Checkout',
        status: 'completed',
        txn_id: 'RKT7712041',
        mfs_type: 'Rocket',
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
        completed_at: new Date(Date.now() - 1000 * 60 * 60 * 12 + 32000).toISOString(),
      },
      {
        id: 'top-demo-4',
        user_id: 'demo-user-1',
        amount: 200,
        vt_session_id: 'vt-sess-9904',
        merchant_order_id: 'PB-ORD-1044',
        info_type: 'Gateway Hold',
        status: 'pending',
        txn_id: null,
        mfs_type: 'bKash',
        created_at: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
        completed_at: null,
      },
    ] as any[],
    announcements: [] as any[],
    notification_reads: [] as any[],
  };

  const DEMO_STOCK_IDS = new Set(['stk-1', 'stk-2', 'stk-3', 'stk-4', 'stk-5']);

  const loadDb = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = { ...defaultDb, ...JSON.parse(raw) };
        if (Array.isArray(parsed.stock_items)) {
          parsed.stock_items = parsed.stock_items.filter(
            (item: any) =>
              !(
                DEMO_STOCK_IDS.has(item?.id) &&
                typeof item?.key_value === 'string' &&
                item.key_value.includes('-DEMO-')
              )
          );
        }
        return parsed;
      }
    } catch {}
    return JSON.parse(JSON.stringify(defaultDb));
  };

  const saveDb = (db: any) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {}
  };

  let db = loadDb();
  saveDb(db);

  const authListeners = new Set<(event: string, session: any) => void>();

  const getStoredSession = () => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const setStoredSession = (session: any) => {
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch {}
    authListeners.forEach((cb) => cb(session ? 'SIGNED_IN' : 'SIGNED_OUT', session));
  };

  const makeId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

  const hydrateRow = (table: string, row: any) => {
    const copy = { ...row };
    if (table === 'orders') {
      copy.status = copy.status ?? copy.stat ?? 'completed';
      if (copy.package_id) {
        const pkg = db.packages.find((p: any) => p.id === copy.package_id);
        if (pkg) {
          const prod = db.products.find((pr: any) => pr.id === pkg.product_id);
          copy.packages = { ...pkg, products: prod || null };
        }
      }
      if (copy.bundle_id) {
        copy.custom_bundles = db.custom_bundles.find((b: any) => b.id === copy.bundle_id) || null;
      }
      copy.order_items = db.order_items
        .filter((oi: any) => oi.order_id === copy.id)
        .map((oi: any) => ({
          ...oi,
          stock_items: db.stock_items.find((s: any) => s.id === oi.stock_item_id) || null,
        }));
      copy.users = db.users.find((u: any) => u.id === copy.user_id) || null;
    } else if (table === 'custom_bundles') {
      copy.bundle_components = db.bundle_components
        .filter((bc: any) => bc.bundle_id === copy.id)
        .map((bc: any) => {
          const pkg = db.packages.find((p: any) => p.id === bc.package_id);
          const prod = pkg ? db.products.find((pr: any) => pr.id === pkg.product_id) : null;
          return { ...bc, packages: pkg ? { ...pkg, products: prod } : null };
        });
    } else if (table === 'stock_items') {
      const pkg = db.packages.find((p: any) => p.id === copy.package_id);
      const prod = pkg ? db.products.find((pr: any) => pr.id === pkg.product_id) : null;
      copy.packages = pkg ? { ...pkg, products: prod } : null;
    } else if (table === 'stock_requests' || table === 'topup_sessions' || table === 'transactions') {
      copy.users = db.users.find((u: any) => u.id === copy.user_id) || null;
    }
    return copy;
  };

  const buildQuery = (table: string) => {
    let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: any = null;
    let conflictCols: string[] = [];
    const filters: Array<(row: any) => boolean> = [];
    let orderBy: { col: string; asc: boolean } | null = null;
    let isSingle = false;

    const execute = async () => {
      db = loadDb();
      const rows: any[] = db[table] || [];

      if (op === 'select') {
        let out = rows.filter((r) => filters.every((fn) => fn(r))).map((r) => hydrateRow(table, r));
        if (orderBy) {
          const { col, asc } = orderBy;
          out.sort((a, b) => {
            if (a[col] === b[col]) return 0;
            return (a[col] > b[col] ? 1 : -1) * (asc ? 1 : -1);
          });
        }
        if (isSingle) {
          if (!out.length) return { data: null, error: { message: 'Row not found' } };
          return { data: out[0], error: null };
        }
        return { data: out, error: null };
      }

      if (op === 'insert') {
        const items = Array.isArray(payload) ? payload : [payload];
        const inserted = items.map((item) => ({
          id: item.id || makeId(table.slice(0, 3)),
          created_at: item.created_at || new Date().toISOString(),
          ...(table === 'users' ? { balance: item.balance ?? 500, role: item.role ?? 'user' } : {}),
          ...item,
        }));
        if (table === 'users') {
          inserted.forEach((item) => {
            const idx = rows.findIndex((r) => r.id === item.id);
            if (idx >= 0) rows[idx] = { ...rows[idx], ...item };
            else rows.push(item);
          });
          db[table] = rows;
        } else {
          db[table] = [...rows, ...inserted];
        }
        saveDb(db);
        return { data: isSingle ? inserted[0] : inserted, error: null };
      }

      if (op === 'update') {
        const updated: any[] = [];
        db[table] = rows.map((r) => {
          if (filters.every((fn) => fn(r))) {
            const next = { ...r, ...payload };
            updated.push(next);
            return next;
          }
          return r;
        });
        saveDb(db);
        return { data: isSingle ? updated[0] ?? null : updated, error: null };
      }

      if (op === 'upsert') {
        const items = Array.isArray(payload) ? payload : [payload];
        const saved: any[] = [];
        items.forEach((item) => {
          const idx = rows.findIndex((r) => {
            if (conflictCols.length > 0) {
              return conflictCols.every((col) => r[col] === item[col]);
            }
            return (item.id && r.id === item.id) || (item.key && r.key === item.key);
          });
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...item };
            saved.push(rows[idx]);
          } else {
            const created = { id: item.id || makeId(table.slice(0, 3)), ...item };
            rows.push(created);
            saved.push(created);
          }
        });
        db[table] = rows;
        saveDb(db);
        return { data: isSingle ? saved[0] ?? null : saved, error: null };
      }

      if (op === 'delete') {
        const deleted: any[] = [];
        db[table] = rows.filter((r) => {
          const match = filters.every((fn) => fn(r));
          if (match) deleted.push(r);
          return !match;
        });
        saveDb(db);
        return { data: isSingle ? deleted[0] ?? null : deleted, error: null };
      }

      return { data: null, error: null };
    };

    const builder: any = {
      select: () => {
        if (op === 'select') op = 'select';
        return builder;
      },
      insert: (data: any) => {
        op = 'insert';
        payload = data;
        return builder;
      },
      update: (data: any) => {
        op = 'update';
        payload = data;
        return builder;
      },
      upsert: (data: any, opts?: { onConflict?: string }) => {
        op = 'upsert';
        payload = data;
        conflictCols = opts?.onConflict
          ? opts.onConflict.split(',').map((c) => c.trim()).filter(Boolean)
          : [];
        return builder;
      },
      delete: () => {
        op = 'delete';
        return builder;
      },
      eq: (col: string, val: any) => {
        filters.push((r) => (r[col] ?? (col === 'stat' ? r.status : undefined)) === val);
        return builder;
      },
      in: (col: string, vals: any[]) => {
        filters.push((r) => vals.includes(r[col] ?? (col === 'stat' ? r.status : undefined)));
        return builder;
      },
      order: (col: string, opts?: { ascending?: boolean }) => {
        orderBy = { col, asc: opts?.ascending !== false };
        return builder;
      },
      single: () => {
        isSingle = true;
        return builder;
      },
      then: (resolve: any, reject: any) => execute().then(resolve, reject),
    };

    return builder;
  };

  const mockClient: any = {
    from: (table: string) => buildQuery(table),
    rpc: async (fn: string, params?: any) => {
      db = loadDb();
      if (fn === 'get_stock_counts') {
        const counts = db.packages.map((pkg: any) => ({
          package_id: pkg.id,
          available_count: db.stock_items.filter((s: any) => s.package_id === pkg.id && !s.is_sold).length,
        }));
        return { data: counts, error: null };
      }

      const session = getStoredSession();
      if (!session?.user) {
        return { data: null, error: { message: 'Authentication required' } };
      }
      const userIdx = db.users.findIndex((u: any) => u.id === session.user.id);
      if (userIdx < 0) return { data: null, error: { message: 'User profile not found' } };

      if (fn === 'purchase_package') {
        const pkg = db.packages.find((p: any) => p.id === params?.package_id_param);
        if (!pkg) return { data: null, error: { message: 'Package not found' } };
        const prod = db.products.find((pr: any) => pr.id === pkg.product_id);
        const cat = prod
          ? db.categories.find(
              (c: any) =>
                c.id === prod.category_id ||
                String(c.name || '').trim().toLowerCase() === String(prod.category || '').trim().toLowerCase()
            )
          : null;
        if (cat?.is_maintenance || prod?.is_maintenance || pkg.is_maintenance) {
          const note = cat?.maintenance_note || prod?.maintenance_note || pkg.maintenance_note || '';
          return {
            data: null,
            error: {
              message: note
                ? `Under maintenance: ${note}`
                : 'This item is currently under maintenance and cannot be purchased right now.',
            },
          };
        }
        const price = Number(pkg.price);
        if (db.users[userIdx].balance < price) {
          return { data: null, error: { message: 'Insufficient balance' } };
        }
        const stockIdx = db.stock_items.findIndex((s: any) => s.package_id === pkg.id && !s.is_sold);
        if (stockIdx < 0) {
          return { data: null, error: { message: 'Out of stock' } };
        }

        const soldAt = new Date().toISOString();
        const isAdminBuyer = db.users[userIdx].role === 'admin';
        db.users[userIdx].balance -= price;
        if (!isAdminBuyer) {
          db.stock_items[stockIdx] = {
            ...db.stock_items[stockIdx],
            is_sold: true,
            sold_to: session.user.id,
            sold_at: soldAt,
          };
        }
        const orderId = makeId('ord');
        db.orders.push({
          id: orderId,
          user_id: session.user.id,
          source: 'package',
          package_id: pkg.id,
          bundle_id: null,
          amount_paid: price,
          stat: 'completed',
          created_at: soldAt,
          delivered_at: soldAt,
        });
        db.order_items.push({
          id: makeId('oi'),
          order_id: orderId,
          stock_item_id: db.stock_items[stockIdx].id,
        });
        db.transactions.push({
          id: makeId('txn'),
          user_id: session.user.id,
          type: 'purchase',
          amount: price,
          balance_after: db.users[userIdx].balance,
          ref_id: orderId,
          note: `Purchased package (${formatDurationFull(pkg, false)})`,
          created_at: soldAt,
        });
        saveDb(db);
        return { data: db.stock_items[stockIdx], error: null };
      }

      if (fn === 'process_action' && params?.p_action === 'buy_bundle') {
        const bundleId = params?.p_data?.bundle_id;
        const bundle = db.custom_bundles.find((b: any) => b.id === bundleId);
        if (!bundle) return { data: null, error: { message: 'Bundle not found' } };
        const price = Number(bundle.price);
        if (db.users[userIdx].balance < price) {
          return { data: null, error: { message: 'Insufficient balance' } };
        }
        const comps = db.bundle_components.filter((bc: any) => bc.bundle_id === bundle.id);
        const delivered: any[] = [];
        const pickedIndices: number[] = [];
        for (const comp of comps) {
          const compPkg = db.packages.find((p: any) => p.id === comp.package_id);
          const compProd = compPkg ? db.products.find((pr: any) => pr.id === compPkg.product_id) : null;
          const compCat = compProd
            ? db.categories.find(
                (c: any) =>
                  c.id === compProd.category_id ||
                  String(c.name || '').trim().toLowerCase() === String(compProd.category || '').trim().toLowerCase()
              )
            : null;
          if (compCat?.is_maintenance || compProd?.is_maintenance || compPkg?.is_maintenance) {
            return {
              data: null,
              error: {
                message: `Bundle unavailable: ${compProd?.name || 'item'} is currently under maintenance.`,
              },
            };
          }
          const idx = db.stock_items.findIndex(
            (s: any, i: number) => s.package_id === comp.package_id && !s.is_sold && !pickedIndices.includes(i)
          );
          if (idx < 0) return { data: null, error: { message: 'Bundle item out of stock' } };
          pickedIndices.push(idx);
        }
        const soldAt = new Date().toISOString();
        const isAdminBuyer = db.users[userIdx].role === 'admin';
        const orderId = makeId('ord');
        db.users[userIdx].balance -= price;
        pickedIndices.forEach((idx) => {
          if (!isAdminBuyer) {
            db.stock_items[idx] = { ...db.stock_items[idx], is_sold: true, sold_to: session.user.id, sold_at: soldAt };
          }
          const pkg = db.packages.find((p: any) => p.id === db.stock_items[idx].package_id);
          const prod = pkg ? db.products.find((pr: any) => pr.id === pkg.product_id) : null;
          delivered.push({ ...db.stock_items[idx], product_name: prod?.name || 'Product' });
          db.order_items.push({ id: makeId('oi'), order_id: orderId, stock_item_id: db.stock_items[idx].id });
        });
        db.orders.push({
          id: orderId,
          user_id: session.user.id,
          source: 'bundle',
          package_id: null,
          bundle_id: bundle.id,
          amount_paid: price,
          stat: 'completed',
          created_at: soldAt,
          delivered_at: soldAt,
        });
        db.transactions.push({
          id: makeId('txn'),
          user_id: session.user.id,
          type: 'purchase',
          amount: price,
          balance_after: db.users[userIdx].balance,
          ref_id: orderId,
          note: `Purchased bundle: ${bundle.name}`,
          created_at: soldAt,
        });
        saveDb(db);
        return { data: { success: true, order_id: orderId, delivered }, error: null };
      }

      return { data: null, error: null };
    },
    auth: {
      getSession: async () => ({ data: { session: getStoredSession() }, error: null }),
      onAuthStateChange: (cb: (event: string, session: any) => void) => {
        authListeners.add(cb);
        return { data: { subscription: { unsubscribe: () => authListeners.delete(cb) } } };
      },
      signInWithPassword: async ({ email }: { email: string; password: string }) => {
        db = loadDb();
        let existing = db.users.find((u: any) => u.email.toLowerCase() === email.toLowerCase());
        if (!existing) {
          const isAdminEmail = email.trim().toLowerCase().startsWith('admin@') || email.trim().toLowerCase() === 'demo@panelbazaar.bd';
          existing = {
            id: makeId('usr'),
            email,
            display_name: email.split('@')[0],
            balance: 1000,
            role: isAdminEmail ? 'admin' : 'user',
            referrer_id: null,
            created_at: new Date().toISOString(),
          };
          db.users.push(existing);
          saveDb(db);
        }
        const session = {
          access_token: 'mock-token',
          user: {
            id: existing.id,
            email: existing.email,
            created_at: existing.created_at,
            user_metadata: {
              display_name: existing.display_name || existing.email.split('@')[0],
              full_name: existing.display_name || existing.email.split('@')[0],
            },
          },
        };
        setStoredSession(session);
        return { data: { user: session.user, session }, error: null };
      },
      signUp: async ({ email, options }: { email: string; password: string; options?: { data?: Record<string, any> } }) => {
        db = loadDb();
        const metaName = String(options?.data?.display_name || options?.data?.full_name || '').trim();
        let existing = db.users.find((u: any) => u.email.toLowerCase() === email.toLowerCase());
        if (!existing) {
          existing = {
            id: makeId('usr'),
            email,
            display_name: metaName || email.split('@')[0],
            balance: 500,
            role: 'user',
            referrer_id: null,
            created_at: new Date().toISOString(),
          };
          db.users.push(existing);
          saveDb(db);
        } else if (metaName && !existing.display_name) {
          existing.display_name = metaName;
          saveDb(db);
        }
        const session = {
          access_token: 'mock-token',
          user: {
            id: existing.id,
            email: existing.email,
            created_at: existing.created_at,
            user_metadata: {
              display_name: existing.display_name,
              full_name: existing.display_name,
            },
          },
        };
        setStoredSession(session);
        return { data: { user: session.user, session }, error: null };
      },
      updateUser: async (attrs?: { password?: string; data?: Record<string, any> }) => {
        const session = getStoredSession();
        if (!session?.user) return { data: { user: null }, error: null };
        if (attrs?.data && typeof attrs.data === 'object') {
          const nextMeta = { ...(session.user.user_metadata || {}), ...attrs.data };
          session.user = { ...session.user, user_metadata: nextMeta };
          setStoredSession(session);
        }
        return { data: { user: session.user }, error: null };
      },
      resetPasswordForEmail: async (_email: string) => {
        return { data: {}, error: null };
      },
      verifyOtp: async ({ email }: { email: string; token: string; type: string }) => {
        db = loadDb();
        let existing = db.users.find((u: any) => u.email.toLowerCase() === email.toLowerCase());
        if (!existing) {
          return { data: { user: null, session: null }, error: { message: 'No account found for this email.' } };
        }
        const session = {
          access_token: 'mock-token',
          user: {
            id: existing.id,
            email: existing.email,
            created_at: existing.created_at,
            user_metadata: {
              display_name: existing.display_name || existing.email.split('@')[0],
              full_name: existing.display_name || existing.email.split('@')[0],
            },
          },
        };
        setStoredSession(session);
        return { data: { user: session.user, session }, error: null };
      },
      signInWithOAuth: async ({ provider }: { provider: string; options?: Record<string, any> }) => {
        db = loadDb();
        const previewEmail = 'demo@panelbazaar.bd';
        let existing = db.users.find((u: any) => u.email.toLowerCase() === previewEmail);
        if (!existing) {
          existing = {
            id: 'demo-user-1',
            email: previewEmail,
            display_name: 'Google Preview User',
            balance: 1500,
            role: 'admin',
            referrer_id: null,
            created_at: new Date().toISOString(),
          };
          db.users.push(existing);
          saveDb(db);
        }
        const session = {
          access_token: 'mock-token',
          user: {
            id: existing.id,
            email: existing.email,
            created_at: existing.created_at,
            app_metadata: { provider },
            user_metadata: {
              full_name: existing.display_name || 'Google Preview User',
              provider,
            },
          },
        };
        setStoredSession(session);
        return { data: { provider, url: null }, error: null };
      },
      exchangeCodeForSession: async () => {
        const session = getStoredSession();
        return { data: { session, user: session?.user ?? null }, error: null };
      },
      setSession: async () => {
        const session = getStoredSession();
        return { data: { session, user: session?.user ?? null }, error: null };
      },
      signOut: async () => {
        setStoredSession(null);
        return { error: null };
      },
    },
  };

  return mockClient as SupabaseClient;
}

function initSupabaseClient(): SupabaseClient {
  if (!hasRealConfig || !supabaseUrl || !supabaseAnonKey) {
    return createMockSupabase();
  }
  try {
    return createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
        flowType: 'pkce',
      },
    });
  } catch (err) {
    console.warn('[Supabase] Failed to initialize client, falling back to local store:', err);
    return createMockSupabase();
  }
}

export const supabase: SupabaseClient = initSupabaseClient();

export async function signInWithGoogleOAuth(): Promise<{ completed: boolean }> {
  if (!hasRealConfig) {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google' });
    if (error) throw error;
    return { completed: true };
  }

  const isNativeAndroid =
    typeof window !== 'undefined' &&
    (Boolean(window.AndroidBridge?.isNativeApp?.()) ||
      window.location.hostname === 'appassets.androidplatform.net');

  if (isNativeAndroid) {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: 'panelbazaar://auth/callback',
        skipBrowserRedirect: true,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw error;
    if (!data?.url) {
      throw new Error('Could not initialize Google authorization URL from Supabase.');
    }
    if (window.AndroidBridge?.openInAppAuth) {
      window.AndroidBridge.openInAppAuth(data.url);
    } else {
      window.location.href = data.url;
    }
    return { completed: false };
  }

  const redirectTo = `${window.location.origin}/auth/callback`;
  const isInIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  if (!isInIframe) {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw error;
    return { completed: false };
  }

  // Inside an iframe (e.g. AI Studio preview): Google blocks framing accounts.google.com,
  // so obtain the Supabase OAuth URL and open it in a dedicated popup window.
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });

  if (error) throw error;
  if (!data?.url) {
    throw new Error('Could not initialize Google authorization URL from Supabase.');
  }

  const popup = window.open(
    data.url,
    'supabase_google_oauth',
    'width=520,height=640,scrollbars=yes,resizable=yes'
  );

  if (!popup) {
    throw new Error('Popup was blocked by your browser. Please allow popups for this site and try again.');
  }

  return await new Promise<{ completed: boolean }>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(pollTimer);
      window.clearTimeout(timeoutTimer);
    };

    const onMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== 'SUPABASE_OAUTH_CALLBACK') return;
      if (settled) return;
      settled = true;
      cleanup();

      try {
        const searchParams = new URLSearchParams(String(event.data.search || '').replace(/^\?/, ''));
        const hashParams = new URLSearchParams(String(event.data.hash || '').replace(/^#/, ''));

        const oauthError =
          searchParams.get('error_description') ||
          hashParams.get('error_description') ||
          searchParams.get('error') ||
          hashParams.get('error');
        if (oauthError) {
          reject(new Error(oauthError));
          return;
        }

        const code = searchParams.get('code');
        if (code) {
          const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeErr) throw exchangeErr;
          resolve({ completed: true });
          return;
        }

        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        if (accessToken && refreshToken) {
          const { error: sessionErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessionErr) throw sessionErr;
          resolve({ completed: true });
          return;
        }

        reject(new Error('Google sign-in did not return an authorization code or session.'));
      } catch (err) {
        reject(err);
      }
    };

    const pollTimer = window.setInterval(() => {
      if (popup.closed && !settled) {
        settled = true;
        cleanup();
        reject(new Error('Google sign-in window was closed before completion.'));
      }
    }, 400);

    const timeoutTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        try {
          if (!popup.closed) popup.close();
        } catch {}
        reject(new Error('Google sign-in timed out. Please try again.'));
      }
    }, 180_000);

    window.addEventListener('message', onMessage);
  });
}
