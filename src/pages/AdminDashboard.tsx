import React, { useEffect, useState, useMemo } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';
import { useLang } from '../context/LangContext';
import {
  Product,
  Package,
  StockRequest as StockReqType,
  Category,
  Announcement,
  CustomBundle,
  ProductResource,
} from '../types';
import {
  BarChart3,
  Layers,
  Tag,
  Package as PkgIcon,
  Database,
  ShoppingBag,
  HelpCircle,
  Megaphone,
  Palette,
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  Save,
  X,
  CheckCircle,
  Search,
  Menu,
  Store,
  Sun,
  Moon,
  Copy,
  Check,
  AlertTriangle,
  ArrowUpRight,
  LogOut,
  User as UserIcon,
  Upload,
  Image as ImageIcon,
  Cloud,
  Bell,
  Wallet,
  Wrench,
  FolderTree,
  ChevronRight,
  ChevronDown,
  Smartphone,
  Link2,
  Send,
  Radio,
  Eye,
  EyeOff,
  ShieldCheck,
  Phone,
  BookOpen,
  Camera,
  Lock,
  Unlock,
  ZoomIn,
} from 'lucide-react';
import { useNotificationBadge, emitNotificationsUpdated } from '../hooks/useNotificationBadge';
import AdminUnifiedSearch from '../components/AdminUnifiedSearch';
import AdminCatalogManager, { type UploadedResourceResult } from '../components/AdminCatalogManager';
import { M3CircularProgress } from '../components/M3Progress';
import {
  formatMissingMigrationError,
  isSafeActionUrl,
  normalizeProductResources,
} from '../utils/maintenance';
import { getMaskedStockSecret, getRawStockSecret } from '../utils/maskSecret';
import { compressImageToWebpDataUrl, readSmallFileAsDataUrl } from '../utils/mediaClient';
import { DEFAULT_SUPPORT_PHONE, buildSupportContactLinks } from '../utils/supportContact';
import {
  type DurationUnit,
  encodeCompatDays,
  formatDurationFull,
  formatDurationShort,
  getPackageDuration,
  sortPackagesByDuration,
} from '../utils/duration';
import FundHistoryLedger, {
  normalizeTopupStatus,
  type TopupWithUser,
  type TransactionWithUser,
} from '../components/FundHistoryLedger';

type Tab =
  | 'overview'
  | 'catalog'
  | 'stock'
  | 'orders'
  | 'transactions'
  | 'requests'
  | 'announcements'
  | 'branding';

interface NavGroup {
  titleEn: string;
  titleBn: string;
  items: { key: Tab; labelEn: string; labelBn: string; icon: React.ReactNode }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    titleEn: 'Storefront',
    titleBn: 'স্টোরফ্রন্ট',
    items: [
      { key: 'overview', labelEn: 'Overview', labelBn: 'ওভারভিউ', icon: <BarChart3 size={16} /> },
      { key: 'catalog', labelEn: 'Catalog', labelBn: 'ক্যাটালগ', icon: <FolderTree size={16} /> },
    ],
  },
  {
    titleEn: 'Operations',
    titleBn: 'অপারেশনস',
    items: [
      { key: 'stock', labelEn: 'Stock Vault', labelBn: 'স্টক ভল্ট', icon: <Database size={16} /> },
      { key: 'orders', labelEn: 'Orders', labelBn: 'অর্ডার', icon: <ShoppingBag size={16} /> },
      { key: 'transactions', labelEn: 'Fund History', labelBn: 'লেনদেন / ফান্ড', icon: <Wallet size={16} /> },
      { key: 'requests', labelEn: 'Requests', labelBn: 'রিকোয়েস্ট', icon: <HelpCircle size={16} /> },
    ],
  },
  {
    titleEn: 'Configuration',
    titleBn: 'কনফিগারেশন',
    items: [
      { key: 'announcements', labelEn: 'Announcements', labelBn: 'ঘোষণা', icon: <Megaphone size={16} /> },
      { key: 'branding', labelEn: 'Branding', labelBn: 'ব্র্যান্ডিং', icon: <Palette size={16} /> },
    ],
  },
];

const ALL_TABS = NAV_GROUPS.flatMap((g) => g.items);

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-box">
        <div
          className="flex items-center justify-between px-4 py-3.5 sm:px-5 sm:py-4"
          style={{ borderBottom: '1px solid var(--line)' }}
        >
          <span className="text-sm font-semibold truncate pr-2" style={{ color: 'var(--text)' }}>
            {title}
          </span>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors shrink-0"
            style={{
              background: 'var(--glass)',
              border: '1px solid var(--line-2)',
              color: 'var(--text-mute)',
            }}
          >
            <X size={15} />
          </button>
        </div>
        <div className="p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

function isSafeImageUrl(url: string): boolean {
  return isSafeActionUrl(url);
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.625rem 0.875rem',
  background: 'var(--input-bg)',
  border: '1px solid var(--line-2)',
  borderRadius: 10,
  color: 'var(--text)',
  fontSize: '0.84rem',
  outline: 'none',
};

const textareaStyle: React.CSSProperties = {
  ...inputStyle,
  resize: 'vertical',
  minHeight: 120,
  lineHeight: 1.55,
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium" style={{ color: 'var(--text-mute)' }}>
        {label}
      </label>
      {children}
    </div>
  );
}

export default function AdminDashboard() {
  const { user, dbUser, siteSettings, fetchSiteSettings } = useAuth();
  const { showSuccess, showError } = useToast();
  const { theme, toggleTheme } = useTheme();
  const { lang, toggle: toggleLang } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    categoryId: routeCategoryId,
    productId: routeProductId,
    tab: routeTab,
  } = useParams<{ categoryId?: string; productId?: string; tab?: string }>();
  const notificationBadge = useNotificationBadge();

  const isBn = lang === 'bn';

  useEffect(() => {
    if (dbUser && dbUser.role !== 'admin') {
      showError('Unauthorized');
      navigate('/');
    }
  }, [dbUser, navigate, showError]);

  const resolveTabFromLocation = (): Tab => {
    if (location.pathname.startsWith('/admin/catalog')) return 'catalog';
    if (routeTab === 'products' || routeTab === 'categories' || routeTab === 'packages') {
      return 'catalog';
    }
    if (routeTab && ALL_TABS.some((t) => t.key === routeTab)) return routeTab as Tab;
    return 'overview';
  };

  const [activeTab, setActiveTab] = useState<Tab>(resolveTabFromLocation);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    setActiveTab(resolveTabFromLocation());
  }, [location.pathname, routeTab]);

  const goTab = (tab: Tab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    if (tab === 'overview') navigate('/admin');
    else if (tab === 'catalog') navigate('/admin/catalog');
    else navigate(`/admin/${tab}`);
  };

  // Core data
  const [products, setProducts] = useState<Product[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [bundles, setBundles] = useState<CustomBundle[]>([]);
  const [stockItems, setStockItems] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [topupSessions, setTopupSessions] = useState<TopupWithUser[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<TransactionWithUser[]>([]);
  const [requests, setRequests] = useState<(StockReqType & { users?: { email?: string } })[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [brandName, setBrandName] = useState('');
  const [brandLogo, setBrandLogo] = useState('');
  const [brandColor, setBrandColor] = useState('#10b981');
  const [supportPhone, setSupportPhone] = useState(DEFAULT_SUPPORT_PHONE);
  const [payoutTutorial, setPayoutTutorial] = useState('');
  const [launcherIconStyle, setLauncherIconStyle] = useState('default');
  const [launcherIconUrl, setLauncherIconUrl] = useState('');
  const [uploadingLauncherIcon, setUploadingLauncherIcon] = useState(false);
  const [otaVersionCode, setOtaVersionCode] = useState('');
  const [otaMinVersionCode, setOtaMinVersionCode] = useState('');
  const [otaVersionName, setOtaVersionName] = useState('');
  const [otaApkUrl, setOtaApkUrl] = useState('');
  const [otaChangelog, setOtaChangelog] = useState('');
  const [otaForceUpdate, setOtaForceUpdate] = useState(false);
  const [savingOta, setSavingOta] = useState(false);
  const [processingManualId, setProcessingManualId] = useState<string | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<{ url: string; title: string } | null>(null);

  // Search & filter states
  const [stockSearch, setStockSearch] = useState('');
  const [stockPkgFilter, setStockPkgFilter] = useState('all');
  const [stockStatusFilter, setStockStatusFilter] = useState<'all' | 'free' | 'sold'>('all');
  const [stockTypeFilter, setStockTypeFilter] = useState<'all' | 'key' | 'credentials' | 'custom'>('all');
  const [stockViewMode, setStockViewMode] = useState<'grouped' | 'list'>('grouped');
  const [revealedStockIds, setRevealedStockIds] = useState<Record<string, boolean>>({});
  const [revealAllStock, setRevealAllStock] = useState(false);
  const [selectedStockIds, setSelectedStockIds] = useState<string[]>([]);
  const [expandedStockGroups, setExpandedStockGroups] = useState<Record<string, boolean>>({});
  const [copiedStockId, setCopiedStockId] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab !== 'stock') {
      setRevealedStockIds({});
      setRevealAllStock(false);
      setSelectedStockIds([]);
    }
  }, [activeTab]);

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'completed' | 'pending' | 'cancelled'>('all');

  const [ledgerSearch, setLedgerSearch] = useState('');

  const [reqSearch, setReqSearch] = useState('');
  const [reqStatusFilter, setReqStatusFilter] = useState<'all' | 'pending' | 'done'>('pending');

  // Product modal
  const [showProd, setShowProd] = useState(false);
  const [editProd, setEditProd] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pCat, setPCat] = useState('');
  const [pImg, setPImg] = useState('');
  const [pActive, setPActive] = useState(true);
  const [pSort, setPSort] = useState(0);
  const [pMaint, setPMaint] = useState(false);
  const [pMaintNote, setPMaintNote] = useState('');
  const [pAppUrl, setPAppUrl] = useState('');
  const [pAppLabel, setPAppLabel] = useState('');
  const [pSetupGuide, setPSetupGuide] = useState('');
  const [pResources, setPResources] = useState<ProductResource[]>([]);
  const [showThumbBackupUrl, setShowThumbBackupUrl] = useState(false);
  const [showModalAppBackupUrl, setShowModalAppBackupUrl] = useState(false);

  // Media & Resource upload state (Cloudflare Worker / R2 + standalone APK fallback)
  const [storageInfo, setStorageInfo] = useState<{
    configured: boolean;
    mode?: 'worker' | 'r2' | 'local';
    bucket: string;
    hasPublicUrl: boolean;
  } | null>(null);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingModalApp, setUploadingModalApp] = useState(false);

  // Package modal
  const [showPkg, setShowPkg] = useState(false);
  const [editPkg, setEditPkg] = useState<Package | null>(null);
  const [kgProd, setKgProd] = useState('');
  const [kgDurationVal, setKgDurationVal] = useState<number>(30);
  const [kgDurationUnit, setKgDurationUnit] = useState<DurationUnit>('days');
  const [kgPrice, setKgPrice] = useState(0);
  const [kgActive, setKgActive] = useState(true);
  const [kgMaint, setKgMaint] = useState(false);
  const [kgMaintNote, setKgMaintNote] = useState('');

  // Category modal
  const [showCat, setShowCat] = useState(false);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catSort, setCatSort] = useState(0);
  const [catMaint, setCatMaint] = useState(false);
  const [catMaintNote, setCatMaintNote] = useState('');

  // Stock modal
  const [showStock, setShowStock] = useState(false);
  const [skPkg, setSkPkg] = useState('');
  const [skType, setSkType] = useState<'key' | 'credentials' | 'custom'>('key');
  const [skKey, setSkKey] = useState('');
  const [skUser, setSkUser] = useState('');
  const [skPass, setSkPass] = useState('');
  const [skBulk, setSkBulk] = useState('');
  const [skBulkMode, setSkBulkMode] = useState(false);
  const [showModalSecret, setShowModalSecret] = useState(false);

  // Announcement & Server Push modal
  const [showAnn, setShowAnn] = useState(false);
  const [editAnn, setEditAnn] = useState<Announcement | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annType, setAnnType] = useState<'info' | 'warning' | 'emergency'>('info');
  const [annActive, setAnnActive] = useState(true);
  const [annPushNow, setAnnPushNow] = useState(true);
  const [annTargetPath, setAnnTargetPath] = useState('/');
  const [annImageUrl, setAnnImageUrl] = useState('');
  const [annCopyText, setAnnCopyText] = useState('');
  const [annCopyLabel, setAnnCopyLabel] = useState('');
  const [annAudience, setAnnAudience] = useState<'all' | 'android' | 'web' | 'user'>('all');
  const [annTargetUserQuery, setAnnTargetUserQuery] = useState('');
  const [pushSending, setPushSending] = useState(false);
  const [pushStatus, setPushStatus] = useState<{
    fcmConfigured: boolean;
    fcmProjectId: string | null;
    webPushConfigured: boolean;
    registeredAndroidCount: number;
    registeredWebPushCount: number;
    uniqueUsersCount: number;
    recentDeliveries: {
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
    }[];
  } | null>(null);

  // In-app confirmation modal (avoids blocked window.confirm in iframes/WebViews)
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const getNextAvailableDuration = (productId: string, unit: DurationUnit): number => {
    const used = new Set(
      packages
        .filter((pk) => pk.product_id === productId)
        .map((pk) => getPackageDuration(pk))
        .filter((d) => d.unit === unit)
        .map((d) => d.value)
    );
    const standard = unit === 'hours' ? [1, 2, 6, 12, 24] : [30, 7, 15, 3, 1];
    const free = standard.find((v) => !used.has(v));
    if (free !== undefined) return free;
    let candidate = unit === 'hours' ? 1 : 30;
    while (used.has(candidate)) candidate += 1;
    return candidate;
  };

  const conflictingPkg = useMemo(() => {
    if (!showPkg || !kgProd) return null;
    return (
      packages.find((pk) => {
        if (pk.product_id !== kgProd || pk.id === editPkg?.id) return false;
        const d = getPackageDuration(pk);
        return d.unit === kgDurationUnit && d.value === Number(kgDurationVal);
      }) || null
    );
  }, [showPkg, kgProd, kgDurationVal, kgDurationUnit, packages, editPkg]);

  const currentPkgDurLabel = formatDurationFull(
    { duration_value: kgDurationVal, duration_unit: kgDurationUnit },
    isBn
  );
  const currentPkgDurShort = formatDurationShort({
    duration_value: kgDurationVal,
    duration_unit: kgDurationUnit,
  });

  const formatDbError = (err: any, fallback: string): string => {
    const msg = String(err?.message || err?.details || fallback || 'Operation failed');
    if (
      /column .* does not exist/i.test(msg) ||
      /schema cache/i.test(msg) ||
      /PGRST204/i.test(String(err?.code || ''))
    ) {
      return formatMissingMigrationError(err, fallback);
    }
    if (err?.code === '23514' || /check constraint/i.test(msg)) {
      return isBn
        ? 'ঘণ্টার প্যাকেজ সেভ করতে Supabase SQL Editor-এ supabase_package_hours_migration.sql স্ক্রিপ্টটি একবার রান করুন।'
        : 'To store hourly packages in your database constraint setup, please run supabase_package_hours_migration.sql in Supabase SQL Editor.';
    }
    if (
      msg.includes('packages_product_id_days_key') ||
      msg.includes('packages_product_id_duration_key') ||
      (err?.code === '23505' && msg.includes('packages'))
    ) {
      return isBn
        ? `এই প্রোডাক্টে ${currentPkgDurLabel} এর প্যাকেজ আগে থেকেই আছে। অনুগ্রহ করে আগেরটি Edit করুন অথবা ভিন্ন Duration দিন।`
        : `This product already has a ${currentPkgDurLabel} package. Edit that package or choose a different duration.`;
    }
    if (err?.code === '23503' || msg.toLowerCase().includes('foreign key constraint')) {
      return isBn
        ? 'এই আইটেমটির সাথে অন্য রেকর্ড (প্যাকেজ/অর্ডার/স্টক) যুক্ত থাকায় ডিলিট করা যাচ্ছে না। আগে সেগুলো সরান বা Hidden রাখুন।'
        : 'Cannot delete because linked records (packages, stock, or orders) reference this item. Remove linked items first or set it Hidden.';
    }
    if (err?.code === '42501' || msg.toLowerCase().includes('row-level security')) {
      return isBn
        ? 'ডাটাবেজ পারমিশন (RLS) দ্বারা ব্লক হয়েছে। নিশ্চিত করুন আপনার অ্যাকাউন্টটি Supabase-এ admin এবং RLS policy চালু আছে।'
        : 'Blocked by Supabase Row-Level Security (RLS). Confirm your account has admin role and UPDATE/DELETE policies are enabled.';
    }
    return msg;
  };

  useEffect(() => {
    if (!dbUser || dbUser.role !== 'admin') return;
    (async () => {
      setLoading(true);
      try {
        const [
          { data: p },
          { data: pk },
          { data: s },
          { data: o },
          { data: r },
          { data: ss },
          { data: cats },
          { data: anns },
          { data: bnds },
          { data: topups },
          { data: txns },
          { data: usrList },
        ] = await Promise.all([
          supabase.from('products').select('*').order('sort_order', { ascending: true }),
          supabase.from('packages').select('*'),
          supabase
            .from('stock_items')
            .select('*, packages:package_id(*, products:product_id(name))')
            .order('created_at', { ascending: false }),
          supabase
            .from('orders')
            .select('id,user_id,source,amount_paid,status:stat,created_at,users:user_id(email)')
            .order('created_at', { ascending: false }),
          supabase
            .from('stock_requests')
            .select('*, users:user_id(email)')
            .order('created_at', { ascending: false }),
          supabase.from('site_settings').select('*'),
          supabase.from('categories').select('*').order('sort_order', { ascending: true }),
          supabase.from('announcements').select('*').order('created_at', { ascending: false }),
          supabase.from('custom_bundles').select('*').order('created_at', { ascending: false }),
          supabase.from('topup_sessions').select('*').order('created_at', { ascending: false }),
          supabase.from('transactions').select('*').order('created_at', { ascending: false }),
          supabase.from('users').select('id,email,display_name'),
        ]);

        const userEmailMap = new Map<string, string>();
        (usrList || []).forEach((u: any) => {
          if (u?.id) userEmailMap.set(u.id, u.email || u.display_name || '');
        });

        setProducts(p || []);
        setPackages(pk || []);
        setBundles((bnds as CustomBundle[]) || []);
        setStockItems(s || []);
        setOrders(o || []);
        setTopupSessions(
          ((topups as any[]) || []).map((t) => ({
            ...t,
            user_email: t.users?.email || userEmailMap.get(t.user_id) || '',
          }))
        );
        setWalletTransactions(
          ((txns as any[]) || []).map((tx) => ({
            ...tx,
            user_email: tx.users?.email || userEmailMap.get(tx.user_id) || '',
          }))
        );
        setRequests(r || []);
        setCategories(cats || []);
        setAnnouncements(anns || []);

        if (ss?.length) {
          const applyOtaRaw = (raw: unknown) => {
            if (!raw) return;
            try {
              const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
              if (obj && typeof obj === 'object') {
                setOtaVersionCode((obj as any).versionCode ? String((obj as any).versionCode) : '');
                setOtaMinVersionCode((obj as any).minVersionCode ? String((obj as any).minVersionCode) : '');
                setOtaVersionName(String((obj as any).versionName || ''));
                setOtaApkUrl(String((obj as any).apkUrl || ''));
                setOtaChangelog(String((obj as any).changelog || ''));
                setOtaForceUpdate(Boolean((obj as any).forceUpdate));
              }
            } catch {}
          };
          const row = ss[0];
          if ('site_name' in row) {
            setBrandName(row.site_name || '');
            setBrandLogo(row.site_logo_url || '');
            setBrandColor(row.primary_color || '#10b981');
            setSupportPhone((row as any).support_phone || DEFAULT_SUPPORT_PHONE);
            setPayoutTutorial((row as any).payout_tutorial || '');
            setLauncherIconStyle((row as any).launcher_icon_style || 'default');
            setLauncherIconUrl((row as any).launcher_icon_url || '');
            applyOtaRaw((row as any).app_update_config);
          } else {
            ss.forEach((x: any) => {
              if (x.key === 'site_name') setBrandName(x.value || '');
              if (x.key === 'site_logo_url') setBrandLogo(x.value || '');
              if (x.key === 'primary_color') setBrandColor(x.value || '#10b981');
              if (x.key === 'support_phone') setSupportPhone(x.value || DEFAULT_SUPPORT_PHONE);
              if (x.key === 'payout_tutorial') setPayoutTutorial(x.value || '');
              if (x.key === 'launcher_icon_style') setLauncherIconStyle(x.value || 'default');
              if (x.key === 'launcher_icon_url') setLauncherIconUrl(x.value || '');
              if (x.key === 'app_update_config') applyOtaRaw(x.value);
            });
          }
        }

        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (session?.access_token) {
            const [stRes, pushRes] = await Promise.all([
              fetch('/api/storage-status', {
                headers: { Authorization: `Bearer ${session.access_token}` },
              }),
              fetch('/api/admin/notification-status', {
                headers: { Authorization: `Bearer ${session.access_token}` },
              }),
            ]);
            if (stRes.ok) {
              const stJson = await stRes.json();
              setStorageInfo(stJson);
            }
            if (pushRes.ok) {
              const pushJson = await pushRes.json();
              setPushStatus(pushJson);
            }
          }
        } catch {
          // Non-blocking storage / push status check
        }
      } catch {
        showError('Failed to load admin data');
      } finally {
        setLoading(false);
      }
    })();
  }, [dbUser, reload, showError]);

  const handleImageUpload = async (file: File | undefined, target: 'product' | 'logo' | 'launcher_icon') => {
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      showError(isBn ? 'শুধু PNG, JPG, WEBP বা GIF ছবি আপলোড করা যাবে' : 'Only PNG, JPG, WEBP, or GIF images are allowed');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showError(isBn ? 'ছবির সাইজ ১০ MB এর কম হতে হবে' : 'Image must be 10 MB or smaller');
      return;
    }

    const applyImageUrl = (url: string) => {
      if (target === 'product') setPImg(url);
      else if (target === 'launcher_icon') setLauncherIconUrl(url);
      else setBrandLogo(url);
    };

    const setBusy =
      target === 'product'
        ? setUploadingThumb
        : target === 'launcher_icon'
          ? setUploadingLauncherIcon
          : setUploadingLogo;
    setBusy(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.access_token) {
        try {
          const formData = new FormData();
          formData.append('file', file);
          const res = await fetch('/api/upload-thumbnail', {
            method: 'POST',
            headers: { Authorization: `Bearer ${session.access_token}` },
            body: formData,
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data?.url) {
            applyImageUrl(data.url);
            const sizeLabel =
              typeof data.processedBytes === 'number'
                ? ` (${Math.max(1, Math.round(data.processedBytes / 1024))} KB WebP)`
                : ' (WebP)';
            showSuccess(
              isBn
                ? `WebP${sizeLabel} হিসেবে আপলোড হয়েছে! ডাটাবেজে রাখতে Save করুন।`
                : `Uploaded${sizeLabel}! Save changes to store in DB.`
            );
            return;
          }
        } catch {
          // Standalone APK or R2 unavailable -> use compressed WebP data URL fallback
        }
      }

      const dataUrl = await compressImageToWebpDataUrl(file, target === 'launcher_icon' ? 512 : 960, 0.82);
      applyImageUrl(dataUrl);
      showSuccess(
        isBn
          ? 'ছবি WebP হিসেবে প্রসেস হয়েছে! ডাটাবেজে সংরক্ষণ করতে Save করুন।'
          : 'Image compressed to WebP! Click Save to persist in DB.'
      );
    } catch (err: any) {
      showError(err?.message || 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const handleResourceUpload = async (file: File): Promise<UploadedResourceResult | null> => {
    if (file.size > 150 * 1024 * 1024) {
      showError(isBn ? 'ফাইলের সাইজ ১৫০ MB এর কম হতে হবে' : 'File must be 150 MB or smaller');
      return null;
    }
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.access_token) {
        try {
          const formData = new FormData();
          formData.append('file', file);
          const res = await fetch('/api/upload-resource', {
            method: 'POST',
            headers: { Authorization: `Bearer ${session.access_token}` },
            body: formData,
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data?.url) {
            showSuccess(
              data.storage === 'worker' || data.storage === 'r2'
                ? isBn
                  ? `"${data.fileName || file.name}" R2 (${storageInfo?.bucket || 'hacksekker'})-তে আপলোড হয়েছে! Save করুন।`
                  : `Uploaded "${data.fileName || file.name}" to R2 (${storageInfo?.bucket || 'hacksekker'})! Save to store.`
                : isBn
                  ? `"${data.fileName || file.name}" স্টোরেজে আপলোড হয়েছে! Save করুন।`
                  : `Uploaded "${data.fileName || file.name}" to storage! Save to store.`
            );
            return {
              url: data.url,
              fileName: data.fileName || file.name,
              bytes: data.bytes,
              storage: data.storage,
            };
          }
        } catch {
          // Standalone APK fallback handled below
        }
      }

      if (file.type.startsWith('image/')) {
        const dataUrl = await compressImageToWebpDataUrl(file, 1080, 0.8);
        showSuccess(
          isBn
            ? `"${file.name}" অপটিমাইজ হয়ে যুক্ত হয়েছে! Save করুন।`
            : `Image "${file.name}" attached! Click Save Resources.`
        );
        return { url: dataUrl, fileName: file.name, storage: 'inline-webp' };
      }

      if (file.size <= 600_000) {
        const dataUrl = await readSmallFileAsDataUrl(file, 600_000);
        showSuccess(
          isBn
            ? `"${file.name}" অ্যাটাচ হয়েছে! Save করুন।`
            : `File "${file.name}" attached! Click Save Resources.`
        );
        return { url: dataUrl, fileName: file.name, bytes: file.size, storage: 'inline-file' };
      }

      showError(
        isBn
          ? '৬০০ KB-এর বড় ফাইল সরাসরি অ্যাটাচ করতে R2 সার্ভার প্রয়োজন অথবা Backup Link ব্যবহার করুন।'
          : 'Files over 600 KB require R2 server upload or a Backup URL link.'
      );
      return null;
    } catch (err: any) {
      showError(err?.message || 'Resource upload failed');
      return null;
    }
  };

  // Derived metrics
  const stockCountByPkg = useMemo(() => {
    const map: Record<string, number> = {};
    stockItems.forEach((s) => {
      if (!s.is_sold) {
        map[s.package_id] = (map[s.package_id] || 0) + 1;
      }
    });
    return map;
  }, [stockItems]);

  const stats = useMemo(
    () => ({
      revenue: orders
        .filter((o) => o.status === 'completed')
        .reduce((sum, o) => sum + (isNaN(Number(o.amount_paid)) ? 0 : Number(o.amount_paid)), 0),
      products: products.filter((p) => p.is_active).length,
      available: stockItems.filter((s) => !s.is_sold).length,
      sold: stockItems.filter((s) => s.is_sold).length,
      orders: orders.length,
      pending: requests.filter((r) => r.stat === 'pending').length,
    }),
    [products, stockItems, orders, requests]
  );

  const lowStockPackages = useMemo(() => {
    return packages
      .filter((pk) => pk.is_active && (stockCountByPkg[pk.id] || 0) <= 2)
      .map((pk) => ({
        ...pk,
        available: stockCountByPkg[pk.id] || 0,
        product: products.find((p) => p.id === pk.product_id),
      }))
      .sort((a, b) => a.available - b.available);
  }, [packages, products, stockCountByPkg]);

  // Filtered datasets

  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return stockItems.filter((s) => {
      const val = getRawStockSecret(s);
      const prodName = s.packages?.products?.name || '';
      const durLabel = formatDurationFull(s.packages, false);
      const matchSearch =
        !q ||
        val.toLowerCase().includes(q) ||
        prodName.toLowerCase().includes(q) ||
        durLabel.toLowerCase().includes(q) ||
        String(s.item_type || '').toLowerCase().includes(q);
      const matchPkg = stockPkgFilter === 'all' || s.package_id === stockPkgFilter;
      const matchStatus =
        stockStatusFilter === 'all' ||
        (stockStatusFilter === 'free' ? !s.is_sold : s.is_sold);
      const matchType = stockTypeFilter === 'all' || s.item_type === stockTypeFilter;
      return matchSearch && matchPkg && matchStatus && matchType;
    });
  }, [stockItems, stockSearch, stockPkgFilter, stockStatusFilter, stockTypeFilter]);

  const stockHealthStats = useMemo(() => {
    const activePkgs = packages.filter((pk) => pk.is_active);
    const outOfStockCount = activePkgs.filter((pk) => (stockCountByPkg[pk.id] || 0) === 0).length;
    const lowStockCount = activePkgs.filter((pk) => {
      const c = stockCountByPkg[pk.id] || 0;
      return c > 0 && c <= 2;
    }).length;
    return { outOfStockCount, lowStockCount };
  }, [packages, stockCountByPkg]);

  const stockPackageGroups = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    const sortedPkgs = sortPackagesByDuration(packages).sort((a, b) => {
      const pa = products.find((p) => p.id === a.product_id)?.name || '';
      const pb = products.find((p) => p.id === b.product_id)?.name || '';
      return pa.localeCompare(pb);
    });

    return sortedPkgs
      .map((pk) => {
        const prod = products.find((p) => p.id === pk.product_id);
        const items = filteredStock.filter((s) => s.package_id === pk.id);
        const allForPkg = stockItems.filter((s) => s.package_id === pk.id);
        const freeCount = allForPkg.filter((s) => !s.is_sold).length;
        const soldCount = allForPkg.filter((s) => s.is_sold).length;
        return {
          pkg: pk,
          product: prod,
          items,
          freeCount,
          soldCount,
          totalCount: allForPkg.length,
        };
      })
      .filter((g) => {
        if (stockPkgFilter !== 'all' && g.pkg.id !== stockPkgFilter) return false;
        if (q) {
          const prodMatch = (g.product?.name || '').toLowerCase().includes(q);
          const durMatch = formatDurationFull(g.pkg, false).toLowerCase().includes(q);
          return prodMatch || durMatch || g.items.length > 0;
        }
        if (stockStatusFilter === 'sold' || stockTypeFilter !== 'all') {
          return g.items.length > 0;
        }
        return true;
      });
  }, [packages, products, filteredStock, stockItems, stockPkgFilter, stockSearch, stockStatusFilter, stockTypeFilter]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchSearch =
        !orderSearch.trim() ||
        o.id.toLowerCase().includes(orderSearch.toLowerCase()) ||
        (o.users?.email || '').toLowerCase().includes(orderSearch.toLowerCase());
      const matchStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      const matchSearch =
        !reqSearch.trim() ||
        r.product_name.toLowerCase().includes(reqSearch.toLowerCase()) ||
        (r.note || '').toLowerCase().includes(reqSearch.toLowerCase()) ||
        (r.users?.email || '').toLowerCase().includes(reqSearch.toLowerCase());
      const matchStatus = reqStatusFilter === 'all' || r.stat === reqStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [requests, reqSearch, reqStatusFilter]);

  // Modal openers
  const openAddProd = (defaultCatName?: string) => {
    setEditProd(null);
    setPName('');
    setPDesc('');
    setPCat(defaultCatName || categories[0]?.name || '');
    setPImg('');
    setPActive(true);
    setPSort(0);
    setPMaint(false);
    setPMaintNote('');
    setPAppUrl('');
    setPAppLabel('');
    setPSetupGuide('');
    setPResources([]);
    setShowThumbBackupUrl(false);
    setShowModalAppBackupUrl(false);
    setShowProd(true);
  };

  const openEditProd = (p: Product) => {
    setEditProd(p);
    setPName(p.name);
    setPDesc(p.description || '');
    setPCat(p.category);
    setPImg(p.image_url || '');
    setPActive(p.is_active);
    setPSort(p.sort_order);
    setPMaint(Boolean(p.is_maintenance));
    setPMaintNote(p.maintenance_note || '');
    setPAppUrl(p.app_download_url || '');
    setPAppLabel(p.app_download_label || '');
    setPSetupGuide(p.setup_guide || '');
    setPResources(normalizeProductResources(p.resources));
    setShowThumbBackupUrl(false);
    setShowModalAppBackupUrl(false);
    setShowProd(true);
  };

  const openAddPkg = (preselectedProductId?: string) => {
    const targetProd = preselectedProductId || products[0]?.id || '';
    setEditPkg(null);
    setKgProd(targetProd);
    setKgDurationUnit('days');
    setKgDurationVal(getNextAvailableDuration(targetProd, 'days'));
    setKgPrice(0);
    setKgActive(true);
    setKgMaint(false);
    setKgMaintNote('');
    setShowPkg(true);
  };

  const openEditPkgModal = (pk: Package) => {
    const d = getPackageDuration(pk);
    setEditPkg(pk);
    setKgProd(pk.product_id);
    setKgDurationUnit(d.unit);
    setKgDurationVal(d.value || 1);
    setKgPrice(Number(pk.price));
    setKgActive(pk.is_active);
    setKgMaint(Boolean(pk.is_maintenance));
    setKgMaintNote(pk.maintenance_note || '');
    setShowPkg(true);
  };

  const openAddStock = (preselectedPackageId?: string, bulk = false) => {
    setSkPkg(preselectedPackageId || packages[0]?.id || '');
    setSkType('key');
    setSkKey('');
    setSkUser('');
    setSkPass('');
    setSkBulk('');
    setSkBulkMode(bulk);
    setShowStock(true);
  };

  const openAddCat = () => {
    setCatName('');
    setCatSlug('');
    setCatSort(0);
    setCatMaint(false);
    setCatMaintNote('');
    setShowCat(true);
  };

  const openAddAnn = () => {
    setEditAnn(null);
    setAnnTitle('');
    setAnnMessage('');
    setAnnType('info');
    setAnnActive(true);
    setAnnPushNow(true);
    setAnnTargetPath('/');
    setAnnImageUrl('');
    setAnnCopyText('');
    setAnnCopyLabel('');
    setAnnAudience('all');
    setAnnTargetUserQuery('');
    setShowAnn(true);
  };

  // CRUD handlers
  const saveProd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) {
      showError('Product name required');
      return;
    }
    if (pImg.trim() && !isSafeImageUrl(pImg)) {
      showError('Image URL must start with https://, http://, /api/media/, or safe image data URL');
      return;
    }
    if (pAppUrl.trim() && !isSafeActionUrl(pAppUrl)) {
      showError(
        isBn
          ? 'App Download লিংক অবশ্যই https://, http:// বা / দিয়ে শুরু হতে হবে'
          : 'App Download URL must start with https://, http://, or /'
      );
      return;
    }
    try {
      const resolvedCat = pCat || categories[0]?.name || 'General';
      const pl: Record<string, any> = {
        name: pName.trim(),
        description: pDesc,
        category: resolvedCat,
        image_url: pImg.trim(),
        is_active: pActive,
        sort_order: Number(pSort) || 0,
      };
      const supportsExtendedProdCols =
        (editProd && 'is_maintenance' in editProd) ||
        (products[0] && 'is_maintenance' in products[0]);
      if (
        supportsExtendedProdCols ||
        pMaint ||
        Boolean(pMaintNote.trim()) ||
        Boolean(pAppUrl.trim()) ||
        Boolean(pAppLabel.trim()) ||
        Boolean(pSetupGuide.trim()) ||
        pResources.length > 0
      ) {
        pl.is_maintenance = pMaint;
        pl.maintenance_note = pMaintNote.trim();
        pl.app_download_url = pAppUrl.trim();
        pl.app_download_label = pAppLabel.trim();
        pl.setup_guide = pSetupGuide;
        pl.resources = pResources;
      }
      const supportsCategoryId =
        (editProd && 'category_id' in editProd) || (products[0] && 'category_id' in products[0]);
      if (supportsCategoryId) {
        const matchedCat = categories.find((c) => c.name === resolvedCat);
        if (matchedCat) pl.category_id = matchedCat.id;
      }

      if (editProd) {
        const { data, error } = await supabase
          .from('products')
          .update(pl)
          .eq('id', editProd.id)
          .select('id');
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error(
            isBn
              ? 'কোনো রো আপডেট হয়নি — Supabase RLS পারমিশন বা আপনার admin রোল চেক করুন।'
              : 'No rows updated — blocked by Supabase RLS policy or missing admin role.'
          );
        }
        showSuccess('Product updated');
      } else {
        const { data, error } = await supabase.from('products').insert([pl]).select('id');
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('Insert failed — no record returned from database.');
        }
        showSuccess('Product added');
      }
      setShowProd(false);
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to save product'));
    }
  };

  const toggleProd = async (id: string, cur: boolean) => {
    try {
      const { data, error } = await supabase
        .from('products')
        .update({ is_active: !cur })
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Permission denied (0 rows updated). Check Supabase RLS policies.');
      }
      showSuccess(`Product ${!cur ? 'activated' : 'hidden'}`);
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to update product status'));
    }
  };

  const delProd = (id: string) => {
    const prod = products.find((p) => p.id === id);
    const linkedPkgs = packages.filter((pk) => pk.product_id === id);
    setConfirmDialog({
      title: isBn ? 'প্রোডাক্ট ডিলিট / হাইড করুন' : 'Delete or Archive Product',
      message:
        linkedPkgs.length > 0
          ? isBn
            ? `"${prod?.name || 'Product'}" এর সাথে ${linkedPkgs.length}টি প্যাকেজ যুক্ত আছে। যদি অর্ডার বা স্টক থাকে তবে ডিলিট না করে স্বয়ংক্রিয়ভাবে Hidden (is_active = false) করে দেওয়া হবে যাতে অর্ডার রেকর্ড নষ্ট না হয়।`
            : `"${prod?.name || 'Product'}" has ${linkedPkgs.length} linked package(s). If stock or orders reference it, it will be safely archived (is_active = false) instead of deleted.`
          : isBn
            ? `আপনি কি নিশ্চিতভাবে "${prod?.name || 'Product'}" ডিলিট করতে চান?`
            : `Are you sure you want to delete "${prod?.name || 'this product'}"?`,
      confirmLabel: linkedPkgs.length > 0 ? (isBn ? 'ডিলিট / হাইড করুন' : 'Remove / Archive') : isBn ? 'ডিলিট করুন' : 'Delete',
      onConfirm: async () => {
        const { data, error } = await supabase.from('products').delete().eq('id', id).select('id');
        if (error) {
          if (error.code === '23503' || String(error.message).toLowerCase().includes('foreign key')) {
            const { data: hiddenData, error: hideErr } = await supabase
              .from('products')
              .update({ is_active: false })
              .eq('id', id)
              .select('id');
            if (hideErr) throw hideErr;
            if (!hiddenData || hiddenData.length === 0) {
              throw new Error('Permission denied (0 rows updated). Check Supabase RLS.');
            }
            if (linkedPkgs.length > 0) {
              await supabase.from('packages').update({ is_active: false }).eq('product_id', id);
            }
            showSuccess(
              isBn
                ? 'অর্ডার/স্টক লিংক থাকায় প্রোডাক্ট ডিলিট না করে Hidden করা হয়েছে।'
                : 'Product archived (is_active = false) safely to preserve linked packages & orders.'
            );
            setReload((r) => r + 1);
            return;
          }
          throw error;
        }
        if (!data || data.length === 0) {
          throw new Error('Permission denied or record not found (0 rows deleted). Check Supabase RLS.');
        }
        showSuccess('Deleted');
        setReload((r) => r + 1);
      },
    });
  };

  const savePkg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kgProd) {
      showError('Select a product');
      return;
    }
    const cleanDurationVal = Math.round(Number(kgDurationVal));
    if (!Number.isFinite(cleanDurationVal) || cleanDurationVal < 1) {
      showError(
        kgDurationUnit === 'hours'
          ? isBn
            ? 'সময় কমপক্ষে ১ ঘণ্টা হতে হবে'
            : 'Duration must be at least 1 hour'
          : isBn
            ? 'সময় কমপক্ষে ১ দিন হতে হবে'
            : 'Duration must be at least 1 day'
      );
      return;
    }
    if (editPkg && conflictingPkg) {
      showError(
        isBn
          ? `এই প্রোডাক্টে ${currentPkgDurLabel} এর প্যাকেজ আগে থেকেই আছে — আগেরটি Edit করুন অথবা ভিন্ন সময় দিন।`
          : `This product already has a ${currentPkgDurLabel} package. Edit the existing one or choose a different duration.`
      );
      return;
    }
    try {
      const compatDays = encodeCompatDays(cleanDurationVal, kgDurationUnit);
      const basePayload: Record<string, any> = {
        product_id: kgProd,
        days: compatDays,
        price: Number(kgPrice) || 0,
        is_active: kgActive,
      };
      const supportsPkgMaint =
        (editPkg && 'is_maintenance' in editPkg) ||
        (packages[0] && 'is_maintenance' in packages[0]);
      if (supportsPkgMaint || kgMaint || Boolean(kgMaintNote.trim())) {
        basePayload.is_maintenance = kgMaint;
        basePayload.maintenance_note = kgMaintNote.trim();
      }

      const supportsDurationCols =
        (editPkg && ('duration_unit' in editPkg || 'duration_value' in editPkg)) ||
        packages.some((pk) => 'duration_unit' in pk || 'duration_value' in pk);

      const writePackage = async (withExplicitCols: boolean, overrideDays?: number) => {
        const pl = withExplicitCols
          ? {
              ...basePayload,
              ...(overrideDays !== undefined ? { days: overrideDays } : {}),
              duration_unit: kgDurationUnit,
              duration_value: cleanDurationVal,
            }
          : {
              ...basePayload,
              ...(overrideDays !== undefined ? { days: overrideDays } : {}),
            };

        if (editPkg) {
          return supabase.from('packages').update(pl).eq('id', editPkg.id).select('id');
        }
        return supabase
          .from('packages')
          .upsert([pl], {
            onConflict: withExplicitCols ? 'product_id,duration_unit,duration_value' : 'product_id,days',
          })
          .select('id');
      };

      const preferExplicit = supportsDurationCols || packages.length === 0;
      let usedExplicit = preferExplicit;
      let { data, error } = await writePackage(usedExplicit);

      // Transparent bidirectional fallback between upgraded schema and legacy `days` schema
      if (error) {
        const errCode = String(error?.code || '');
        const errMsg = String(error?.message || '');
        const missingDurationCol =
          usedExplicit &&
          (errCode === 'PGRST204' ||
            /duration_(unit|value)/i.test(errMsg) ||
            /42P10/.test(errCode) ||
            /no unique or exclusion constraint/i.test(errMsg));
        const missingLegacyConstraint =
          !usedExplicit &&
          (errCode === '42P10' || /no unique or exclusion constraint/i.test(errMsg));

        if (missingDurationCol) {
          usedExplicit = false;
          ({ data, error } = await writePackage(false));
        } else if (missingLegacyConstraint) {
          usedExplicit = true;
          ({ data, error } = await writePackage(true));
        }
      }

      // If a legacy CHECK (days > 0) constraint rejects negative hour encoding, retry with 10000 + hours
      if (
        error &&
        kgDurationUnit === 'hours' &&
        cleanDurationVal < 10000 &&
        (String(error?.code || '') === '23514' || /check constraint/i.test(String(error?.message || '')))
      ) {
        ({ data, error } = await writePackage(usedExplicit, 10000 + cleanDurationVal));
      }

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error(
          editPkg
            ? 'No rows updated — check Supabase RLS policies for packages.'
            : 'Upsert failed — no package record returned.'
        );
      }
      showSuccess(
        editPkg
          ? 'Package updated'
          : conflictingPkg
            ? 'Existing package updated in place'
            : 'Package saved'
      );
      setShowPkg(false);
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to save package'));
    }
  };

  const togglePkg = async (id: string, cur: boolean) => {
    try {
      const { data, error } = await supabase
        .from('packages')
        .update({ is_active: !cur })
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Permission denied (0 rows updated). Check Supabase RLS policies.');
      }
      showSuccess(`Package ${!cur ? 'activated' : 'deactivated'}`);
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to update package status'));
    }
  };

  const delPkg = (id: string) => {
    const hasLocalStock = stockItems.some((s) => s.package_id === id);
    setConfirmDialog({
      title: hasLocalStock
        ? isBn
          ? 'প্যাকেজ নিষ্ক্রিয় করুন'
          : 'Deactivate Package'
        : isBn
          ? 'প্যাকেজ ডিলিট করুন'
          : 'Delete Package',
      message: hasLocalStock
        ? isBn
          ? 'এই প্যাকেজে স্টক বা অর্ডার রেকর্ড থাকায় ডিলিট করলে লিংক ভেঙে যাবে। নিরাপদে এটি Inactive (is_active = false) করা হবে।'
          : 'This package has linked stock items or orders. Setting is_active = false keeps order & stock history intact.'
        : isBn
          ? 'ডিলিট করতে চান? অর্ডার/স্টক লিংক থাকলে নিরাপদে Inactive করে দেওয়া হবে।'
          : 'Delete this package? If orders or stock reference it, it will be safely deactivated (is_active = false).',
      confirmLabel: hasLocalStock ? (isBn ? 'Inactive করুন' : 'Deactivate') : isBn ? 'ডিলিট / নিষ্ক্রিয়' : 'Delete',
      onConfirm: async () => {
        if (hasLocalStock) {
          const { data, error } = await supabase
            .from('packages')
            .update({ is_active: false })
            .eq('id', id)
            .select('id');
          if (error) throw error;
          if (!data || data.length === 0) {
            throw new Error('Permission denied (0 rows updated).');
          }
          showSuccess(isBn ? 'প্যাকেজ নিষ্ক্রিয় (Inactive) করা হয়েছে' : 'Package deactivated (is_active = false)');
          setReload((r) => r + 1);
          return;
        }

        const { data, error } = await supabase.from('packages').delete().eq('id', id).select('id');
        if (error) {
          if (error.code === '23503' || String(error.message).toLowerCase().includes('foreign key')) {
            const { data: offData, error: offErr } = await supabase
              .from('packages')
              .update({ is_active: false })
              .eq('id', id)
              .select('id');
            if (offErr) throw offErr;
            if (!offData || offData.length === 0) {
              throw new Error('Permission denied (0 rows updated).');
            }
            showSuccess(
              isBn
                ? 'অর্ডার/বান্ডেল লিংক থাকায় ডিলিট না করে Inactive (is_active = false) করা হয়েছে।'
                : 'Package has existing orders/bundles — safely deactivated (is_active = false).'
            );
            setReload((r) => r + 1);
            return;
          }
          throw error;
        }
        if (!data || data.length === 0) {
          throw new Error('Permission denied or package not found (0 rows deleted).');
        }
        showSuccess('Deleted');
        setReload((r) => r + 1);
      },
    });
  };

  const saveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skPkg) {
      showError('Select a package');
      return;
    }
    try {
      if (skBulkMode) {
        const lines = skBulk
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (!lines.length) {
          showError('Enter stock values');
          return;
        }
        const ins = lines.map((v) =>
          skType === 'key' || skType === 'custom'
            ? { package_id: skPkg, item_type: skType, key_value: v, is_sold: false }
            : {
                package_id: skPkg,
                item_type: skType,
                username: v.split(/[:\s]+/)[0],
                password: v.split(/[:\s]+/)[1] || '',
                is_sold: false,
              }
        );
        const { error } = await supabase.from('stock_items').insert(ins);
        if (error) throw error;
        showSuccess(`${lines.length} items added`);
      } else {
        const pl: any = { package_id: skPkg, item_type: skType, is_sold: false };
        if (skType === 'key' || skType === 'custom') pl.key_value = skKey.trim();
        else {
          pl.username = skUser.trim();
          pl.password = skPass.trim();
        }
        const { error } = await supabase.from('stock_items').insert([pl]);
        if (error) throw error;
        showSuccess('Stock added');
      }
      setShowStock(false);
      setSkKey('');
      setSkUser('');
      setSkPass('');
      setSkBulk('');
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to save stock'));
    }
  };

  const delStock = (id: string) => {
    setConfirmDialog({
      title: isBn ? 'স্টক আইটেম ডিলিট করুন' : 'Delete Stock Item',
      message: isBn
        ? 'আপনি কি নিশ্চিতভাবে এই স্টক আইটেমটি ডিলিট করতে চান?'
        : 'Are you sure you want to delete this stock item?',
      confirmLabel: isBn ? 'ডিলিট করুন' : 'Delete',
      onConfirm: async () => {
        const { data, error } = await supabase.from('stock_items').delete().eq('id', id).select('id');
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('Permission denied or item not found (0 rows deleted).');
        }
        setSelectedStockIds((prev) => prev.filter((x) => x !== id));
        showSuccess('Deleted');
        setReload((r) => r + 1);
      },
    });
  };

  const bulkDeleteSelectedStock = () => {
    const validUnsoldIds = selectedStockIds.filter((id) => {
      const item = stockItems.find((s) => s.id === id);
      return item && !item.is_sold;
    });
    if (!validUnsoldIds.length) return;
    setConfirmDialog({
      title: isBn ? `${validUnsoldIds.length}টি স্টক ডিলিট করুন` : `Delete ${validUnsoldIds.length} Stock Items`,
      message: isBn
        ? `নির্বাচিত ${validUnsoldIds.length}টি অবিক্রিত স্টক আইটেম স্থায়ীভাবে ডিলিট হবে।`
        : `Permanently delete ${validUnsoldIds.length} selected unsold stock item(s)?`,
      confirmLabel: isBn ? 'সব ডিলিট করুন' : 'Delete Selected',
      onConfirm: async () => {
        const { data, error } = await supabase
          .from('stock_items')
          .delete()
          .in('id', validUnsoldIds)
          .select('id');
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('Permission denied or items not found.');
        }
        setSelectedStockIds([]);
        showSuccess(isBn ? `${data.length}টি ডিলিট হয়েছে` : `${data.length} items deleted`);
        setReload((r) => r + 1);
      },
    });
  };

  const isStockRevealed = (id: string) => revealAllStock || Boolean(revealedStockIds[id]);

  const toggleRevealStock = (id: string) => {
    if (revealAllStock) {
      // Switch to per-item mode keeping all other visible items revealed except this one
      const next: Record<string, boolean> = {};
      filteredStock.forEach((s) => {
        if (s.id !== id) next[s.id] = true;
      });
      setRevealAllStock(false);
      setRevealedStockIds(next);
      return;
    }
    setRevealedStockIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSelectStock = (id: string) => {
    setSelectedStockIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const copyStockValue = (id: string, val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedStockId(id);
    showSuccess(isBn ? 'ক্লিপবোর্ডে কপি হয়েছে' : 'Copied to clipboard');
    setTimeout(() => setCopiedStockId(null), 1500);
  };

  const doneReq = async (id: string) => {
    try {
      const { data, error } = await supabase
        .from('stock_requests')
        .update({ stat: 'done', updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Permission denied (0 rows updated).');
      }
      showSuccess('Marked done');
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to update request'));
    }
  };

  const saveCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      showError('Category name required');
      return;
    }
    const slug =
      catSlug.trim() ||
      catName
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '');
    try {
      const pl: Record<string, any> = {
        name: catName.trim(),
        slug,
        sort_order: Number(catSort),
        is_active: true,
      };
      const supportsCatMaint = categories[0] && 'is_maintenance' in categories[0];
      if (supportsCatMaint || catMaint || Boolean(catMaintNote.trim())) {
        pl.is_maintenance = catMaint;
        pl.maintenance_note = catMaintNote.trim();
      }
      const { error } = await supabase.from('categories').insert([pl]);
      if (error) throw error;
      showSuccess('Category added');
      setShowCat(false);
      setCatName('');
      setCatSlug('');
      setCatSort(0);
      setCatMaint(false);
      setCatMaintNote('');
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to add category'));
    }
  };

  const toggleCat = async (id: string, cur: boolean) => {
    try {
      const { data, error } = await supabase
        .from('categories')
        .update({ is_active: !cur })
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Permission denied (0 rows updated).');
      }
      showSuccess(`Category ${!cur ? 'enabled' : 'disabled'}`);
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to update category'));
    }
  };

  const toggleCatMaintenance = async (cat: Category, nextState: boolean, note?: string) => {
    try {
      const payload: Record<string, any> = { is_maintenance: nextState };
      if (note !== undefined) payload.maintenance_note = note.trim();
      const { data, error } = await supabase
        .from('categories')
        .update(payload)
        .eq('id', cat.id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Permission denied (0 rows updated). Check Supabase RLS policies.');
      }
      showSuccess(
        nextState
          ? isBn
            ? `${cat.name} মেইনটেন্যান্সে নেওয়া হয়েছে`
            : `${cat.name} placed in maintenance`
          : isBn
            ? `${cat.name} মেইনটেন্যান্স থেকে চালু হয়েছে`
            : `${cat.name} restored from maintenance`
      );
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to update category maintenance'));
    }
  };

  const toggleProdMaintenance = async (p: Product, nextState: boolean, note?: string) => {
    try {
      const payload: Record<string, any> = { is_maintenance: nextState };
      if (note !== undefined) payload.maintenance_note = note.trim();
      const { data, error } = await supabase
        .from('products')
        .update(payload)
        .eq('id', p.id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Permission denied (0 rows updated). Check Supabase RLS policies.');
      }
      showSuccess(
        nextState
          ? isBn
            ? `${p.name} মেইনটেন্যান্সে নেওয়া হয়েছে`
            : `${p.name} placed in maintenance`
          : isBn
            ? `${p.name} মেইনটেন্যান্স থেকে চালু হয়েছে`
            : `${p.name} restored from maintenance`
      );
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to update product maintenance'));
    }
  };

  const togglePkgMaintenance = async (pk: Package, nextState: boolean, note?: string) => {
    try {
      const payload: Record<string, any> = { is_maintenance: nextState };
      if (note !== undefined) payload.maintenance_note = note.trim();
      const { data, error } = await supabase
        .from('packages')
        .update(payload)
        .eq('id', pk.id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Permission denied (0 rows updated). Check Supabase RLS policies.');
      }
      const pkgDurShort = formatDurationShort(pk);
      showSuccess(
        nextState
          ? isBn
            ? `${pkgDurShort} প্যাকেজ মেইনটেন্যান্সে নেওয়া হয়েছে`
            : `${pkgDurShort} package placed in maintenance`
          : isBn
            ? `${pkgDurShort} প্যাকেজ চালু হয়েছে`
            : `${pkgDurShort} package restored from maintenance`
      );
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to update package maintenance'));
    }
  };

  const saveProductResources = async (
    productId: string,
    payload: {
      app_download_url: string;
      app_download_label: string;
      setup_guide: string;
      resources: ProductResource[];
    }
  ) => {
    if (payload.app_download_url && !isSafeActionUrl(payload.app_download_url)) {
      showError(
        isBn
          ? 'App Download লিংক অবশ্যই https://, http:// বা / দিয়ে শুরু হতে হবে'
          : 'App download URL must start with https://, http://, or /'
      );
      return;
    }
    for (const r of payload.resources) {
      if (!isSafeActionUrl(r.url)) {
        showError(
          isBn
            ? `"${r.label}" রিসোর্স লিংকটি নিরাপদ URL নয় (https:// বা http:// ব্যবহার করুন)`
            : `Resource "${r.label}" must use https://, http://, or /`
        );
        return;
      }
    }
    try {
      const { data, error } = await supabase
        .from('products')
        .update({
          app_download_url: payload.app_download_url,
          app_download_label: payload.app_download_label,
          setup_guide: payload.setup_guide,
          resources: payload.resources,
        })
        .eq('id', productId)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Permission denied (0 rows updated). Check Supabase RLS policies.');
      }
      showSuccess(
        isBn
          ? 'App ডাউনলোড ও রিসোর্স সেটআপ সংরক্ষিত হয়েছে'
          : 'App download & resource links saved'
      );
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to save product resources'));
    }
  };

  const delCat = (id: string) => {
    setConfirmDialog({
      title: isBn ? 'ক্যাটাগরি ডিলিট করুন' : 'Delete Category',
      message: isBn
        ? 'আপনি কি নিশ্চিতভাবে এই ক্যাটাগরি ডিলিট করতে চান?'
        : 'Are you sure you want to delete this category?',
      confirmLabel: isBn ? 'ডিলিট করুন' : 'Delete',
      onConfirm: async () => {
        const { data, error } = await supabase.from('categories').delete().eq('id', id).select('id');
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('Permission denied or category not found (0 rows deleted).');
        }
        showSuccess('Deleted');
        setReload((r) => r + 1);
      },
    });
  };

  const saveAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMessage.trim()) {
      showError('Title and message are required');
      return;
    }
    try {
      const pl = {
        title: annTitle.trim(),
        message: annMessage.trim(),
        type: annType,
        is_active: annActive,
      };
      if (editAnn) {
        const { data, error } = await supabase
          .from('announcements')
          .update(pl)
          .eq('id', editAnn.id)
          .select('id');
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('Permission denied (0 rows updated).');
        }
        showSuccess('Announcement updated');
      } else {
        const { error } = await supabase.from('announcements').insert([pl]);
        if (error) throw error;
        showSuccess('Announcement added');
      }

      if (annPushNow && annActive) {
        const channel =
          annType === 'emergency'
            ? 'pb_urgent'
            : annType === 'warning'
              ? 'pb_orders'
              : 'pb_announcements';
        await dispatchNativePush({
          title: annTitle.trim(),
          message: annMessage.trim(),
          channel,
          targetPath: annTargetPath,
          imageUrl: annImageUrl,
          copyText: annCopyText,
          copyLabel: annCopyLabel,
          audience: annAudience,
          targetUserQuery: annTargetUserQuery,
        });
      }

      setShowAnn(false);
      emitNotificationsUpdated();
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to save announcement'));
    }
  };

  const refreshPushStatus = async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch('/api/admin/notification-status', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        setPushStatus(await res.json());
      }
    } catch {
      // Ignore background status error
    }
  };

  const dispatchNativePush = async (payload: {
    title: string;
    message: string;
    channel: 'pb_announcements' | 'pb_orders' | 'pb_urgent';
    targetPath?: string;
    imageUrl?: string;
    copyText?: string;
    copyLabel?: string;
    audience?: 'all' | 'android' | 'web' | 'user';
    targetUserQuery?: string;
  }) => {
    setPushSending(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error(isBn ? 'অ্যাডমিন সেশন পাওয়া যায়নি' : 'Admin session required');
      }

      const res = await fetch('/api/admin/send-notification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Failed to send server push');
      }

      await refreshPushStatus();

      const androidCount = (json.fcmTopicSent ? 1 : 0) + (json.fcmDirectSent || 0);
      const webCount = json.webPushSent || 0;

      if (!json.fcmConfigured && !json.webPushConfigured) {
        showSuccess(
          isBn
            ? 'ঘোষণা সেভ হয়েছে (রিমোট পুশ চালু করতে Settings -> Secrets-এ FCM_SERVICE_ACCOUNT_JSON যোগ করুন)'
            : 'Saved. Add FCM_SERVICE_ACCOUNT_JSON in Secrets to deliver background Android pushes.'
        );
      } else {
        showSuccess(
          isBn
            ? `সার্ভার পুশ পাঠানো হয়েছে (Android: ${json.fcmTopicSent ? 'All Users Topic' : androidCount}, Web: ${webCount})`
            : `Native push dispatched (Android: ${json.fcmTopicSent ? 'all_users topic' : androidCount}, Web: ${webCount})`
        );
      }
    } catch (err: any) {
      showError(err?.message || 'Native push dispatch failed');
    } finally {
      setPushSending(false);
    }
  };

  const toggleAnn = async (id: string, cur: boolean) => {
    try {
      const { data, error } = await supabase
        .from('announcements')
        .update({ is_active: !cur })
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Permission denied (0 rows updated).');
      }
      showSuccess(`Announcement ${!cur ? 'activated' : 'deactivated'}`);
      emitNotificationsUpdated();
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to update announcement'));
    }
  };

  const delAnn = (id: string) => {
    setConfirmDialog({
      title: isBn ? 'ঘোষণা ডিলিট করুন' : 'Delete Announcement',
      message: isBn
        ? 'আপনি কি নিশ্চিতভাবে এই ঘোষণা ডিলিট করতে চান?'
        : 'Are you sure you want to delete this announcement?',
      confirmLabel: isBn ? 'ডিলিট করুন' : 'Delete',
      onConfirm: async () => {
        const { data, error } = await supabase.from('announcements').delete().eq('id', id).select('id');
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('Permission denied or announcement not found (0 rows deleted).');
        }
        showSuccess('Deleted');
        emitNotificationsUpdated();
        setReload((r) => r + 1);
      },
    });
  };

  const saveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) {
      showError('Site name is required');
      return;
    }
    if (brandLogo.trim() && !isSafeImageUrl(brandLogo)) {
      showError('Logo URL must start with https://, http://, /api/media/, or safe image data URL');
      return;
    }
    if (launcherIconUrl.trim() && !isSafeImageUrl(launcherIconUrl)) {
      showError('Launcher icon URL must start with https://, http://, /api/media/, or safe image data URL');
      return;
    }
    try {
      let usingKeyValue = false;
      const { error: coreRowErr } = await supabase
        .from('site_settings')
        .upsert({ id: 1, site_name: brandName.trim(), site_logo_url: brandLogo.trim(), primary_color: brandColor });
      if (coreRowErr) {
        usingKeyValue = true;
        const { error: kvErr } = await supabase.from('site_settings').upsert(
          [
            { key: 'site_name', value: brandName.trim() },
            { key: 'site_logo_url', value: brandLogo.trim() },
            { key: 'primary_color', value: brandColor },
          ],
          { onConflict: 'key' }
        );
        if (kvErr) throw kvErr;
      }

      const cleanPhone = supportPhone.trim() || DEFAULT_SUPPORT_PHONE;
      const cleanTutorial = payoutTutorial.trim();
      const cleanIconStyle = launcherIconStyle || 'default';
      const cleanIconUrl = launcherIconUrl.trim();

      let extraColWarn = false;
      if (usingKeyValue) {
        await supabase.from('site_settings').upsert(
          [
            { key: 'support_phone', value: cleanPhone },
            { key: 'payout_tutorial', value: cleanTutorial },
            { key: 'launcher_icon_style', value: cleanIconStyle },
            { key: 'launcher_icon_url', value: cleanIconUrl },
          ],
          { onConflict: 'key' }
        );
      } else {
        const { error: extErr } = await supabase
          .from('site_settings')
          .update({
            support_phone: cleanPhone,
            payout_tutorial: cleanTutorial,
            launcher_icon_style: cleanIconStyle,
            launcher_icon_url: cleanIconUrl,
          } as any)
          .eq('id', 1);
        if (extErr) {
          extraColWarn = true;
        }
      }

      try {
        window.AndroidBridge?.setLauncherIconStyle?.(cleanIconStyle);
      } catch {}

      const r = document.documentElement;
      r.style.setProperty('--accent', brandColor);
      const hex = brandColor.replace('#', '');
      if (hex.length === 6) {
        const rv = parseInt(hex.slice(0, 2), 16);
        const gv = parseInt(hex.slice(2, 4), 16);
        const bv = parseInt(hex.slice(4, 6), 16);
        r.style.setProperty('--accent-s', `rgba(${rv},${gv},${bv},0.12)`);
        r.style.setProperty('--accent-g', `rgba(${rv},${gv},${bv},0.45)`);
        const lum = (0.299 * rv + 0.587 * gv + 0.114 * bv) / 255;
        r.style.setProperty('--btn-accent-fg', lum > 0.65 ? '#0A0B0E' : '#ffffff');
      }

      if (extraColWarn) {
        showSuccess(
          isBn
            ? 'মূল ব্র্যান্ডিং সেভ হয়েছে! সাপোর্ট নম্বর, টিউটোরিয়াল ও লঞ্চার আইকনের জন্য SQL migration চালান।'
            : 'Core branding saved! Run SQL migration for support_phone, payout_tutorial & launcher_icon columns.'
        );
      } else {
        showSuccess(isBn ? 'ব্র্যান্ডিং ও সেটিংস সেভ হয়েছে' : 'Branding & settings saved');
      }
      await fetchSiteSettings();
    } catch (err: any) {
      showError(err.message);
    }
  };

  const saveOtaUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = otaApkUrl.trim();
    const parsedCode = Number.parseInt(otaVersionCode.trim(), 10) || 0;
    const parsedMinCode = Number.parseInt(otaMinVersionCode.trim(), 10) || 0;
    if (trimmedUrl && !trimmedUrl.startsWith('https://')) {
      showError(isBn ? 'APK ডাউনলোড লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে' : 'APK URL must start with https://');
      return;
    }
    if (trimmedUrl && parsedCode <= 0) {
      showError(isBn ? 'সঠিক Version Code দিন (যেমন: 15)' : 'Enter a valid numeric Version Code (e.g. 15)');
      return;
    }
    setSavingOta(true);
    try {
      const hasAnyPolicy = Boolean(
        trimmedUrl || parsedCode > 0 || parsedMinCode > 0 || otaForceUpdate || otaChangelog.trim()
      );
      const payload = hasAnyPolicy
        ? JSON.stringify({
            versionCode: parsedCode,
            minVersionCode: parsedMinCode,
            versionName: otaVersionName.trim() || (parsedCode > 0 ? `1.0.${parsedCode}` : ''),
            apkUrl: trimmedUrl,
            changelog: otaChangelog.trim(),
            forceUpdate: otaForceUpdate,
          })
        : '';

      const { error: kvErr } = await supabase
        .from('site_settings')
        .upsert([{ key: 'app_update_config', value: payload }], { onConflict: 'key' });

      if (kvErr) {
        const { error: rowErr } = await supabase
          .from('site_settings')
          .update({ app_update_config: payload || null } as any)
          .eq('id', 1);
        if (rowErr) {
          throw new Error(
            isBn
              ? 'Supabase site_settings টেবিলে app_update_config কলাম নেই। SQL Editor-এ চালান: ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS app_update_config TEXT;'
              : 'Missing column app_update_config in site_settings. Run in Supabase SQL: ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS app_update_config TEXT;'
          );
        }
      }

      try {
        window.AndroidBridge?.syncRemoteUpdateConfig?.(
          parsedCode,
          otaVersionName.trim() || (parsedCode > 0 ? `1.0.${parsedCode}` : ''),
          trimmedUrl,
          otaChangelog.trim(),
          otaForceUpdate,
          parsedMinCode
        );
      } catch {}

      showSuccess(
        hasAnyPolicy
          ? otaForceUpdate
            ? isBn
              ? 'বাধ্যতামূলক (Non-Skippable) আপডেট পলিসি সেভ হয়েছে'
              : 'Non-Skippable (Force Update) policy published'
            : isBn
              ? 'অপশনাল (Skippable) আপডেট পলিসি সেভ হয়েছে'
              : 'Skippable OTA update policy published'
          : isBn
            ? 'কাস্টম OTA পলিসি রিসেট হয়েছে (ডিফল্ট GitHub Release সক্রিয়)'
            : 'OTA override reset (using default GitHub Release)'
      );
      await fetchSiteSettings();
    } catch (err: any) {
      showError(err?.message || 'Failed to save OTA update');
    } finally {
      setSavingOta(false);
    }
  };

  interface PendingManualTopupEntry {
    id: string;
    source: 'topup_session' | 'stock_request';
    userId: string;
    userEmail: string;
    amount: number;
    method: string;
    senderNumber: string;
    trxId: string;
    note: string;
    screenshotUrl: string;
    refCode: string;
    createdAt: string;
  }

  const pendingManualTopups = useMemo<PendingManualTopupEntry[]>(() => {
    const items: PendingManualTopupEntry[] = [];

    topupSessions.forEach((sess) => {
      const norm = normalizeTopupStatus(sess.status);
      const isManual =
        sess.info_type === 'manual' ||
        String(sess.merchant_order_id || '').toUpperCase().startsWith('MAN-');
      if (isManual && norm === 'pending') {
        items.push({
          id: sess.id,
          source: 'topup_session',
          userId: sess.user_id,
          userEmail: sess.user_email || sess.user_id.slice(0, 8),
          amount: Number(sess.amount || 0),
          method: sess.mfs_type || 'Manual',
          senderNumber: sess.sender_number || '',
          trxId: sess.txn_id || '',
          note: sess.vt_session_id || '',
          screenshotUrl: sess.screenshot_url || '',
          refCode: sess.merchant_order_id || sess.id.slice(-8).toUpperCase(),
          createdAt: sess.created_at,
        });
      }
    });

    requests.forEach((req) => {
      if (req.stat === 'pending' && req.product_name.startsWith('[MANUAL TOPUP]')) {
        let parsed: Record<string, any> = {};
        try {
          parsed = req.note ? JSON.parse(req.note) : {};
        } catch {
          parsed = { note: req.note || '' };
        }
        const amtMatch = req.product_name.match(/৳\s*([\d.]+)/);
        items.push({
          id: req.id,
          source: 'stock_request',
          userId: req.user_id,
          userEmail: req.users?.email || req.user_id.slice(0, 8),
          amount: Number(parsed.amount || (amtMatch ? amtMatch[1] : 0)),
          method: String(parsed.method || 'Manual'),
          senderNumber: String(parsed.senderNumber || ''),
          trxId: String(parsed.trxId || ''),
          note: String(parsed.note || ''),
          screenshotUrl: String(parsed.screenshotUrl || ''),
          refCode: String(parsed.ref || req.id.slice(-8).toUpperCase()),
          createdAt: req.created_at,
        });
      }
    });

    return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [topupSessions, requests]);

  const approveManualTopup = async (entry: PendingManualTopupEntry) => {
    if (processingManualId) return;
    if (!entry.amount || entry.amount <= 0) {
      showError(isBn ? 'সঠিক টাকার পরিমাণ পাওয়া যায়নি' : 'Invalid topup amount');
      return;
    }
    setProcessingManualId(entry.id);
    try {
      const { data: userRow, error: userFetchErr } = await supabase
        .from('users')
        .select('id, balance')
        .eq('id', entry.userId)
        .single();
      if (userFetchErr || !userRow) {
        throw new Error(isBn ? 'ইউজারের অ্যাকাউন্ট খুঁজে পাওয়া যায়নি' : 'User wallet row not found');
      }

      const nextBalance = Number(userRow.balance || 0) + Number(entry.amount);
      const { error: balErr } = await supabase
        .from('users')
        .update({ balance: nextBalance })
        .eq('id', entry.userId);
      if (balErr) throw balErr;

      await supabase.from('transactions').insert([
        {
          user_id: entry.userId,
          type: 'topup',
          amount: Number(entry.amount),
          balance_after: nextBalance,
          ref_id: entry.refCode,
          note: `Manual Topup Approved (${entry.method}${entry.trxId ? ` · ${entry.trxId}` : ''})`,
        },
      ]);

      if (entry.source === 'topup_session') {
        const { error: sessUpErr } = await supabase
          .from('topup_sessions')
          .update({ status: 'completed', completed_at: new Date().toISOString() })
          .eq('id', entry.id);
        if (sessUpErr) throw sessUpErr;
      } else {
        const { error: reqUpErr } = await supabase
          .from('stock_requests')
          .update({ stat: 'done', updated_at: new Date().toISOString() })
          .eq('id', entry.id);
        if (reqUpErr) throw reqUpErr;
      }

      showSuccess(
        isBn
          ? `৳${entry.amount.toLocaleString()} অনুমোদিত হয়ে ইউজারের ওয়ালেটে যোগ হয়েছে`
          : `Approved! Credited ৳${entry.amount.toLocaleString()} to user wallet.`
      );
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to approve manual payment'));
    } finally {
      setProcessingManualId(null);
    }
  };

  const rejectManualTopup = async (entry: PendingManualTopupEntry) => {
    if (processingManualId) return;
    setProcessingManualId(entry.id);
    try {
      if (entry.source === 'topup_session') {
        const { error } = await supabase
          .from('topup_sessions')
          .update({ status: 'failed', completed_at: new Date().toISOString() })
          .eq('id', entry.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('stock_requests')
          .update({ stat: 'done', updated_at: new Date().toISOString() })
          .eq('id', entry.id);
        if (error) throw error;
      }
      showSuccess(isBn ? 'ম্যানুয়াল পেমেন্ট বাতিল করা হয়েছে' : 'Manual payment declined');
      setReload((r) => r + 1);
    } catch (err: any) {
      showError(formatDbError(err, 'Failed to decline manual payment'));
    } finally {
      setProcessingManualId(null);
    }
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      navigate('/login');
    } catch (err: any) {
      showError(err.message);
    }
  };

  const activeTabMeta = ALL_TABS.find((t) => t.key === activeTab) || ALL_TABS[0];

  const getTabCount = (key: Tab): number | null => {
    switch (key) {
      case 'catalog':
        return categories.length;
      case 'stock':
        return stats.available;
      case 'orders':
        return orders.length;
      case 'transactions':
        return topupSessions.length;
      case 'requests':
        return stats.pending > 0 ? stats.pending : null;
      case 'announcements':
        return announcements.filter((a) => a.is_active).length;
      default:
        return null;
    }
  };

  const renderPrimaryAction = () => {
    const cls = 'btn-accent whitespace-nowrap shrink-0 px-2.5 sm:px-3.5 py-1.5 text-xs rounded-[9px]';
    switch (activeTab) {
      case 'overview':
        return (
          <button onClick={() => openAddStock(undefined, true)} className={cls}>
            <Plus size={14} /> <span className="hidden xs:inline">{isBn ? 'বাল্ক স্টক' : 'Quick Stock'}</span>
            <span className="xs:hidden">{isBn ? 'স্টক' : 'Stock'}</span>
          </button>
        );
      case 'catalog':
        if (routeProductId) {
          return (
            <button onClick={() => openAddPkg(routeProductId)} className={cls}>
              <Plus size={14} /> <span>{isBn ? 'প্যাকেজ' : 'Add Package'}</span>
            </button>
          );
        }
        if (routeCategoryId) {
          const catMatch =
            routeCategoryId === '__uncategorized__'
              ? undefined
              : categories.find((c) => c.id === routeCategoryId)?.name;
          return (
            <button onClick={() => openAddProd(catMatch)} className={cls}>
              <Plus size={14} /> <span>{isBn ? 'প্রোডাক্ট' : 'Add Product'}</span>
            </button>
          );
        }
        return (
          <button onClick={openAddCat} className={cls}>
            <Plus size={14} /> <span>{isBn ? 'ক্যাটাগরি' : 'Add Category'}</span>
          </button>
        );
      case 'stock':
        return (
          <button onClick={() => openAddStock()} className={cls}>
            <Plus size={14} /> <span>{isBn ? 'স্টক যোগ' : 'Add Stock'}</span>
          </button>
        );
      case 'announcements':
        return (
          <button onClick={openAddAnn} className={cls}>
            <Plus size={14} /> <span>{isBn ? 'নতুন ঘোষণা' : 'New Notice'}</span>
          </button>
        );
      default:
        return null;
    }
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Workspace Brand */}
      <div
        className="flex items-center justify-between px-4 h-14 shrink-0"
        style={{ borderBottom: '1px solid var(--line)' }}
      >
        <Link to="/" className="flex items-center gap-2.5 no-underline min-w-0">
          {siteSettings?.site_logo_url ? (
            <img
              src={siteSettings.site_logo_url}
              alt={siteSettings.site_name}
              className="w-7 h-7 rounded-lg object-cover shrink-0"
            />
          ) : (
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent-s)', border: '1px solid var(--accent-g)' }}
            >
              <Layers size={14} color="var(--accent)" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
              {siteSettings?.site_name || 'Panel Bazaar BD'}
            </div>
          </div>
        </Link>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
          style={{
            background: 'var(--glass)',
            border: '1px solid var(--line-2)',
            color: 'var(--text-mute)',
          }}
          aria-label="Close navigation"
        >
          <X size={15} />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.titleEn}>
            <div
              className="px-2.5 mb-1.5 text-[11px] font-medium"
              style={{ color: 'var(--text-faint)' }}
            >
              {isBn ? group.titleBn : group.titleEn}
            </div>
            <div className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const isActive = activeTab === item.key;
                const count = getTabCount(item.key);
                return (
                  <button
                    key={item.key}
                    onClick={() => goTab(item.key)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[13px] font-medium cursor-pointer transition-colors text-left"
                    style={{
                      background: isActive ? 'var(--accent-s)' : 'transparent',
                      color: isActive ? 'var(--accent)' : 'var(--text-dim)',
                      border: 'none',
                    }}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="shrink-0"
                        style={{ color: isActive ? 'var(--accent)' : 'var(--text-mute)' }}
                      >
                        {item.icon}
                      </span>
                      <span className="truncate whitespace-nowrap">
                        {isBn ? item.labelBn : item.labelEn}
                      </span>
                    </span>
                    {count !== null && (
                      <span
                        className="font-mono text-[11px] tabular-nums shrink-0"
                        style={{
                          color:
                            item.key === 'requests' && stats.pending > 0
                              ? '#f59e0b'
                              : isActive
                                ? 'var(--accent)'
                                : 'var(--text-faint)',
                        }}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Sidebar Footer */}
      <div className="p-3 flex flex-col gap-2 shrink-0" style={{ borderTop: '1px solid var(--line)' }}>
        <div className="grid grid-cols-2 gap-1.5">
          <Link
            to="/"
            className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-medium no-underline transition-colors"
            style={{
              background: 'var(--glass)',
              border: '1px solid var(--line)',
              color: 'var(--text-dim)',
            }}
          >
            <Store size={13} />
            <span className="whitespace-nowrap">{isBn ? 'স্টোর' : 'Store'}</span>
          </Link>
          <Link
            to="/account"
            className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-medium no-underline transition-colors"
            style={{
              background: 'var(--glass)',
              border: '1px solid var(--line)',
              color: 'var(--text-dim)',
            }}
          >
            <UserIcon size={13} />
            <span className="whitespace-nowrap">{isBn ? 'অ্যাকাউন্ট' : 'Account'}</span>
          </Link>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={toggleTheme}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-medium cursor-pointer"
            style={{
              background: 'var(--glass)',
              border: '1px solid var(--line)',
              color: 'var(--text-mute)',
            }}
          >
            {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
          <button
            onClick={toggleLang}
            className="flex-1 flex items-center justify-center py-1.5 px-2 rounded-lg text-xs font-medium cursor-pointer"
            style={{
              background: 'var(--glass)',
              border: '1px solid var(--line)',
              color: 'var(--text-mute)',
            }}
          >
            {lang === 'bn' ? 'English' : 'বাংলা'}
          </button>
          <button
            onClick={handleLogout}
            title="Log Out"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
            style={{
              background: 'rgba(239,68,68,0.08)',
              border: '1px solid rgba(239,68,68,0.2)',
              color: '#ef4444',
            }}
          >
            <LogOut size={13} />
          </button>
        </div>

        {user?.email && (
          <div className="px-1 pt-1 text-[11px] font-mono truncate" style={{ color: 'var(--text-faint)' }}>
            {user.email}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex min-w-0 overflow-x-clip"
      style={{ background: 'var(--bg)', color: 'var(--text)' }}
    >
      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen"
        style={{ background: 'var(--bg-1)', borderRight: '1px solid var(--line)' }}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside
            className="w-72 max-w-[85vw] h-full flex flex-col"
            style={{ background: 'var(--bg-1)', borderRight: '1px solid var(--line)' }}
          >
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Workspace Header */}
        <header
          className="sticky top-0 z-40 min-h-14 py-2 md:py-0 px-3 sm:px-4 lg:px-6 flex flex-wrap md:flex-nowrap items-center justify-between gap-2 sm:gap-3"
          style={{
            background: 'var(--nav-bg)',
            backdropFilter: 'blur(16px)',
            borderBottom: '1px solid var(--line)',
          }}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 order-1">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
              style={{
                background: 'var(--glass)',
                border: '1px solid var(--line-2)',
                color: 'var(--text-dim)',
              }}
              aria-label="Open menu"
            >
              <Menu size={17} />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline" style={{ color: 'var(--text-mute)' }}>
                {isBn ? 'অ্যাডমিন' : 'Admin'}
              </span>
              <span className="hidden sm:inline" aria-hidden="true" style={{ color: 'var(--text-faint)' }}>
                /
              </span>
              <span className="font-semibold truncate" style={{ color: 'var(--text)' }}>
                {isBn ? activeTabMeta.labelBn : activeTabMeta.labelEn}
              </span>
            </div>
          </div>

          {/* Unified File-Manager Search */}
          <div className="order-3 w-full md:order-2 md:flex-1 md:max-w-md min-w-0">
            <AdminUnifiedSearch
              isBn={isBn}
              categories={categories}
              products={products}
              packages={packages}
              stockItems={stockItems}
              orders={orders}
              requests={requests}
              announcements={announcements}
              bundles={bundles}
              topupSessions={topupSessions}
              stockCountByPkg={stockCountByPkg}
              onNavigateTab={(tab, opts) => {
                if (tab === 'products' || tab === 'categories' || tab === 'packages' || tab === 'catalog') {
                  goTab('catalog');
                  return;
                }
                goTab(tab);
                if (tab === 'stock' && opts?.search !== undefined) {
                  setStockSearch(opts.search);
                } else if (tab === 'orders' && opts?.search !== undefined) {
                  setOrderSearch(opts.search);
                } else if (tab === 'requests' && opts?.search !== undefined) {
                  setReqSearch(opts.search);
                } else if (tab === 'transactions' && opts?.search !== undefined) {
                  setLedgerSearch(opts.search);
                }
              }}
              onOpenCatalogProduct={(productId) => navigate(`/admin/catalog/product/${productId}`)}
              onEditProduct={(p) => openEditProd(p)}
              onAddPackage={(productId) => openAddPkg(productId)}
              onEditPackage={(pk) => openEditPkgModal(pk)}
              onTogglePackage={(id, cur) => togglePkg(id, cur)}
              onAddStock={(packageId) => openAddStock(packageId)}
              onCopyText={(id, val) => copyStockValue(id, val)}
              onDoneRequest={(id) => doneReq(id)}
              onEditAnnouncement={(a) => {
                setEditAnn(a);
                setAnnTitle(a.title);
                setAnnMessage(a.message);
                setAnnType(a.type);
                setAnnActive(a.is_active);
                setShowAnn(true);
              }}
            />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 order-2 md:order-3">
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium no-underline whitespace-nowrap shrink-0"
              style={{
                background: 'var(--glass)',
                border: '1px solid var(--line)',
                color: 'var(--text-dim)',
              }}
            >
              <Store size={13} />
              <span>{isBn ? 'স্টোর দেখুন' : 'View Store'}</span>
            </Link>

            <button
              onClick={() => setReload((r) => r + 1)}
              className="inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              style={{
                background: 'var(--glass)',
                border: '1px solid var(--line)',
                color: 'var(--text-dim)',
              }}
              title="Refresh data"
              aria-label="Refresh data"
            >
              {loading ? (
                <M3CircularProgress size={13} color="currentColor" label="Refreshing" />
              ) : (
                <RefreshCw size={13} />
              )}
              <span className="hidden md:inline">{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>

            {renderPrimaryAction()}
          </div>
        </header>

        {/* Mobile Quick Section Bar */}
        <div
          className="lg:hidden overflow-x-auto scrollbar-none px-3 sm:px-4 py-2 flex items-center gap-1.5 w-full max-w-full"
          style={{ borderBottom: '1px solid var(--line)', background: 'var(--bg-1)' }}
        >
          {ALL_TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => goTab(t.key)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                style={{
                  background: active ? 'var(--accent-s)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-mute)',
                  border: active ? '1px solid var(--accent-g)' : '1px solid transparent',
                }}
              >
                {t.icon}
                <span>{isBn ? t.labelBn : t.labelEn}</span>
              </button>
            );
          })}
        </div>

        {/* Workspace Main Content */}
        <main className="flex-1 p-3 sm:p-4 lg:p-6 max-w-[1280px] w-full mx-auto min-w-0">
          {loading ? (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="sk h-20 rounded-xl" />
                ))}
              </div>
              <div className="sk h-72 rounded-xl" />
            </div>
          ) : (
            <>
              {/* ── OVERVIEW ── */}
              {activeTab === 'overview' && (
                <div className="flex flex-col gap-5 sm:gap-6">
                  {/* KPI Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3">
                    {[
                      {
                        label: isBn ? 'মোট আয়' : 'Revenue',
                        val: `৳${stats.revenue.toLocaleString()}`,
                        color: 'var(--accent)',
                        target: 'orders' as Tab,
                      },
                      {
                        label: isBn ? 'সক্রিয় প্রোডাক্ট' : 'Active Products',
                        val: stats.products,
                        color: 'var(--text)',
                        target: 'catalog' as Tab,
                      },
                      {
                        label: isBn ? 'উপলব্ধ স্টক' : 'Available Stock',
                        val: stats.available,
                        color: 'var(--accent)',
                        target: 'stock' as Tab,
                      },
                      {
                        label: isBn ? 'বিক্রিত কী' : 'Sold Keys',
                        val: stats.sold,
                        color: 'var(--text)',
                        target: 'stock' as Tab,
                      },
                      {
                        label: isBn ? 'মোট অর্ডার' : 'Total Orders',
                        val: stats.orders,
                        color: 'var(--text)',
                        target: 'orders' as Tab,
                      },
                      {
                        label: isBn ? 'পেন্ডিং রিকোয়েস্ট' : 'Pending Requests',
                        val: stats.pending,
                        color: stats.pending > 0 ? '#f59e0b' : 'var(--text-mute)',
                        target: 'requests' as Tab,
                      },
                    ].map((kpi) => (
                      <button
                        key={kpi.label}
                        onClick={() => goTab(kpi.target)}
                        className="text-left p-3 sm:p-4 rounded-xl cursor-pointer transition-colors flex flex-col justify-between gap-2 min-w-0"
                        style={{
                          background: 'var(--bg-1)',
                          border: '1px solid var(--line)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] sm:text-xs font-medium truncate" style={{ color: 'var(--text-mute)' }}>
                            {kpi.label}
                          </span>
                          <ArrowUpRight size={13} className="shrink-0" style={{ color: 'var(--text-faint)' }} />
                        </div>
                        <div
                          className="font-mono text-xl sm:text-2xl font-semibold tabular-nums truncate"
                          style={{ color: kpi.color }}
                        >
                          {kpi.val}
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Active Maintenance Summary Banner (if any category/product/package is paused) */}
                  {(categories.some((c) => c.is_maintenance) ||
                    products.some((p) => p.is_maintenance) ||
                    packages.some((pk) => pk.is_maintenance)) && (
                    <div
                      className="p-3.5 sm:p-4 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      style={{
                        background: 'rgba(245,158,11,0.08)',
                        border: '1px solid rgba(245,158,11,0.28)',
                      }}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Wrench size={16} className="shrink-0 mt-0.5" color="#f59e0b" />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold" style={{ color: '#f59e0b' }}>
                            {isBn ? 'মেইনটেন্যান্স মোড চালু আছে' : 'Maintenance Mode Active'}
                          </div>
                          <div className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
                            {categories.filter((c) => c.is_maintenance).length} {isBn ? 'ক্যাটাগরি' : 'categories'} ·{' '}
                            {products.filter((p) => p.is_maintenance).length} {isBn ? 'প্রোডাক্ট' : 'products'} ·{' '}
                            {packages.filter((pk) => pk.is_maintenance).length}{' '}
                            {isBn ? 'প্যাকেজে ক্রয় বন্ধ আছে' : 'packages currently paused from purchase'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => goTab('catalog')}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center"
                        style={{
                          background: 'rgba(245,158,11,0.16)',
                          border: '1px solid rgba(245,158,11,0.35)',
                          color: '#f59e0b',
                        }}
                      >
                        <FolderTree size={13} />
                        {isBn ? 'ক্যাটালগ ফ্লো খুলুন' : 'Manage Catalog Flow'}
                      </button>
                    </div>
                  )}

                  {/* Quick Management Shortcuts */}
                  <div
                    className="p-3.5 sm:p-4 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                        {isBn ? 'দ্রুত অ্যাকশন' : 'Quick Actions'}
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: 'var(--text-mute)' }}>
                        {isBn
                          ? 'এক ক্লিকে প্রোডাক্ট, প্যাকেজ বা স্টক ম্যানেজ করুন'
                          : 'Jump directly into frequent catalog and inventory tasks'}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                      <button
                        onClick={() => goTab('catalog')}
                        className="px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                        style={{
                          background: 'var(--accent-s)',
                          border: '1px solid var(--accent-g)',
                          color: 'var(--accent)',
                        }}
                      >
                        <FolderTree size={13} /> {isBn ? 'ক্যাটালগ ম্যানেজ' : 'Manage Catalog'}
                      </button>
                      <button
                        onClick={() => openAddStock(undefined, true)}
                        className="px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                        style={{
                          background: 'var(--glass)',
                          border: '1px solid var(--line-2)',
                          color: 'var(--text)',
                        }}
                      >
                        <Database size={13} /> {isBn ? 'বাল্ক স্টক' : 'Bulk Stock'}
                      </button>
                      <button
                        onClick={openAddAnn}
                        className="px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                        style={{
                          background: 'var(--glass)',
                          border: '1px solid var(--line-2)',
                          color: 'var(--text)',
                        }}
                      >
                        <Megaphone size={13} /> {isBn ? 'ঘোষণা' : 'Notice'}
                      </button>
                    </div>
                  </div>

                  {/* Two-Column Operational Split */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                    {/* Recent Orders */}
                    <div
                      className="xl:col-span-7 rounded-xl overflow-hidden"
                      style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                    >
                      <div
                        className="px-4 py-3 flex items-center justify-between"
                        style={{ borderBottom: '1px solid var(--line)' }}
                      >
                        <span className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                          {isBn ? 'সাম্প্রতিক অর্ডার' : 'Recent Orders'}
                        </span>
                        <button
                          onClick={() => goTab('orders')}
                          className="text-xs font-medium cursor-pointer bg-transparent border-none"
                          style={{ color: 'var(--accent)' }}
                        >
                          {isBn ? 'সব দেখুন →' : 'View all →'}
                        </button>
                      </div>
                      {orders.length === 0 ? (
                        <div className="p-8 text-center text-xs" style={{ color: 'var(--text-mute)' }}>
                          {isBn ? 'এখনো কোনো অর্ডার নেই।' : 'No orders recorded yet.'}
                        </div>
                      ) : (
                        <>
                          {/* Mobile Recent Orders Cards */}
                          <div className="md:hidden divide-y" style={{ borderColor: 'var(--line)' }}>
                            {orders.slice(0, 7).map((o: any) => (
                              <div
                                key={o.id}
                                className="px-4 py-3 flex items-center justify-between gap-3"
                                style={{ borderBottom: '1px solid var(--line)' }}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-xs font-semibold" style={{ color: 'var(--text)' }}>
                                      #{o.id.slice(-5).toUpperCase()}
                                    </span>
                                    <span
                                      className="text-[11px] font-medium capitalize"
                                      style={{
                                        color:
                                          o.status === 'completed'
                                            ? '#16a34a'
                                            : o.status === 'pending'
                                              ? '#d97706'
                                              : 'var(--text-mute)',
                                      }}
                                    >
                                      {o.status}
                                    </span>
                                  </div>
                                  <div className="text-xs truncate mt-0.5" style={{ color: 'var(--text-mute)' }}>
                                    {o.users?.email || o.user_id.slice(0, 8)}
                                  </div>
                                </div>
                                <div className="font-mono text-xs font-semibold tabular-nums shrink-0" style={{ color: 'var(--accent)' }}>
                                  ৳{Number(o.amount_paid).toLocaleString()}
                                </div>
                              </div>
                            ))}
                          </div>
                          {/* Desktop Recent Orders Table */}
                          <div className="hidden md:block table-wrap">
                            <table className="lumen-table">
                              <thead>
                                <tr>
                                  <th>Order</th>
                                  <th>Customer</th>
                                  <th style={{ textAlign: 'right' }}>Amount</th>
                                  <th>Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {orders.slice(0, 7).map((o: any) => (
                                  <tr key={o.id}>
                                    <td className="font-mono text-xs tabular-nums">
                                      #{o.id.slice(-5).toUpperCase()}
                                    </td>
                                    <td className="text-xs">{o.users?.email || o.user_id.slice(0, 8)}</td>
                                    <td
                                      className="font-mono text-xs tabular-nums font-semibold"
                                      style={{ textAlign: 'right', color: 'var(--accent)' }}
                                    >
                                      ৳{Number(o.amount_paid).toLocaleString()}
                                    </td>
                                    <td className="text-xs">
                                      <span
                                        style={{
                                          color:
                                            o.status === 'completed'
                                              ? '#16a34a'
                                              : o.status === 'pending'
                                                ? '#d97706'
                                                : 'var(--text-mute)',
                                        }}
                                      >
                                        {o.status}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Right Column: Low Stock Watchlist + Pending Requests */}
                    <div className="xl:col-span-5 flex flex-col gap-5">
                      {/* Low Stock Watchlist */}
                      <div
                        className="rounded-xl overflow-hidden"
                        style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                      >
                        <div
                          className="px-4 py-3 flex items-center justify-between"
                          style={{ borderBottom: '1px solid var(--line)' }}
                        >
                          <span className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                            {isBn ? 'কম স্টক সতর্কতা' : 'Low Stock Watchlist'}
                          </span>
                          <span className="text-xs font-mono tabular-nums" style={{ color: 'var(--text-mute)' }}>
                            {lowStockPackages.length}
                          </span>
                        </div>
                        {lowStockPackages.length === 0 ? (
                          <div className="p-6 text-center text-xs" style={{ color: 'var(--text-mute)' }}>
                            {isBn ? 'সব প্যাকেজে পর্যাপ্ত স্টক রয়েছে।' : 'All active packages are well stocked.'}
                          </div>
                        ) : (
                          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                            {lowStockPackages.slice(0, 5).map((pk) => (
                              <div
                                key={pk.id}
                                className="px-4 py-3 flex items-center justify-between gap-3"
                                style={{ borderBottom: '1px solid var(--line)' }}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>
                                    {pk.product?.name || 'Product'}
                                  </div>
                                  <div className="text-xs mt-0.5 font-mono tabular-nums" style={{ color: 'var(--text-mute)' }}>
                                    {formatDurationShort(pk)} ·{' '}
                                    <span style={{ color: pk.available === 0 ? '#dc2626' : '#d97706' }}>
                                      {pk.available} left
                                    </span>
                                  </div>
                                </div>
                                <button
                                  onClick={() => openAddStock(pk.id)}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
                                  style={{
                                    background: 'var(--accent-s)',
                                    border: '1px solid var(--accent-g)',
                                    color: 'var(--accent)',
                                  }}
                                >
                                  + Restock
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Pending Requests Queue */}
                      <div
                        className="rounded-xl overflow-hidden"
                        style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                      >
                        <div
                          className="px-4 py-3 flex items-center justify-between"
                          style={{ borderBottom: '1px solid var(--line)' }}
                        >
                          <span className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                            {isBn ? 'পেন্ডিং রিকোয়েস্ট' : 'Pending Requests'}
                          </span>
                          <button
                            onClick={() => goTab('requests')}
                            className="text-xs font-medium cursor-pointer bg-transparent border-none"
                            style={{ color: 'var(--accent)' }}
                          >
                            {isBn ? 'সব দেখুন →' : 'View all →'}
                          </button>
                        </div>
                        {requests.filter((r) => r.stat === 'pending').length === 0 ? (
                          <div className="p-6 text-center text-xs" style={{ color: 'var(--text-mute)' }}>
                            {isBn ? 'কোনো পেন্ডিং রিকোয়েস্ট নেই।' : 'No pending stock requests.'}
                          </div>
                        ) : (
                          <div>
                            {requests
                              .filter((r) => r.stat === 'pending')
                              .slice(0, 4)
                              .map((r) => (
                                <div
                                  key={r.id}
                                  className="px-4 py-3 flex items-center justify-between gap-3"
                                  style={{ borderBottom: '1px solid var(--line)' }}
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>
                                      {r.product_name}
                                    </div>
                                    <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-mute)' }}>
                                      {r.users?.email || 'User'} · {new Date(r.created_at).toLocaleDateString()}
                                    </div>
                                  </div>
                                  <button
                                    onClick={() => doneReq(r.id)}
                                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer shrink-0 flex items-center gap-1 whitespace-nowrap"
                                    style={{
                                      background: 'var(--accent-s)',
                                      border: '1px solid var(--accent-g)',
                                      color: 'var(--accent)',
                                    }}
                                  >
                                    <CheckCircle size={12} /> Done
                                  </button>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ── UNIFIED CATALOG (Category -> Product -> Package + R2 Resources + Maintenance) ── */}
              {activeTab === 'catalog' && (
                <AdminCatalogManager
                  isBn={isBn}
                  categories={categories}
                  products={products}
                  packages={packages}
                  stockCountByPkg={stockCountByPkg}
                  selectedCategoryId={routeCategoryId}
                  selectedProductId={routeProductId}
                  storageInfo={storageInfo}
                  onUploadResource={handleResourceUpload}
                  onNavigateCatalogRoot={() => navigate('/admin/catalog')}
                  onNavigateCategory={(categoryId) =>
                    navigate(`/admin/catalog/category/${encodeURIComponent(categoryId)}`)
                  }
                  onNavigateProduct={(productId) =>
                    navigate(`/admin/catalog/product/${encodeURIComponent(productId)}`)
                  }
                  onAddCategory={openAddCat}
                  onToggleCategoryActive={toggleCat}
                  onToggleCategoryMaintenance={toggleCatMaintenance}
                  onDeleteCategory={delCat}
                  onAddProduct={(defaultCatName) => openAddProd(defaultCatName)}
                  onEditProduct={openEditProd}
                  onToggleProductActive={toggleProd}
                  onToggleProductMaintenance={toggleProdMaintenance}
                  onSaveProductResources={saveProductResources}
                  onDeleteProduct={delProd}
                  onAddPackage={(productId) => openAddPkg(productId)}
                  onEditPackage={openEditPkgModal}
                  onTogglePackageActive={togglePkg}
                  onTogglePackageMaintenance={togglePkgMaintenance}
                  onDeletePackage={delPkg}
                  onAddStock={(packageId) => openAddStock(packageId)}
                />
              )}

              {/* ── STOCK VAULT ── */}
              {activeTab === 'stock' && (
                <div className="flex flex-col gap-4">
                  {/* Vault KPI Summary */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStockStatusFilter('free')}
                      className="text-left p-3.5 rounded-xl cursor-pointer transition-colors"
                      style={{
                        background: 'var(--bg-1)',
                        border: stockStatusFilter === 'free' ? '1px solid var(--accent-g)' : '1px solid var(--line)',
                      }}
                    >
                      <div className="text-[11px] font-medium" style={{ color: 'var(--text-mute)' }}>
                        {isBn ? 'বিক্রির জন্য আছে' : 'Available Stock'}
                      </div>
                      <div className="text-xl font-bold font-mono tabular-nums mt-0.5" style={{ color: 'var(--accent)' }}>
                        {stats.available}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockStatusFilter('sold')}
                      className="text-left p-3.5 rounded-xl cursor-pointer transition-colors"
                      style={{
                        background: 'var(--bg-1)',
                        border: stockStatusFilter === 'sold' ? '1px solid var(--line-2)' : '1px solid var(--line)',
                      }}
                    >
                      <div className="text-[11px] font-medium" style={{ color: 'var(--text-mute)' }}>
                        {isBn ? 'বিক্রি সম্পন্ন' : 'Sold Items'}
                      </div>
                      <div className="text-xl font-bold font-mono tabular-nums mt-0.5" style={{ color: 'var(--text)' }}>
                        {stats.sold}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStockViewMode('grouped');
                        setStockStatusFilter('all');
                        setStockPkgFilter('all');
                      }}
                      className="text-left p-3.5 rounded-xl cursor-pointer transition-colors"
                      style={{
                        background: 'var(--bg-1)',
                        border:
                          stockHealthStats.outOfStockCount > 0
                            ? '1px solid rgba(239,68,68,0.28)'
                            : '1px solid var(--line)',
                      }}
                    >
                      <div className="text-[11px] font-medium" style={{ color: 'var(--text-mute)' }}>
                        {isBn ? 'স্টক শূন্য প্যাকেজ' : 'Empty Packages'}
                      </div>
                      <div
                        className="text-xl font-bold font-mono tabular-nums mt-0.5"
                        style={{ color: stockHealthStats.outOfStockCount > 0 ? '#ef4444' : 'var(--text-dim)' }}
                      >
                        {stockHealthStats.outOfStockCount}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStockViewMode('grouped');
                        setStockStatusFilter('all');
                        setStockPkgFilter('all');
                      }}
                      className="text-left p-3.5 rounded-xl cursor-pointer transition-colors"
                      style={{
                        background: 'var(--bg-1)',
                        border:
                          stockHealthStats.lowStockCount > 0
                            ? '1px solid rgba(245,158,11,0.28)'
                            : '1px solid var(--line)',
                      }}
                    >
                      <div className="text-[11px] font-medium" style={{ color: 'var(--text-mute)' }}>
                        {isBn ? 'লো স্টক (≤২)' : 'Low Stock (≤2)'}
                      </div>
                      <div
                        className="text-xl font-bold font-mono tabular-nums mt-0.5"
                        style={{ color: stockHealthStats.lowStockCount > 0 ? '#f59e0b' : 'var(--text-dim)' }}
                      >
                        {stockHealthStats.lowStockCount}
                      </div>
                    </button>
                  </div>

                  {/* Privacy Guard & View Switcher Bar */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl"
                    style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldCheck size={15} color="var(--accent)" className="shrink-0" />
                      <span className="text-xs font-medium" style={{ color: 'var(--text-dim)' }}>
                        {revealAllStock
                          ? isBn
                            ? 'সতর্কতা: সব কী ও পাসওয়ার্ড এখন দৃশ্যমান'
                            : 'Warning: All keys & credentials are currently revealed'
                          : isBn
                            ? 'নিরাপত্তার জন্য সব কী ডিফল্টভাবে হাইড (*) করা আছে'
                            : 'Vault privacy active — secrets are masked (*) by default'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (revealAllStock) {
                            setRevealAllStock(false);
                            setRevealedStockIds({});
                          } else {
                            setRevealAllStock(true);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                        style={{
                          background: revealAllStock ? 'rgba(245,158,11,0.14)' : 'var(--glass)',
                          border: `1px solid ${revealAllStock ? 'rgba(245,158,11,0.35)' : 'var(--line-2)'}`,
                          color: revealAllStock ? '#f59e0b' : 'var(--text-dim)',
                        }}
                      >
                        {revealAllStock ? <EyeOff size={13} /> : <Eye size={13} />}
                        {revealAllStock
                          ? isBn
                            ? 'সব হাইড করুন'
                            : 'Hide All'
                          : isBn
                            ? 'সব দেখুন'
                            : 'Reveal All'}
                      </button>

                      <div
                        className="flex items-center p-0.5 rounded-lg"
                        style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}
                      >
                        <button
                          type="button"
                          onClick={() => setStockViewMode('grouped')}
                          className="px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
                          style={{
                            background: stockViewMode === 'grouped' ? 'var(--bg-1)' : 'transparent',
                            color: stockViewMode === 'grouped' ? 'var(--text)' : 'var(--text-mute)',
                            border: 'none',
                          }}
                        >
                          {isBn ? 'প্যাকেজ অনুযায়ী' : 'By Package'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setStockViewMode('list')}
                          className="px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
                          style={{
                            background: stockViewMode === 'list' ? 'var(--bg-1)' : 'transparent',
                            color: stockViewMode === 'list' ? 'var(--text)' : 'var(--text-mute)',
                            border: 'none',
                          }}
                        >
                          {isBn ? 'সব তালিকা' : 'All Items'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Toolbar */}
                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
                    <div className="relative w-full sm:flex-1 sm:min-w-[190px]">
                      <Search
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: 'var(--text-faint)' }}
                      />
                      <input
                        type="search"
                        value={stockSearch}
                        onChange={(e) => setStockSearch(e.target.value)}
                        placeholder={isBn ? 'প্রোডাক্ট বা কী খুঁজুন…' : 'Search product, package, or key…'}
                        aria-label="Search stock"
                        style={{ ...inputStyle, paddingLeft: '2.1rem' }}
                      />
                    </div>
                    <select
                      value={stockPkgFilter}
                      onChange={(e) => setStockPkgFilter(e.target.value)}
                      className="w-full sm:w-auto sm:min-w-[175px]"
                      style={inputStyle}
                    >
                      <option value="all">{isBn ? 'সব প্যাকেজ' : 'All Packages'}</option>
                      {sortPackagesByDuration(packages).map((pk) => {
                        const prod = products.find((p) => p.id === pk.product_id);
                        return (
                          <option key={pk.id} value={pk.id}>
                            {prod?.name || 'Product'} · {formatDurationShort(pk)}
                          </option>
                        );
                      })}
                    </select>
                    <select
                      value={stockTypeFilter}
                      onChange={(e) => setStockTypeFilter(e.target.value as any)}
                      className="w-full sm:w-auto sm:min-w-[130px]"
                      style={inputStyle}
                      aria-label="Filter stock type"
                    >
                      <option value="all">{isBn ? 'সব ধরন' : 'All Types'}</option>
                      <option value="key">License Key</option>
                      <option value="credentials">Credentials</option>
                      <option value="custom">Custom</option>
                    </select>
                    <div
                      className="flex items-center p-1 rounded-lg gap-0.5 overflow-x-auto scrollbar-none w-full sm:w-auto"
                      style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                    >
                      {[
                        { key: 'all', label: `All (${stockItems.length})` },
                        { key: 'free', label: `Available (${stats.available})` },
                        { key: 'sold', label: `Sold (${stats.sold})` },
                      ].map((f) => (
                        <button
                          key={f.key}
                          onClick={() => setStockStatusFilter(f.key as any)}
                          className="flex-1 sm:flex-initial px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                          style={{
                            background: stockStatusFilter === f.key ? 'var(--accent-s)' : 'transparent',
                            color: stockStatusFilter === f.key ? 'var(--accent)' : 'var(--text-mute)',
                            border: 'none',
                          }}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bulk Selection Bar */}
                  {selectedStockIds.length > 0 && (
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl"
                      style={{
                        background: 'rgba(239,68,68,0.08)',
                        border: '1px solid rgba(239,68,68,0.24)',
                      }}
                    >
                      <span className="text-xs font-semibold" style={{ color: '#ef4444' }}>
                        {isBn
                          ? `${selectedStockIds.length}টি আইটেম নির্বাচিত`
                          : `${selectedStockIds.length} item(s) selected`}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedStockIds([])}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer"
                          style={{
                            background: 'var(--bg-1)',
                            border: '1px solid var(--line-2)',
                            color: 'var(--text-dim)',
                          }}
                        >
                          {isBn ? 'বাতিল' : 'Clear'}
                        </button>
                        <button
                          type="button"
                          onClick={bulkDeleteSelectedStock}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer"
                          style={{
                            background: '#ef4444',
                            border: 'none',
                            color: '#fff',
                          }}
                        >
                          <Trash2 size={12} />
                          {isBn ? 'নির্বাচিত ডিলিট' : 'Delete Selected'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Grouped By Package View */}
                  {stockViewMode === 'grouped' ? (
                    <div className="flex flex-col gap-3">
                      {stockPackageGroups.length === 0 ? (
                        <div
                          className="rounded-xl p-10 text-center"
                          style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                        >
                          <p className="text-sm font-medium mb-3" style={{ color: 'var(--text-mute)' }}>
                            {isBn ? 'কোনো প্যাকেজ বা স্টক পাওয়া যায়নি।' : 'No matching packages or stock items.'}
                          </p>
                          <button onClick={() => openAddStock()} className="btn-accent text-xs py-2 px-4">
                            <Plus size={13} /> {isBn ? 'স্টক যোগ করুন' : 'Add Stock'}
                          </button>
                        </div>
                      ) : (
                        stockPackageGroups.map((group) => {
                          const isExpanded = Boolean(expandedStockGroups[group.pkg.id] || stockSearch.trim());
                          const dotColor =
                            group.freeCount === 0
                              ? '#ef4444'
                              : group.freeCount <= 2
                                ? '#f59e0b'
                                : 'var(--accent)';
                          return (
                            <div
                              key={group.pkg.id}
                              className="rounded-xl overflow-hidden"
                              style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                            >
                              {/* Package Header */}
                              <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedStockGroups((prev) => ({
                                      ...prev,
                                      [group.pkg.id]: !isExpanded,
                                    }))
                                  }
                                  className="flex items-center gap-2.5 text-left min-w-0 flex-1 bg-transparent border-0 p-0 cursor-pointer"
                                >
                                  <span
                                    style={{
                                      width: 8,
                                      height: 8,
                                      borderRadius: 999,
                                      background: dotColor,
                                      flexShrink: 0,
                                    }}
                                  />
                                  <div className="min-w-0">
                                    <div className="text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
                                      {group.product?.name || 'Product'} · {formatDurationFull(group.pkg, isBn)}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs mt-0.5 font-mono" style={{ color: 'var(--text-mute)' }}>
                                      <span>৳{Number(group.pkg.price).toLocaleString()}</span>
                                      <span style={{ color: dotColor, fontWeight: 600 }}>
                                        {isBn ? `স্টক: ${group.freeCount}` : `${group.freeCount} available`}
                                      </span>
                                      <span>
                                        {isBn ? `বিক্রিত: ${group.soldCount}` : `${group.soldCount} sold`}
                                      </span>
                                    </div>
                                  </div>
                                </button>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openAddStock(group.pkg.id, true)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                                    style={{
                                      background: 'var(--accent-s)',
                                      border: '1px solid var(--accent-g)',
                                      color: 'var(--accent)',
                                    }}
                                  >
                                    <Plus size={13} />
                                    {isBn ? 'স্টক যোগ' : 'Add'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedStockGroups((prev) => ({
                                        ...prev,
                                        [group.pkg.id]: !isExpanded,
                                      }))
                                    }
                                    aria-label={isExpanded ? 'Collapse package stock' : 'Expand package stock'}
                                    className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                                    style={{
                                      background: 'var(--glass)',
                                      border: '1px solid var(--line-2)',
                                      color: 'var(--text-dim)',
                                    }}
                                  >
                                    <ChevronDown
                                      size={14}
                                      style={{
                                        transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                                        transition: 'transform 150ms ease',
                                      }}
                                    />
                                  </button>
                                </div>
                              </div>

                              {/* Expanded Items inside Package */}
                              {isExpanded && (
                                <div style={{ borderTop: '1px solid var(--line)' }}>
                                  {group.items.length === 0 ? (
                                    <div className="px-4 py-4 flex items-center justify-between gap-2 text-xs" style={{ color: 'var(--text-mute)' }}>
                                      <span>
                                        {isBn
                                          ? 'এই ফিল্টারে কোনো আইটেম নেই।'
                                          : 'No items in this package match the current filter.'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => openAddStock(group.pkg.id, true)}
                                        className="text-xs font-semibold bg-transparent border-0 cursor-pointer"
                                        style={{ color: 'var(--accent)' }}
                                      >
                                        + {isBn ? 'বাল্ক যোগ করুন' : 'Bulk Insert'}
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                                      {group.items.slice(0, 100).map((s: any) => {
                                        const rawVal = getRawStockSecret(s);
                                        const maskedVal = getMaskedStockSecret(s);
                                        const revealed = isStockRevealed(s.id);
                                        const isCopied = copiedStockId === s.id;
                                        const isSelected = selectedStockIds.includes(s.id);
                                        return (
                                          <div
                                            key={s.id}
                                            className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                            style={{ borderBottom: '1px solid var(--line)' }}
                                          >
                                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                              {!s.is_sold ? (
                                                <input
                                                  type="checkbox"
                                                  checked={isSelected}
                                                  onChange={() => toggleSelectStock(s.id)}
                                                  aria-label="Select stock item"
                                                  style={{ accentColor: 'var(--accent)', cursor: 'pointer', flexShrink: 0 }}
                                                />
                                              ) : (
                                                <span className="w-3.5 shrink-0" />
                                              )}
                                              <div
                                                className="px-2.5 py-1.5 rounded-lg font-mono text-xs break-all flex-1 min-w-0"
                                                style={{
                                                  background: 'var(--code-bg)',
                                                  border: `1px solid ${revealed ? 'rgba(245,158,11,0.35)' : 'var(--code-border)'}`,
                                                  color: revealed ? '#fbbf24' : 'var(--text-mute)',
                                                  letterSpacing: revealed ? 'normal' : '0.08em',
                                                }}
                                              >
                                                {revealed ? rawVal || '—' : maskedVal}
                                              </div>
                                            </div>

                                            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-6 sm:pl-0">
                                              <div className="flex items-center gap-2 text-[11px]">
                                                <span
                                                  className="px-2 py-0.5 rounded font-mono uppercase"
                                                  style={{ background: 'var(--bg-2)', color: 'var(--text-mute)' }}
                                                >
                                                  {s.item_type}
                                                </span>
                                                <span
                                                  className="font-semibold"
                                                  style={{ color: s.is_sold ? '#ef4444' : '#10b981' }}
                                                >
                                                  {s.is_sold ? (isBn ? 'বিক্রিত' : 'Sold') : isBn ? 'উপলব্ধ' : 'Available'}
                                                </span>
                                              </div>

                                              <div className="flex items-center gap-1.5">
                                                <button
                                                  type="button"
                                                  onClick={() => toggleRevealStock(s.id)}
                                                  title={revealed ? 'Hide' : 'Reveal'}
                                                  aria-label={revealed ? 'Hide secret' : 'Reveal secret'}
                                                  className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                                                  style={{
                                                    background: revealed ? 'rgba(245,158,11,0.12)' : 'var(--glass)',
                                                    border: '1px solid var(--line-2)',
                                                    color: revealed ? '#f59e0b' : 'var(--text-dim)',
                                                  }}
                                                >
                                                  {revealed ? <EyeOff size={13} /> : <Eye size={13} />}
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => copyStockValue(s.id, rawVal)}
                                                  title="Copy"
                                                  aria-label="Copy secret"
                                                  className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                                                  style={{
                                                    background: isCopied ? 'var(--accent-s)' : 'var(--glass)',
                                                    border: '1px solid var(--line-2)',
                                                    color: isCopied ? 'var(--accent)' : 'var(--text-dim)',
                                                  }}
                                                >
                                                  {isCopied ? <Check size={13} /> : <Copy size={13} />}
                                                </button>
                                                {!s.is_sold && (
                                                  <button
                                                    type="button"
                                                    onClick={() => delStock(s.id)}
                                                    title="Delete"
                                                    aria-label="Delete stock"
                                                    className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                                                    style={{
                                                      background: 'rgba(239,68,68,0.08)',
                                                      border: '1px solid rgba(239,68,68,0.2)',
                                                      color: '#ef4444',
                                                    }}
                                                  >
                                                    <Trash2 size={13} />
                                                  </button>
                                                )}
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  ) : (
                    /* Flat List / Table View */
                    <div
                      className="rounded-xl overflow-hidden"
                      style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                    >
                      {filteredStock.length === 0 ? (
                        <div className="p-10 text-center">
                          <p className="text-sm font-medium mb-3" style={{ color: 'var(--text-mute)' }}>
                            {isBn ? 'কোনো স্টক আইটেম পাওয়া যায়নি।' : 'No matching stock items.'}
                          </p>
                          <button onClick={() => openAddStock()} className="btn-accent text-xs py-2 px-4">
                            <Plus size={13} /> {isBn ? 'স্টক যোগ করুন' : 'Add Stock'}
                          </button>
                        </div>
                      ) : (
                        <>
                          {/* Mobile Stock Cards */}
                          <div className="md:hidden divide-y" style={{ borderColor: 'var(--line)' }}>
                            {filteredStock.slice(0, 100).map((s: any) => {
                              const rawVal = getRawStockSecret(s);
                              const maskedVal = getMaskedStockSecret(s);
                              const revealed = isStockRevealed(s.id);
                              const isCopied = copiedStockId === s.id;
                              const isSelected = selectedStockIds.includes(s.id);
                              return (
                                <div
                                  key={s.id}
                                  className="p-3.5 flex flex-col gap-2.5"
                                  style={{ borderBottom: '1px solid var(--line)' }}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {!s.is_sold && (
                                        <input
                                          type="checkbox"
                                          checked={isSelected}
                                          onChange={() => toggleSelectStock(s.id)}
                                          aria-label="Select stock item"
                                          style={{ accentColor: 'var(--accent)', cursor: 'pointer', flexShrink: 0 }}
                                        />
                                      )}
                                      <div className="min-w-0">
                                        <div className="text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>
                                          {s.packages?.products?.name || '—'} · {formatDurationShort(s.packages)}
                                        </div>
                                        <div className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--text-mute)' }}>
                                          {s.item_type}
                                        </div>
                                      </div>
                                    </div>
                                    <span
                                      className="text-xs font-medium shrink-0"
                                      style={{ color: s.is_sold ? '#ef4444' : '#10b981' }}
                                    >
                                      {s.is_sold ? (isBn ? 'বিক্রিত' : 'Sold') : isBn ? 'উপলব্ধ' : 'Available'}
                                    </span>
                                  </div>
                                  <div
                                    className="px-2.5 py-2 rounded-lg font-mono text-xs break-all"
                                    style={{
                                      background: 'var(--code-bg)',
                                      border: `1px solid ${revealed ? 'rgba(245,158,11,0.35)' : 'var(--code-border)'}`,
                                      color: revealed ? '#fbbf24' : 'var(--text-mute)',
                                      letterSpacing: revealed ? 'normal' : '0.08em',
                                    }}
                                  >
                                    {revealed ? rawVal || '—' : maskedVal}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => toggleRevealStock(s.id)}
                                      className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                                      style={{
                                        background: revealed ? 'rgba(245,158,11,0.12)' : 'var(--glass)',
                                        border: '1px solid var(--line-2)',
                                        color: revealed ? '#f59e0b' : 'var(--text-dim)',
                                      }}
                                    >
                                      {revealed ? <EyeOff size={13} /> : <Eye size={13} />}
                                      {revealed ? (isBn ? 'হাইড' : 'Hide') : isBn ? 'দেখুন' : 'Reveal'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => copyStockValue(s.id, rawVal)}
                                      className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                                      style={{
                                        background: isCopied ? 'var(--accent-s)' : 'var(--glass)',
                                        border: '1px solid var(--line-2)',
                                        color: isCopied ? 'var(--accent)' : 'var(--text-dim)',
                                      }}
                                    >
                                      {isCopied ? <Check size={13} /> : <Copy size={13} />}
                                      {isCopied ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}
                                    </button>
                                    {!s.is_sold && (
                                      <button
                                        type="button"
                                        onClick={() => delStock(s.id)}
                                        aria-label="Delete stock"
                                        className="w-9 min-h-[36px] rounded-lg flex items-center justify-center cursor-pointer shrink-0"
                                        style={{
                                          background: 'rgba(239,68,68,0.08)',
                                          border: '1px solid rgba(239,68,68,0.2)',
                                          color: '#ef4444',
                                        }}
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Desktop Stock Table */}
                          <div className="hidden md:block table-wrap">
                            <table className="lumen-table">
                              <thead>
                                <tr>
                                  <th style={{ width: 32 }}>
                                    <input
                                      type="checkbox"
                                      checked={
                                        filteredStock.some((s) => !s.is_sold) &&
                                        filteredStock
                                          .filter((s) => !s.is_sold)
                                          .slice(0, 100)
                                          .every((s) => selectedStockIds.includes(s.id))
                                      }
                                      onChange={(e) => {
                                        const visibleUnsold = filteredStock
                                          .filter((s) => !s.is_sold)
                                          .slice(0, 100)
                                          .map((s) => s.id);
                                        setSelectedStockIds(e.target.checked ? visibleUnsold : []);
                                      }}
                                      aria-label="Select all visible unsold stock"
                                      style={{ accentColor: 'var(--accent)', cursor: 'pointer' }}
                                    />
                                  </th>
                                  <th>Product · Package</th>
                                  <th>Secret (Masked)</th>
                                  <th>Type</th>
                                  <th>Status</th>
                                  <th style={{ textAlign: 'right' }}>Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {filteredStock.slice(0, 100).map((s: any) => {
                                  const rawVal = getRawStockSecret(s);
                                  const maskedVal = getMaskedStockSecret(s);
                                  const revealed = isStockRevealed(s.id);
                                  const isCopied = copiedStockId === s.id;
                                  const isSelected = selectedStockIds.includes(s.id);
                                  return (
                                    <tr key={s.id}>
                                      <td>
                                        {!s.is_sold && (
                                          <input
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={() => toggleSelectStock(s.id)}
                                            aria-label="Select stock item"
                                            style={{ accentColor: 'var(--accent)', cursor: 'pointer' }}
                                          />
                                        )}
                                      </td>
                                      <td className="text-xs font-medium">
                                        {s.packages?.products?.name || '—'} · {formatDurationShort(s.packages)}
                                      </td>
                                      <td
                                        className="font-mono text-xs"
                                        style={{
                                          color: revealed ? '#fbbf24' : 'var(--text-mute)',
                                          letterSpacing: revealed ? 'normal' : '0.08em',
                                        }}
                                      >
                                        <span className="truncate block max-w-[260px]">
                                          {revealed ? rawVal || '—' : maskedVal}
                                        </span>
                                      </td>
                                      <td className="font-mono text-xs" style={{ color: 'var(--text-mute)' }}>
                                        {s.item_type}
                                      </td>
                                      <td className="text-xs font-medium">
                                        <span style={{ color: s.is_sold ? '#ef4444' : '#10b981' }}>
                                          {s.is_sold ? 'Sold' : 'Available'}
                                        </span>
                                      </td>
                                      <td>
                                        <div className="flex items-center justify-end gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => toggleRevealStock(s.id)}
                                            className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer"
                                            style={{
                                              background: revealed ? 'rgba(245,158,11,0.12)' : 'var(--glass)',
                                              border: '1px solid var(--line-2)',
                                              color: revealed ? '#f59e0b' : 'var(--text-dim)',
                                            }}
                                            title={revealed ? 'Hide' : 'Reveal'}
                                          >
                                            {revealed ? <EyeOff size={12} /> : <Eye size={12} />}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => copyStockValue(s.id, rawVal)}
                                            className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer"
                                            style={{
                                              background: isCopied ? 'var(--accent-s)' : 'var(--glass)',
                                              border: '1px solid var(--line-2)',
                                              color: isCopied ? 'var(--accent)' : 'var(--text-dim)',
                                            }}
                                            title="Copy"
                                          >
                                            {isCopied ? <Check size={12} /> : <Copy size={12} />}
                                          </button>
                                          {!s.is_sold && (
                                            <button
                                              type="button"
                                              onClick={() => delStock(s.id)}
                                              className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer"
                                              style={{
                                                background: 'rgba(239,68,68,0.08)',
                                                border: '1px solid rgba(239,68,68,0.2)',
                                                color: '#ef4444',
                                              }}
                                              title="Delete"
                                            >
                                              <Trash2 size={12} />
                                            </button>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ── ORDERS ── */}
              {activeTab === 'orders' && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
                    <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
                      <Search
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: 'var(--text-faint)' }}
                      />
                      <input
                        type="search"
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        aria-label="Search orders"
                        style={{ ...inputStyle, paddingLeft: '2.1rem' }}
                      />
                    </div>
                    <div
                      className="flex items-center p-1 rounded-lg gap-0.5 overflow-x-auto scrollbar-none w-full sm:w-auto"
                      style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                    >
                      {(['all', 'completed', 'pending', 'cancelled'] as const).map((st) => (
                        <button
                          key={st}
                          onClick={() => setOrderStatusFilter(st)}
                          className="flex-1 sm:flex-initial px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium cursor-pointer capitalize whitespace-nowrap"
                          style={{
                            background: orderStatusFilter === st ? 'var(--accent-s)' : 'transparent',
                            color: orderStatusFilter === st ? 'var(--accent)' : 'var(--text-mute)',
                            border: 'none',
                          }}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    className="rounded-xl overflow-hidden"
                    style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                  >
                    {filteredOrders.length === 0 ? (
                      <div className="p-10 text-center text-sm" style={{ color: 'var(--text-mute)' }}>
                        {isBn ? 'কোনো অর্ডার পাওয়া যায়নি।' : 'No matching orders found.'}
                      </div>
                    ) : (
                      <>
                        {/* Mobile Orders Cards */}
                        <div className="md:hidden divide-y" style={{ borderColor: 'var(--line)' }}>
                          {filteredOrders.map((o: any) => (
                            <div
                              key={o.id}
                              className="p-3.5 flex items-center justify-between gap-3"
                              style={{ borderBottom: '1px solid var(--line)' }}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-semibold" style={{ color: 'var(--text)' }}>
                                    #{o.id.slice(-5).toUpperCase()}
                                  </span>
                                  <span
                                    className="text-[11px] font-medium capitalize"
                                    style={{
                                      color:
                                        o.status === 'completed'
                                          ? '#16a34a'
                                          : o.status === 'pending'
                                            ? '#d97706'
                                            : 'var(--text-mute)',
                                    }}
                                  >
                                    {o.status}
                                  </span>
                                </div>
                                <div className="text-xs truncate mt-0.5" style={{ color: 'var(--text-dim)' }}>
                                  {o.users?.email || o.user_id.slice(0, 8)}
                                </div>
                                <div className="text-[11px] mt-0.5 capitalize font-mono" style={{ color: 'var(--text-mute)' }}>
                                  {o.source} · {new Date(o.created_at).toLocaleDateString()}
                                </div>
                              </div>
                              <div className="font-mono text-sm font-semibold tabular-nums shrink-0" style={{ color: 'var(--accent)' }}>
                                ৳{Number(o.amount_paid).toLocaleString()}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Desktop Orders Table */}
                        <div className="hidden md:block table-wrap">
                          <table className="lumen-table">
                            <thead>
                              <tr>
                                <th>Order ID</th>
                                <th>Customer</th>
                                <th>Source</th>
                                <th>Date</th>
                                <th style={{ textAlign: 'right' }}>Amount</th>
                                <th>Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredOrders.map((o: any) => (
                                <tr key={o.id}>
                                  <td className="font-mono text-xs tabular-nums">
                                    #{o.id.slice(-5).toUpperCase()}
                                  </td>
                                  <td className="text-xs">{o.users?.email || o.user_id.slice(0, 8)}</td>
                                  <td className="text-xs capitalize" style={{ color: 'var(--text-mute)' }}>
                                    {o.source}
                                  </td>
                                  <td className="font-mono text-xs tabular-nums" style={{ color: 'var(--text-mute)' }}>
                                    {new Date(o.created_at).toLocaleDateString()}
                                  </td>
                                  <td
                                    className="font-mono text-xs tabular-nums font-semibold"
                                    style={{ textAlign: 'right', color: 'var(--accent)' }}
                                  >
                                    ৳{Number(o.amount_paid).toLocaleString()}
                                  </td>
                                  <td className="text-xs font-medium capitalize">
                                    <span
                                      style={{
                                        color:
                                          o.status === 'completed'
                                            ? '#16a34a'
                                            : o.status === 'pending'
                                              ? '#d97706'
                                              : 'var(--text-mute)',
                                      }}
                                    >
                                      {o.status}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* ── ADD FUND & TRANSACTIONS LEDGER ── */}
              {activeTab === 'transactions' && (
                <div className="flex flex-col gap-5">
                  {/* Pending Manual & Screenshot Topup Review Queue */}
                  {pendingManualTopups.length > 0 && (
                    <div
                      className="rounded-xl p-4 flex flex-col gap-3"
                      style={{
                        background: 'rgba(245, 158, 11, 0.06)',
                        border: '1px solid rgba(245, 158, 11, 0.28)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Camera size={16} color="#f59e0b" />
                          <div>
                            <div className="text-xs sm:text-sm font-semibold" style={{ color: 'var(--text)' }}>
                              {isBn
                                ? `ম্যানুয়াল / স্ক্রিনশট রিচার্জ অপেক্ষমাণ (${pendingManualTopups.length})`
                                : `Pending Manual / Screenshot Payments (${pendingManualTopups.length})`}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                              {isBn
                                ? 'স্ক্রিনশট বা TrxID যাচাই করে Approve চাপলে সাথে সাথে ব্যালেন্স যোগ হবে।'
                                : 'Inspect screenshot or TrxID and click Approve to credit user balance immediately.'}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {pendingManualTopups.map((item) => (
                          <div
                            key={`${item.source}-${item.id}`}
                            className="p-3.5 rounded-xl flex flex-col gap-2.5"
                            style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-base font-bold" style={{ color: 'var(--accent)' }}>
                                    ৳{item.amount.toLocaleString()}
                                  </span>
                                  <span className="badge badge-dim">{item.method}</span>
                                </div>
                                <div className="text-xs font-medium truncate mt-0.5" style={{ color: 'var(--text)' }}>
                                  {item.userEmail}
                                </div>
                                <div className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--text-mute)' }}>
                                  {item.refCode} · {new Date(item.createdAt).toLocaleString()}
                                </div>
                              </div>

                              {item.screenshotUrl && isSafeImageUrl(item.screenshotUrl) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setScreenshotPreview({
                                      url: item.screenshotUrl,
                                      title: `${item.method} ৳${item.amount} · ${item.userEmail}`,
                                    })
                                  }
                                  className="relative rounded-lg overflow-hidden border p-0 cursor-pointer shrink-0 bg-black"
                                  style={{ borderColor: 'var(--line)', width: 64, height: 64 }}
                                  title={isBn ? 'স্ক্রিনশট বড় করে দেখুন' : 'View full screenshot'}
                                >
                                  <img
                                    src={item.screenshotUrl}
                                    alt="Payment screenshot"
                                    className="w-full h-full object-cover"
                                  />
                                  <span
                                    className="absolute bottom-0.5 right-0.5 p-0.5 rounded"
                                    style={{ background: 'rgba(0,0,0,0.75)', color: '#fff' }}
                                  >
                                    <ZoomIn size={10} />
                                  </span>
                                </button>
                              )}
                            </div>

                            <div
                              className="text-[11px] p-2 rounded-lg flex flex-col gap-1 font-mono"
                              style={{ background: 'var(--bg-2)', color: 'var(--text-dim)' }}
                            >
                              {item.senderNumber && (
                                <div>
                                  <span style={{ color: 'var(--text-mute)' }}>Sender: </span>
                                  {item.senderNumber}
                                </div>
                              )}
                              {item.trxId && (
                                <div className="break-all">
                                  <span style={{ color: 'var(--text-mute)' }}>TrxID: </span>
                                  {item.trxId}
                                </div>
                              )}
                              {item.note && (
                                <div style={{ fontFamily: 'var(--font-sans)' }}>
                                  <span style={{ color: 'var(--text-mute)' }}>Note: </span>
                                  {item.note}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                disabled={processingManualId === item.id}
                                onClick={() => approveManualTopup(item)}
                                className="btn-accent flex-1 text-xs min-h-[36px]"
                              >
                                <CheckCircle size={13} />
                                {processingManualId === item.id
                                  ? isBn
                                    ? 'প্রসেস হচ্ছে...'
                                    : 'Processing...'
                                  : isBn
                                    ? 'অনুমোদন ও ব্যালেন্স দিন'
                                    : 'Approve & Credit'}
                              </button>
                              <button
                                type="button"
                                disabled={processingManualId === item.id}
                                onClick={() => rejectManualTopup(item)}
                                className="px-3 min-h-[36px] rounded-xl text-xs font-medium cursor-pointer"
                                style={{
                                  background: 'rgba(239,68,68,0.1)',
                                  border: '1px solid rgba(239,68,68,0.28)',
                                  color: '#ef4444',
                                }}
                              >
                                {isBn ? 'বাতিল' : 'Decline'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <FundHistoryLedger
                    isAdmin
                    isBn={isBn}
                    topupSessions={topupSessions}
                    transactions={walletTransactions}
                    loading={loading}
                    initialSearch={ledgerSearch}
                    onRefresh={() => setReload((r) => r + 1)}
                  />
                </div>
              )}

              {/* ── STOCK REQUESTS ── */}
              {activeTab === 'requests' && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
                    <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
                      <Search
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: 'var(--text-faint)' }}
                      />
                      <input
                        type="search"
                        value={reqSearch}
                        onChange={(e) => setReqSearch(e.target.value)}
                        aria-label="Search requests"
                        style={{ ...inputStyle, paddingLeft: '2.1rem' }}
                      />
                    </div>
                    <div
                      className="flex items-center p-1 rounded-lg gap-0.5 w-full sm:w-auto"
                      style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                    >
                      {(['pending', 'done', 'all'] as const).map((st) => (
                        <button
                          key={st}
                          onClick={() => setReqStatusFilter(st)}
                          className="flex-1 sm:flex-initial px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium cursor-pointer capitalize"
                          style={{
                            background: reqStatusFilter === st ? 'var(--accent-s)' : 'transparent',
                            color: reqStatusFilter === st ? 'var(--accent)' : 'var(--text-mute)',
                            border: 'none',
                          }}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    className="rounded-xl overflow-hidden"
                    style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                  >
                    {filteredRequests.length === 0 ? (
                      <div className="p-10 text-center text-sm" style={{ color: 'var(--text-mute)' }}>
                        {isBn ? 'কোনো রিকোয়েস্ট নেই।' : 'No requests in this view.'}
                      </div>
                    ) : (
                      <>
                        {/* Mobile Requests Cards */}
                        <div className="md:hidden divide-y" style={{ borderColor: 'var(--line)' }}>
                          {filteredRequests.map((r) => (
                            <div
                              key={r.id}
                              className="p-3.5 flex flex-col gap-2.5"
                              style={{ borderBottom: '1px solid var(--line)' }}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-sm truncate" style={{ color: 'var(--text)' }}>
                                    {r.product_name}
                                  </div>
                                  {r.note && (
                                    <div className="text-xs mt-0.5 break-words" style={{ color: 'var(--text-mute)' }}>
                                      {r.note}
                                    </div>
                                  )}
                                  <div className="text-[11px] mt-1 font-mono" style={{ color: 'var(--text-mute)' }}>
                                    {r.users?.email || '—'} · {new Date(r.created_at).toLocaleDateString()}
                                  </div>
                                </div>
                                <span
                                  className="text-xs font-medium shrink-0"
                                  style={{ color: r.stat === 'done' ? '#16a34a' : '#d97706' }}
                                >
                                  {r.stat === 'done' ? 'Done' : 'Pending'}
                                </span>
                              </div>
                              {r.stat === 'pending' && (
                                <button
                                  onClick={() => doneReq(r.id)}
                                  className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                                  style={{
                                    background: 'var(--accent-s)',
                                    border: '1px solid var(--accent-g)',
                                    color: 'var(--accent)',
                                  }}
                                >
                                  <CheckCircle size={13} /> Mark Done
                                </button>
                              )}
                            </div>
                          ))}
                        </div>

                        {/* Desktop Requests Table */}
                        <div className="hidden md:block table-wrap">
                          <table className="lumen-table">
                            <thead>
                              <tr>
                                <th>Requested Item</th>
                                <th>Customer</th>
                                <th>Date</th>
                                <th>Status</th>
                                <th style={{ textAlign: 'right' }}>Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredRequests.map((r) => (
                                <tr key={r.id}>
                                  <td>
                                    <div className="font-semibold text-xs" style={{ color: 'var(--text)' }}>
                                      {r.product_name}
                                    </div>
                                    {r.note && (
                                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-mute)' }}>
                                        {r.note}
                                      </div>
                                    )}
                                  </td>
                                  <td className="text-xs">{r.users?.email || '—'}</td>
                                  <td className="font-mono text-xs tabular-nums" style={{ color: 'var(--text-mute)' }}>
                                    {new Date(r.created_at).toLocaleDateString()}
                                  </td>
                                  <td className="text-xs font-medium">
                                    <span style={{ color: r.stat === 'done' ? '#16a34a' : '#d97706' }}>
                                      {r.stat === 'done' ? 'Done' : 'Pending'}
                                    </span>
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    {r.stat === 'pending' && (
                                      <button
                                        onClick={() => doneReq(r.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer"
                                        style={{
                                          background: 'var(--accent-s)',
                                          border: '1px solid var(--accent-g)',
                                          color: 'var(--accent)',
                                        }}
                                      >
                                        <CheckCircle size={12} /> Mark Done
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* ── ANNOUNCEMENTS ── */}
              {activeTab === 'announcements' && (
                <div className="flex flex-col gap-3">
                  {/* Live Badge Counter Sync Strip */}
                  <div
                    className="rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: 'var(--accent-s)', border: '1px solid var(--accent-g)' }}
                      >
                        <Bell size={16} color="var(--accent)" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold" style={{ color: 'var(--text)' }}>
                          {isBn ? 'ইউজার নোটিফিকেশন কাউন্টার সিঙ্ক' : 'User Notification Badge Counter'}
                        </div>
                        <div className="text-[11px] sm:text-xs flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5" style={{ color: 'var(--text-mute)' }}>
                          <span>
                            {isBn ? 'অ্যাক্টিভ' : 'Active'}: <strong className="font-mono" style={{ color: 'var(--text)' }}>{notificationBadge.totalActiveCount}</strong>
                          </span>
                          <span>
                            {isBn ? 'অপঠিত ব্যাজ' : 'Unread Badge'}: <strong className="font-mono" style={{ color: notificationBadge.unreadCount > 0 ? 'var(--accent)' : 'var(--text)' }}>{notificationBadge.unreadCount}</strong>
                          </span>
                          <span>
                            {isBn ? 'পঠিত' : 'Read'}: <strong className="font-mono" style={{ color: 'var(--text)' }}>{notificationBadge.readCount}</strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {notificationBadge.unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void notificationBadge.markAllAsRead()}
                          className="btn-ghost text-xs py-1.5 px-3 rounded-lg"
                        >
                          {isBn ? 'সব পঠিত করুন' : 'Clear Unread'}
                        </button>
                      )}
                      {notificationBadge.totalActiveCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            void notificationBadge.resetAllCounters();
                            showSuccess(isBn ? 'রিড স্টেট রিসেট হয়েছে' : 'Read counters reset for preview');
                          }}
                          className="btn-ghost text-xs py-1.5 px-3 rounded-lg"
                        >
                          {isBn ? 'রিড রিসেট' : 'Reset Read State'}
                        </button>
                      )}
                      {notificationBadge.isNativeApp && (
                        <button
                          type="button"
                          onClick={() => {
                            const latest = announcements.find((a) => a.is_active);
                            window.AndroidBridge?.scheduleNotification?.(
                              latest?.title || 'Panel Bazaar BD',
                              latest?.message || 'New notification badge test',
                              latest?.type === 'emergency' ? 'pb_urgent' : 'pb_announcements',
                              '/',
                              5
                            );
                            showSuccess(
                              isBn
                                ? '৫ সেকেন্ড পর নোটিফিকেশন আসবে — এখনই হোম বাটন চাপুন'
                                : 'Scheduled for 5s — press Home now to see the launcher icon badge'
                            );
                          }}
                          className="btn-accent text-xs py-1.5 px-3 rounded-lg"
                        >
                          {isBn ? '৫ সে. হোম ব্যাজ টেস্ট' : '5s Home Badge Test'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Server-Side Native Push Dispatch Card */}
                  <div
                    className="rounded-xl p-3.5 sm:p-4 flex flex-col gap-3"
                    style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                          style={{
                            background: pushStatus?.fcmConfigured
                              ? 'rgba(16, 185, 129, 0.12)'
                              : 'var(--glass)',
                            border: `1px solid ${
                              pushStatus?.fcmConfigured ? 'rgba(16, 185, 129, 0.3)' : 'var(--line-2)'
                            }`,
                          }}
                        >
                          <Radio
                            size={16}
                            color={pushStatus?.fcmConfigured ? '#10b981' : 'var(--text-mute)'}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold flex items-center gap-2 flex-wrap" style={{ color: 'var(--text)' }}>
                            <span>
                              {isBn ? 'সার্ভার-সাইড নেটিভ পুশ সিস্টেম' : 'Server-Side Native Push Delivery'}
                            </span>
                            <span
                              className="text-[11px] font-mono px-2 py-0.5 rounded-md"
                              style={{
                                background: pushStatus?.fcmConfigured
                                  ? 'rgba(16, 185, 129, 0.14)'
                                  : 'rgba(245, 158, 11, 0.14)',
                                color: pushStatus?.fcmConfigured ? '#10b981' : '#f59e0b',
                              }}
                            >
                              {pushStatus?.fcmConfigured
                                ? `FCM Ready (${pushStatus.fcmProjectId})`
                                : isBn
                                  ? 'FCM কনফিগার প্রয়োজন'
                                  : 'FCM Setup Required'}
                            </span>
                          </div>
                          <div className="text-[11px] sm:text-xs flex flex-wrap items-center gap-x-3 gap-y-1 mt-1" style={{ color: 'var(--text-mute)' }}>
                            <span>
                              {isBn ? 'অ্যান্ড্রয়েড ডিভাইস' : 'Android Devices'}:{' '}
                              <strong className="font-mono" style={{ color: 'var(--text)' }}>
                                {pushStatus?.registeredAndroidCount ?? 0}
                              </strong>{' '}
                              (+ all_users topic)
                            </span>
                            <span>
                              {isBn ? 'ওয়েব পুশ' : 'Web Push'}:{' '}
                              <strong className="font-mono" style={{ color: 'var(--text)' }}>
                                {pushStatus?.registeredWebPushCount ?? 0}
                              </strong>{' '}
                              ({pushStatus?.webPushConfigured ? 'VAPID On' : 'VAPID Off'})
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void refreshPushStatus()}
                          className="btn-ghost text-xs py-1.5 px-3 rounded-lg"
                        >
                          <RefreshCw size={12} /> {isBn ? 'স্ট্যাটাস' : 'Refresh'}
                        </button>
                        <button
                          type="button"
                          disabled={pushSending}
                          onClick={() => {
                            const latest = announcements.find((a) => a.is_active);
                            void dispatchNativePush({
                              title: latest?.title || 'Panel Bazaar BD',
                              message:
                                latest?.message ||
                                (isBn
                                  ? 'অ্যাডমিন প্যানেল থেকে টেস্ট নেটিভ নোটিফিকেশন!'
                                  : 'Test native push notification from Admin Panel!'),
                              channel:
                                latest?.type === 'emergency'
                                  ? 'pb_urgent'
                                  : latest?.type === 'warning'
                                    ? 'pb_orders'
                                    : 'pb_announcements',
                              targetPath: '/',
                              audience: 'all',
                            });
                          }}
                          className="btn-accent text-xs py-1.5 px-3 rounded-lg"
                        >
                          <Send size={12} />{' '}
                          {pushSending
                            ? isBn
                              ? 'পাঠানো হচ্ছে...'
                              : 'Sending...'
                            : isBn
                              ? 'সবাইকে টেস্ট পুশ পাঠান'
                              : 'Send Test Push Now'}
                        </button>
                      </div>
                    </div>

                    {!pushStatus?.fcmConfigured && (
                      <div
                        className="text-[11px] rounded-lg px-3 py-2 leading-relaxed"
                        style={{
                          background: 'rgba(245, 158, 11, 0.08)',
                          border: '1px solid rgba(245, 158, 11, 0.22)',
                          color: 'var(--text-dim)',
                        }}
                      >
                        {isBn
                          ? 'অ্যাপ বন্ধ থাকলেও ব্যাকগ্রাউন্ডে নেটিভ অ্যান্ড্রয়েড নোটিফিকেশন পাঠাতে Settings -> Secrets-এ Firebase Service Account JSON (FCM_SERVICE_ACCOUNT_JSON) যোগ করুন এবং android-kotlin/app/ ফোল্ডারে google-services.json দিয়ে APK বিল্ড করুন।'
                          : 'To deliver native Android notifications when the app is closed, set FCM_SERVICE_ACCOUNT_JSON in server environment secrets and build your APK with google-services.json in android-kotlin/app/.'}
                      </div>
                    )}

                    {pushStatus?.recentDeliveries && pushStatus.recentDeliveries.length > 0 && (
                      <div className="pt-2 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--line)' }}>
                        <div className="text-[11px] font-semibold" style={{ color: 'var(--text-mute)' }}>
                          {isBn ? 'সর্বশেষ সার্ভার পুশ লগ' : 'Recent Server Push Deliveries'}
                        </div>
                        <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
                          {pushStatus.recentDeliveries.slice(0, 4).map((log) => (
                            <div
                              key={log.id}
                              className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg"
                              style={{ background: 'var(--glass)' }}
                            >
                              <span className="truncate font-medium" style={{ color: 'var(--text)' }}>
                                {log.title}
                              </span>
                              <span className="font-mono shrink-0" style={{ color: 'var(--text-mute)' }}>
                                {log.fcmTopicSent ? 'FCM:Topic' : `FCM:${log.fcmDirectSent}`} · Web:{log.webPushSent}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div
                    className="rounded-xl overflow-hidden"
                    style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                  >
                    {announcements.length === 0 ? (
                      <div className="p-10 text-center">
                        <p className="text-sm font-medium mb-3" style={{ color: 'var(--text-mute)' }}>
                          {isBn ? 'কোনো ঘোষণা নেই।' : 'No announcements published yet.'}
                        </p>
                        <button onClick={openAddAnn} className="btn-accent text-xs py-2 px-4">
                          <Plus size={13} /> {isBn ? 'ঘোষণা যোগ করুন' : 'Create Announcement'}
                        </button>
                      </div>
                    ) : (
                    <>
                      {/* Mobile Announcements Cards */}
                      <div className="md:hidden divide-y" style={{ borderColor: 'var(--line)' }}>
                        {announcements.map((a) => (
                          <div
                            key={a.id}
                            className="p-3.5 flex flex-col gap-2.5"
                            style={{ borderBottom: '1px solid var(--line)' }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-sm" style={{ color: 'var(--text)' }}>
                                  {a.title}
                                </div>
                                <div className="text-xs mt-1 line-clamp-2" style={{ color: 'var(--text-mute)' }}>
                                  {a.message}
                                </div>
                              </div>
                              <span
                                className="inline-flex items-center gap-1 text-[11px] font-medium capitalize shrink-0"
                                style={{
                                  color:
                                    a.type === 'emergency'
                                      ? '#dc2626'
                                      : a.type === 'warning'
                                        ? '#d97706'
                                        : 'var(--accent)',
                                }}
                              >
                                {a.type === 'emergency' && <AlertTriangle size={12} />}
                                {a.type}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => toggleAnn(a.id, a.is_active)}
                                className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                                style={{
                                  background: a.is_active ? 'var(--accent-s)' : 'var(--glass)',
                                  color: a.is_active ? 'var(--accent)' : 'var(--text-mute)',
                                  border: '1px solid var(--line)',
                                }}
                              >
                                {a.is_active ? 'Active' : 'Off'}
                              </button>
                              <button
                                type="button"
                                disabled={pushSending}
                                onClick={() =>
                                  void dispatchNativePush({
                                    title: a.title,
                                    message: a.message,
                                    channel:
                                      a.type === 'emergency'
                                        ? 'pb_urgent'
                                        : a.type === 'warning'
                                          ? 'pb_orders'
                                          : 'pb_announcements',
                                    targetPath: '/',
                                    audience: 'all',
                                  })
                                }
                                className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                                style={{
                                  background: 'var(--accent-s)',
                                  border: '1px solid var(--accent-g)',
                                  color: 'var(--accent)',
                                }}
                              >
                                <Send size={13} /> {isBn ? 'পুশ' : 'Push'}
                              </button>
                              <button
                                onClick={() => {
                                  setEditAnn(a);
                                  setAnnTitle(a.title);
                                  setAnnMessage(a.message);
                                  setAnnType(a.type);
                                  setAnnActive(a.is_active);
                                  setAnnPushNow(false);
                                  setAnnTargetPath('/');
                                  setAnnImageUrl('');
                                  setAnnCopyText('');
                                  setAnnCopyLabel('');
                                  setAnnAudience('all');
                                  setAnnTargetUserQuery('');
                                  setShowAnn(true);
                                }}
                                className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                                style={{
                                  background: 'var(--glass)',
                                  border: '1px solid var(--line-2)',
                                  color: 'var(--text-dim)',
                                }}
                              >
                                <Edit2 size={13} /> Edit
                              </button>
                              <button
                                onClick={() => delAnn(a.id)}
                                aria-label="Delete announcement"
                                className="w-9 min-h-[36px] rounded-lg flex items-center justify-center cursor-pointer shrink-0"
                                style={{
                                  background: 'rgba(239,68,68,0.08)',
                                  border: '1px solid rgba(239,68,68,0.2)',
                                  color: '#ef4444',
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Announcements Table */}
                      <div className="hidden md:block table-wrap">
                        <table className="lumen-table">
                          <thead>
                            <tr>
                              <th>Announcement</th>
                              <th>Type</th>
                              <th>Status</th>
                              <th style={{ textAlign: 'right' }}>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {announcements.map((a) => (
                              <tr key={a.id}>
                                <td>
                                  <div className="font-semibold text-xs" style={{ color: 'var(--text)' }}>
                                    {a.title}
                                  </div>
                                  <div className="text-[11px] mt-0.5 max-w-md truncate" style={{ color: 'var(--text-mute)' }}>
                                    {a.message}
                                  </div>
                                </td>
                                <td className="text-xs capitalize">
                                  <span
                                    className="inline-flex items-center gap-1"
                                    style={{
                                      color:
                                        a.type === 'emergency'
                                          ? '#dc2626'
                                          : a.type === 'warning'
                                            ? '#d97706'
                                            : 'var(--accent)',
                                    }}
                                  >
                                    {a.type === 'emergency' && <AlertTriangle size={12} />}
                                    {a.type}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    onClick={() => toggleAnn(a.id, a.is_active)}
                                    className="px-2 py-1 rounded-md text-xs font-medium cursor-pointer"
                                    style={{
                                      background: a.is_active ? 'var(--accent-s)' : 'var(--glass)',
                                      color: a.is_active ? 'var(--accent)' : 'var(--text-mute)',
                                      border: '1px solid var(--line)',
                                    }}
                                  >
                                    {a.is_active ? 'Active' : 'Off'}
                                  </button>
                                </td>
                                <td>
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      disabled={pushSending}
                                      title={isBn ? 'নেটিভ পুশ পাঠান' : 'Send Native Push Now'}
                                      onClick={() =>
                                        void dispatchNativePush({
                                          title: a.title,
                                          message: a.message,
                                          channel:
                                            a.type === 'emergency'
                                              ? 'pb_urgent'
                                              : a.type === 'warning'
                                                ? 'pb_orders'
                                                : 'pb_announcements',
                                          targetPath: '/',
                                          audience: 'all',
                                        })
                                      }
                                      className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer"
                                      style={{
                                        background: 'var(--accent-s)',
                                        border: '1px solid var(--accent-g)',
                                        color: 'var(--accent)',
                                      }}
                                    >
                                      <Send size={12} />
                                    </button>
                                    <button
                                      onClick={() => {
                                        setEditAnn(a);
                                        setAnnTitle(a.title);
                                        setAnnMessage(a.message);
                                        setAnnType(a.type);
                                        setAnnActive(a.is_active);
                                        setAnnPushNow(false);
                                        setAnnTargetPath('/');
                                        setAnnImageUrl('');
                                        setAnnCopyText('');
                                        setAnnCopyLabel('');
                                        setAnnAudience('all');
                                        setAnnTargetUserQuery('');
                                        setShowAnn(true);
                                      }}
                                      className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer"
                                      style={{
                                        background: 'var(--glass)',
                                        border: '1px solid var(--line-2)',
                                        color: 'var(--text-dim)',
                                      }}
                                    >
                                      <Edit2 size={12} />
                                    </button>
                                    <button
                                      onClick={() => delAnn(a.id)}
                                      className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer"
                                      style={{
                                        background: 'rgba(239,68,68,0.08)',
                                        border: '1px solid rgba(239,68,68,0.2)',
                                        color: '#ef4444',
                                      }}
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
                </div>
              )}

              {/* ── BRANDING ── */}
              {activeTab === 'branding' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
                  <form
                    onSubmit={saveBrand}
                    className="lg:col-span-7 p-4 sm:p-5 rounded-xl flex flex-col gap-4"
                    style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                  >
                    <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                      {isBn ? 'ব্র্যান্ড, সাপোর্ট ও পেআউট সেটিংস' : 'Site Branding, Support & Payout Tutorial'}
                    </div>
                    <Field label={isBn ? 'সাইটের নাম' : 'Site Name'}>
                      <input
                        style={inputStyle}
                        type="text"
                        value={brandName}
                        onChange={(e) => setBrandName(e.target.value)}
                      />
                    </Field>
                    <Field label={isBn ? 'লোগো (আপলোড বা URL)' : 'Logo (Upload or URL)'}>
                      <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label
                            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                            style={{
                              background: 'var(--accent-s)',
                              border: '1px solid var(--accent-g)',
                              color: 'var(--accent)',
                            }}
                          >
                            <Upload size={13} />
                            <span>
                              {uploadingLogo
                                ? isBn
                                  ? 'আপলোড হচ্ছে...'
                                  : 'Uploading...'
                                : isBn
                                  ? 'লোগো আপলোড করুন'
                                  : 'Upload Logo'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              className="hidden"
                              disabled={uploadingLogo}
                              onChange={(e) => {
                                handleImageUpload(e.target.files?.[0], 'logo');
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {brandLogo && (
                            <button
                              type="button"
                              onClick={() => setBrandLogo('')}
                              className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs cursor-pointer"
                              style={{
                                background: 'var(--glass)',
                                border: '1px solid var(--line-2)',
                                color: 'var(--text-mute)',
                              }}
                            >
                              {isBn ? 'মুছুন' : 'Clear'}
                            </button>
                          )}
                        </div>
                        <input
                          style={inputStyle}
                          type="text"
                          value={brandLogo}
                          onChange={(e) => setBrandLogo(e.target.value)}
                        />
                      </div>
                    </Field>
                    <Field label={isBn ? 'অ্যাক্সেন্ট রঙ' : 'Primary Accent Color'}>
                      <div className="flex items-center gap-2">
                        <input
                          style={{ ...inputStyle, flex: 1 }}
                          type="text"
                          value={brandColor}
                          onChange={(e) => setBrandColor(e.target.value)}
                        />
                        <input
                          type="color"
                          value={brandColor}
                          onChange={(e) => setBrandColor(e.target.value)}
                          className="w-10 h-10 rounded-lg cursor-pointer border-0 bg-transparent p-0 shrink-0"
                        />
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        {['#10b981', '#2563eb', '#f59e0b', '#e11d48', '#8b5cf6'].map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setBrandColor(hex)}
                            aria-label={`Use color ${hex}`}
                            className="w-6 h-6 rounded-full cursor-pointer border"
                            style={{
                              background: hex,
                              borderColor: brandColor === hex ? 'var(--text)' : 'transparent',
                            }}
                          />
                        ))}
                      </div>
                    </Field>

                    {/* Support Phone (syncs Call + WhatsApp + Telegram across Home & Payout Tutorial) */}
                    <Field label={isBn ? 'সাপোর্ট ও পেমেন্ট নম্বর (কল + WhatsApp + Telegram)' : 'Support & Payment Number (Call + WhatsApp + Telegram)'}>
                      <div className="flex items-center gap-2">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                          style={{ background: 'var(--accent-s)', border: '1px solid var(--accent-g)', color: 'var(--accent)' }}
                        >
                          <Phone size={15} />
                        </div>
                        <input
                          style={{ ...inputStyle, flex: 1 }}
                          type="tel"
                          placeholder={DEFAULT_SUPPORT_PHONE}
                          value={supportPhone}
                          onChange={(e) => setSupportPhone(e.target.value)}
                        />
                      </div>
                      {(() => {
                        const links = buildSupportContactLinks(supportPhone);
                        return (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] mt-1 font-mono" style={{ color: 'var(--text-mute)' }}>
                            <span>WA: {links.whatsappUrl.replace('https://', '')}</span>
                            <span>·</span>
                            <span>TG: {links.telegramUrl.replace('https://', '')}</span>
                          </div>
                        );
                      })()}
                    </Field>

                    {/* Custom Payout Page Tutorial */}
                    <Field label={isBn ? 'পেআউট / অ্যাড ফান্ড টিউটোরিয়াল (ঐচ্ছিক কাস্টম টেক্সট)' : 'Payout / Add Fund Tutorial Text (Optional Override)'}>
                      <textarea
                        style={{ ...textareaStyle, minHeight: 88 }}
                        placeholder={
                          isBn
                            ? 'খালি রাখলে বাংলা-ইংরেজি অটো গাইড দেখাবে। পেমেন্ট করার নিয়ম ও নম্বর এখানে লিখতে পারেন...'
                            : 'Leave blank to use default bilingual guide, or enter custom manual payment & Send Money instructions...'
                        }
                        value={payoutTutorial}
                        onChange={(e) => setPayoutTutorial(e.target.value)}
                      />
                    </Field>

                    {/* Database-Controlled App Launcher Icon */}
                    <div
                      className="p-3.5 rounded-xl flex flex-col gap-3"
                      style={{ background: 'var(--input-bg)', border: '1px solid var(--line)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
                            {isBn ? 'অ্যাপ লঞ্চার আইকন কন্ট্রোল (Database)' : 'App Launcher Icon Controller (Database)'}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                            {isBn
                              ? 'প্রিসেট থিম সাথে সাথে অ্যাপ আইকন বদলাবে; কাস্টম ছবি পরের APK বিল্ডে যুক্ত হবে।'
                              : 'Presets switch the Android launcher icon immediately; custom image builds into the next APK release.'}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {[
                          { id: 'default', label: 'Emerald', bg: '#080808', fg: '#10b981' },
                          { id: 'gold', label: 'Lux Gold', bg: '#161209', fg: '#f59e0b' },
                          { id: 'cyber', label: 'Cyber', bg: '#050d1a', fg: '#06b6d4' },
                          { id: 'crimson', label: 'Crimson', bg: '#19080c', fg: '#ef4444' },
                          { id: 'royal', label: 'Royal', bg: '#0e0b24', fg: '#8b5cf6' },
                          { id: 'obsidian', label: 'Obsidian', bg: '#18181b', fg: '#e4e4e7' },
                        ].map((preset) => {
                          const active = launcherIconStyle === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setLauncherIconStyle(preset.id)}
                              className="p-2 rounded-xl flex flex-col items-center gap-1.5 cursor-pointer transition-all"
                              style={{
                                background: active ? 'var(--accent-s)' : 'var(--bg-1)',
                                border: active ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                              }}
                            >
                              <span
                                className="w-8 h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold shadow-inner"
                                style={{ background: preset.bg, color: preset.fg, border: `1px solid ${preset.fg}44` }}
                              >
                                PB
                              </span>
                              <span className="text-[10px] font-medium truncate w-full text-center" style={{ color: active ? 'var(--accent)' : 'var(--text-dim)' }}>
                                {preset.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-col gap-2 pt-1">
                        <label className="text-[11px] font-medium" style={{ color: 'var(--text-mute)' }}>
                          {isBn ? 'কাস্টম লঞ্চার আইকন ইমেজ (Workflow Build-এর জন্য)' : 'Custom Launcher Icon Image (Synced to Next APK Build)'}
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          {launcherIconUrl && isSafeImageUrl(launcherIconUrl) && (
                            <img
                              src={launcherIconUrl}
                              alt="Launcher Icon Preview"
                              className="w-10 h-10 rounded-xl object-cover shrink-0 border"
                              style={{ borderColor: 'var(--line)' }}
                            />
                          )}
                          <label
                            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                            style={{
                              background: 'var(--accent-s)',
                              border: '1px solid var(--accent-g)',
                              color: 'var(--accent)',
                            }}
                          >
                            <Upload size={12} />
                            <span>
                              {uploadingLauncherIcon
                                ? (isBn ? 'আপলোড হচ্ছে...' : 'Uploading...')
                                : (isBn ? 'আইকন ছবি আপলোড' : 'Upload Icon PNG/WebP')}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              disabled={uploadingLauncherIcon}
                              onChange={(e) => {
                                handleImageUpload(e.target.files?.[0], 'launcher_icon');
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {launcherIconUrl && (
                            <button
                              type="button"
                              onClick={() => setLauncherIconUrl('')}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs cursor-pointer"
                              style={{ background: 'var(--glass)', border: '1px solid var(--line-2)', color: 'var(--text-mute)' }}
                            >
                              {isBn ? 'রিসেট' : 'Reset'}
                            </button>
                          )}
                        </div>
                        <input
                          style={inputStyle}
                          type="text"
                          placeholder="https://... (optional custom 512x512 icon URL)"
                          value={launcherIconUrl}
                          onChange={(e) => setLauncherIconUrl(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="pt-2">
                      <button type="submit" className="btn-accent w-full sm:w-auto text-xs py-2.5 px-5">
                        <Save size={14} /> {isBn ? 'সব সেটিংস সেভ করুন' : 'Save Branding & Settings'}
                      </button>
                    </div>
                  </form>

                  {/* Live Preview */}
                  <div
                    className="lg:col-span-5 p-4 sm:p-5 rounded-xl flex flex-col gap-4"
                    style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                  >
                    <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                      {isBn ? 'লাইভ প্রিভিউ' : 'Live Preview'}
                    </div>
                    <div
                      className="p-4 rounded-xl flex items-center justify-between gap-3"
                      style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {brandLogo && isSafeImageUrl(brandLogo) ? (
                          <img
                            src={brandLogo}
                            alt="Brand preview"
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-lg object-cover shrink-0"
                          />
                        ) : (
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                            style={{ background: `${brandColor}20`, border: `1px solid ${brandColor}66` }}
                          >
                            <Layers size={15} color={brandColor} />
                          </div>
                        )}
                        <span className="font-semibold text-sm truncate" style={{ color: 'var(--text)' }}>
                          {brandName || 'Panel Bazaar BD'}
                        </span>
                      </div>
                      <span
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-black shrink-0"
                        style={{ background: brandColor }}
                      >
                        Buy Now
                      </span>
                    </div>

                    <div
                      className="p-3.5 rounded-xl flex items-center justify-between gap-3"
                      style={{ background: 'var(--bg)', border: '1px solid var(--line)' }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
                          {isBn ? 'অ্যাপ আইকন প্রিভিউ' : 'App Icon Preview'}
                        </div>
                        <div className="text-[11px] font-mono mt-0.5 capitalize" style={{ color: 'var(--text-mute)' }}>
                          {launcherIconUrl ? 'Custom Image Icon' : `Preset: ${launcherIconStyle}`}
                        </div>
                      </div>
                      {launcherIconUrl && isSafeImageUrl(launcherIconUrl) ? (
                        <img
                          src={launcherIconUrl}
                          alt="Icon"
                          className="w-12 h-12 rounded-2xl object-cover border shrink-0"
                          style={{ borderColor: 'var(--line)' }}
                        />
                      ) : (
                        <div
                          className="w-12 h-12 rounded-2xl flex items-center justify-center font-mono font-bold text-sm shrink-0 border"
                          style={{
                            background:
                              launcherIconStyle === 'gold'
                                ? '#161209'
                                : launcherIconStyle === 'cyber'
                                  ? '#050d1a'
                                  : launcherIconStyle === 'crimson'
                                    ? '#19080c'
                                    : launcherIconStyle === 'royal'
                                      ? '#0e0b24'
                                      : launcherIconStyle === 'obsidian'
                                        ? '#18181b'
                                        : '#080808',
                            color:
                              launcherIconStyle === 'gold'
                                ? '#f59e0b'
                                : launcherIconStyle === 'cyber'
                                  ? '#06b6d4'
                                  : launcherIconStyle === 'crimson'
                                    ? '#ef4444'
                                    : launcherIconStyle === 'royal'
                                      ? '#8b5cf6'
                                      : launcherIconStyle === 'obsidian'
                                        ? '#e4e4e7'
                                        : '#10b981',
                            borderColor: 'var(--line-2)',
                          }}
                        >
                          PB
                        </div>
                      )}
                    </div>
                  </div>

                  {/* App In-App OTA Update Manager */}
                  <form
                    onSubmit={saveOtaUpdate}
                    className="lg:col-span-12 p-4 sm:p-5 rounded-xl flex flex-col gap-4"
                    style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Smartphone size={16} color="var(--accent)" />
                        <div>
                          <div className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
                            {isBn ? 'অ্যাপ ইন-অ্যাপ আপডেট কন্ট্রোল (Skippable / Non-Skippable)' : 'In-App Android OTA Update Policy'}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                            {isBn
                              ? 'নতুন রিলিজ এলে এখান থেকেই ঠিক করুন ইউজার আপডেট স্কিপ করতে পারবে কিনা (GitHub Release সহ কাজ করে)।'
                              : 'Control whether app releases require a mandatory (Non-Skippable) update or allow Skip/Later.'}
                          </div>
                        </div>
                      </div>
                      {window.AndroidBridge?.getAppVersionName?.() && (
                        <span className="badge badge-dim font-mono">
                          Installed: v{window.AndroidBridge.getAppVersionName()} (#{window.AndroidBridge.getAppVersionCode?.() || 1})
                        </span>
                      )}
                    </div>

                    {/* Update Type Selector: Skippable vs Non-Skippable */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setOtaForceUpdate(false)}
                        className="p-3.5 rounded-xl text-left flex items-start gap-3 cursor-pointer"
                        style={{
                          background: !otaForceUpdate ? 'var(--accent-s)' : 'var(--input-bg)',
                          border: !otaForceUpdate ? '1.5px solid var(--accent)' : '1px solid var(--line)',
                        }}
                      >
                        <Unlock size={18} className="shrink-0 mt-0.5" style={{ color: !otaForceUpdate ? 'var(--accent)' : 'var(--text-mute)' }} />
                        <div>
                          <div className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
                            {isBn ? 'স্কিপেবল আপডেট (Skippable)' : 'Skippable Update (Optional)'}
                          </div>
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-mute)' }}>
                            {isBn
                              ? 'ইউজার Update অথবা Later / Skip চাপতে পারবে।'
                              : 'Users can tap Update Now or dismiss with Later.'}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setOtaForceUpdate(true)}
                        className="p-3.5 rounded-xl text-left flex items-start gap-3 cursor-pointer"
                        style={{
                          background: otaForceUpdate ? 'rgba(239,68,68,0.1)' : 'var(--input-bg)',
                          border: otaForceUpdate ? '1.5px solid #ef4444' : '1px solid var(--line)',
                        }}
                      >
                        <Lock size={18} className="shrink-0 mt-0.5" style={{ color: otaForceUpdate ? '#ef4444' : 'var(--text-mute)' }} />
                        <div>
                          <div className="text-xs font-semibold" style={{ color: otaForceUpdate ? '#f87171' : 'var(--text)' }}>
                            {isBn ? 'নন-স্কিপেবল আপডেট (বাধ্যতামূলক)' : 'Non-Skippable Update (Force Update)'}
                          </div>
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-mute)' }}>
                            {isBn
                              ? 'নতুন রিলিজ ছাড়লে আপডেট না করা পর্যন্ত অ্যাপ ব্যবহার করা যাবে না।'
                              : 'Blocks Back button & dismissal until user installs the latest release.'}
                          </div>
                        </div>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <Field label={isBn ? 'সর্বনিম্ন বাধ্যতামূলক Version Code' : 'Min Required Version Code'}>
                        <input
                          style={inputStyle}
                          type="number"
                          min={0}
                          placeholder="e.g. 20 (optional)"
                          value={otaMinVersionCode}
                          onChange={(e) => setOtaMinVersionCode(e.target.value)}
                        />
                      </Field>
                      <Field label={isBn ? 'কাস্টম Version Code (ঐচ্ছিক)' : 'Custom Override Code (Opt.)'}>
                        <input
                          style={inputStyle}
                          type="number"
                          min={1}
                          placeholder="e.g. 25"
                          value={otaVersionCode}
                          onChange={(e) => setOtaVersionCode(e.target.value)}
                        />
                      </Field>
                      <Field label={isBn ? 'Version Name' : 'Version Name'}>
                        <input
                          style={inputStyle}
                          type="text"
                          placeholder="e.g. 1.0.25"
                          value={otaVersionName}
                          onChange={(e) => setOtaVersionName(e.target.value)}
                        />
                      </Field>
                      <Field label={isBn ? 'দ্রুত CDN APK লিংক (ঐচ্ছিক)' : 'Custom CDN APK URL (Optional)'}>
                        <input
                          style={inputStyle}
                          type="url"
                          placeholder="https://.../release.apk"
                          value={otaApkUrl}
                          onChange={(e) => setOtaApkUrl(e.target.value)}
                        />
                      </Field>
                    </div>

                    <Field label={isBn ? 'আপডেট নোট (Changelog)' : 'Release Notes / Changelog'}>
                      <input
                        style={inputStyle}
                        type="text"
                        placeholder={isBn ? 'নতুন কী কী যুক্ত হলো...' : 'What changed in this release…'}
                        value={otaChangelog}
                        onChange={(e) => setOtaChangelog(e.target.value)}
                      />
                    </Field>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span className="text-[11px]" style={{ color: 'var(--text-mute)' }}>
                        {isBn
                          ? 'টিপস: CDN লিংক খালি রেখেও শুধু Non-Skippable সেভ করলে GitHub-এর নতুন রিলিজেই বাধ্যতামূলক আপডেট চালু হবে।'
                          : 'Tip: Leave Custom APK URL blank to apply Skippable/Non-Skippable policy automatically to your GitHub releases.'}
                      </span>
                      <div className="flex items-center gap-2">
                        {(otaApkUrl || otaVersionCode || otaMinVersionCode || otaForceUpdate) && (
                          <button
                            type="button"
                            onClick={() => {
                              setOtaApkUrl('');
                              setOtaVersionCode('');
                              setOtaMinVersionCode('');
                              setOtaVersionName('');
                              setOtaChangelog('');
                              setOtaForceUpdate(false);
                            }}
                            className="btn-ghost text-xs py-2 px-3"
                          >
                            {isBn ? 'রিসেট' : 'Reset'}
                          </button>
                        )}
                        <button type="submit" disabled={savingOta} className="btn-accent text-xs py-2.5 px-5">
                          <Save size={14} /> {savingOta ? (isBn ? 'সেভ হচ্ছে…' : 'Saving…') : (isBn ? 'আপডেট পলিসি সেভ করুন' : 'Save Update Policy')}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* ── Product Modal ── */}
      {showProd && (
        <Modal
          title={editProd ? 'Edit Product' : 'Add Product'}
          onClose={() => setShowProd(false)}
        >
          <form onSubmit={saveProd} className="flex flex-col gap-3.5">
            <Field label="Name">
              <input
                style={inputStyle}
                type="text"
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                required
              />
            </Field>
            <Field label="Description">
              <textarea
                style={textareaStyle}
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
              />
            </Field>
            <Field label="Category">
              <select style={inputStyle} value={pCat} onChange={(e) => setPCat(e.target.value)}>
                {pCat && !categories.some((c) => c.name === pCat) && (
                  <option value={pCat}>{pCat}</option>
                )}
                {categories.length === 0 && !pCat && <option value="General">General</option>}
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={isBn ? 'থাম্বনেইল (R2 স্টোরেজ)' : 'Thumbnail (R2 Storage)'}>
              <div className="flex flex-col gap-2">
                <div
                  className="p-3 rounded-xl flex items-center gap-3"
                  style={{ background: 'var(--input-bg)', border: '1px solid var(--line)' }}
                >
                  {pImg && isSafeImageUrl(pImg) ? (
                    <img
                      src={pImg}
                      alt="Thumbnail preview"
                      referrerPolicy="no-referrer"
                      className="w-16 h-12 rounded-lg object-cover shrink-0"
                      style={{ background: 'var(--bg-2)' }}
                    />
                  ) : (
                    <div
                      className="w-16 h-12 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: 'var(--bg-2)' }}
                    >
                      <ImageIcon size={18} style={{ color: 'var(--text-faint)' }} />
                    </div>
                  )}
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <label
                        className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                        style={{
                          background: 'var(--accent-s)',
                          border: '1px solid var(--accent-g)',
                          color: 'var(--accent)',
                        }}
                      >
                        <Upload size={13} />
                        <span>
                          {uploadingThumb
                            ? isBn
                              ? 'আপলোড হচ্ছে...'
                              : 'Uploading...'
                            : isBn
                              ? 'ছবি আপলোড (R2)'
                              : 'Upload to R2'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          disabled={uploadingThumb}
                          onChange={(e) => {
                            handleImageUpload(e.target.files?.[0], 'product');
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {pImg && (
                        <button
                          type="button"
                          onClick={() => setPImg('')}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs cursor-pointer"
                          style={{
                            background: 'var(--glass)',
                            border: '1px solid var(--line-2)',
                            color: 'var(--text-mute)',
                          }}
                        >
                          {isBn ? 'মুছুন' : 'Clear'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowThumbBackupUrl((prev) => !prev)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer inline-flex items-center gap-1"
                        style={{
                          background: 'transparent',
                          border: '1px dashed var(--line-2)',
                          color: 'var(--text-mute)',
                        }}
                      >
                        <Link2 size={12} /> {isBn ? 'ব্যাকআপ URL' : 'Backup URL'}
                      </button>
                    </div>
                    <div className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-faint)' }}>
                      <Cloud size={11} className="shrink-0" />
                      <span className="truncate">
                        {storageInfo?.configured
                          ? `Auto WebP · ${storageInfo.mode === 'worker' ? 'Cloudflare Worker' : 'Cloudflare R2'}: ${storageInfo.bucket}`
                          : 'Auto WebP · R2 ready'}
                      </span>
                    </div>
                  </div>
                </div>
                {showThumbBackupUrl && (
                  <input
                    style={inputStyle}
                    type="text"
                    value={pImg}
                    onChange={(e) => setPImg(e.target.value)}
                    aria-label="Backup thumbnail URL"
                  />
                )}
              </div>
            </Field>
            <div
              className="p-3 rounded-xl flex flex-col gap-2.5"
              style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text)' }}>
                  <Smartphone size={13} style={{ color: 'var(--accent)' }} />
                  <span>{isBn ? 'অ্যাপ ও সেটআপ গাইড (R2)' : 'App & Setup Tab (R2 Storage)'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModalAppBackupUrl((prev) => !prev)}
                  className="px-2 py-1 rounded text-[11px] font-medium cursor-pointer inline-flex items-center gap-1"
                  style={{
                    background: 'transparent',
                    border: '1px dashed var(--line-2)',
                    color: 'var(--text-mute)',
                  }}
                >
                  <Link2 size={11} /> {isBn ? 'ব্যাকআপ URL' : 'Backup URL'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label
                  className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    background: 'var(--accent-s)',
                    border: '1px solid var(--accent-g)',
                    color: 'var(--accent)',
                  }}
                >
                  <Upload size={13} />
                  <span>
                    {uploadingModalApp
                      ? isBn
                        ? 'আপলোড হচ্ছে...'
                        : 'Uploading...'
                      : pAppUrl
                        ? isBn
                          ? 'অ্যাপ ফাইল রিপ্লেস (R2)'
                          : 'Replace App File (R2)'
                        : isBn
                          ? 'অ্যাপ আপলোড (R2)'
                          : 'Upload App to R2'}
                  </span>
                  <input
                    type="file"
                    accept=".apk,.ipa,.zip,.rar,.7z,.exe,.msi,.dmg,.deb,.pdf,.txt,.json,.cfg,.conf,.ini,.bin,.png,.jpg,.jpeg,.webp,.mp4,.webm"
                    className="hidden"
                    disabled={uploadingModalApp}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setUploadingModalApp(true);
                      try {
                        const uploaded = await handleResourceUpload(file);
                        if (uploaded?.url) {
                          setPAppUrl(uploaded.url);
                          if (!pAppLabel.trim()) setPAppLabel(uploaded.fileName);
                        }
                      } finally {
                        setUploadingModalApp(false);
                      }
                    }}
                  />
                </label>
                {pAppUrl && (
                  <span className="text-[11px] font-mono truncate max-w-[200px]" style={{ color: 'var(--accent)' }}>
                    {pAppUrl.split('/').pop() || pAppUrl}
                  </span>
                )}
              </div>
              {showModalAppBackupUrl && (
                <Field label={isBn ? 'ঐচ্ছিক ব্যাকআপ URL' : 'Optional Backup URL'}>
                  <input
                    style={inputStyle}
                    type="text"
                    value={pAppUrl}
                    onChange={(e) => setPAppUrl(e.target.value)}
                    aria-label="Backup app download URL"
                  />
                </Field>
              )}
              <Field label={isBn ? 'বাটন লেবেল (ঐচ্ছিক)' : 'Download Button Label (Optional)'}>
                <input
                  style={inputStyle}
                  type="text"
                  value={pAppLabel}
                  onChange={(e) => setPAppLabel(e.target.value)}
                  aria-label="App download label"
                />
              </Field>
              <Field label={isBn ? 'সেটআপ গাইড (Description -> Tutorial ট্যাবে দেখাবে)' : 'Setup Guide (shown in Tutorial & Setup tab)'}>
                <textarea
                  style={{ ...textareaStyle, minHeight: 84 }}
                  value={pSetupGuide}
                  onChange={(e) => setPSetupGuide(e.target.value)}
                  aria-label="Setup guide"
                />
              </Field>
              {editProd && (
                <div className="flex items-center justify-between gap-2 pt-1 text-[11px]" style={{ color: 'var(--text-mute)' }}>
                  <span>
                    {isBn
                      ? `যুক্ত রিসোর্স/টিউটোরিয়াল: ${pResources.length}টি`
                      : `Attached Resources / Tutorial Steps: ${pResources.length}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProd(false);
                      navigate(`/admin/catalog/product/${editProd.id}`);
                    }}
                    className="inline-flex items-center gap-1 font-semibold bg-transparent border-0 p-0 cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    <BookOpen size={12} />
                    {isBn ? 'রিসোর্স ও টিউটোরিয়াল এডিটর খুলুন' : 'Open Resource & Tutorial Builder'}
                  </button>
                </div>
              )}
            </div>
            <div
              className="p-3 rounded-xl flex flex-col gap-2.5"
              style={{
                background: pMaint ? 'rgba(245,158,11,0.08)' : 'var(--bg-2)',
                border: pMaint ? '1px solid rgba(245,158,11,0.3)' : '1px solid var(--line)',
              }}
            >
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer" style={{ color: pMaint ? '#f59e0b' : 'var(--text-dim)' }}>
                <input
                  type="checkbox"
                  checked={pMaint}
                  onChange={(e) => setPMaint(e.target.checked)}
                  style={{ accentColor: '#f59e0b' }}
                />
                <Wrench size={13} />
                {isBn ? 'মেইনটেন্যান্স মোড (ক্রয় বন্ধ থাকবে)' : 'Maintenance Mode (blocks purchases)'}
              </label>
              {pMaint && (
                <Field label={isBn ? 'মেইনটেন্যান্স নোট' : 'Maintenance Note'}>
                  <input
                    style={inputStyle}
                    type="text"
                    value={pMaintNote}
                    onChange={(e) => setPMaintNote(e.target.value)}
                    aria-label="Product maintenance note"
                  />
                </Field>
              )}
            </div>
            <Field label="Sort Order">
              <input
                style={inputStyle}
                type="number"
                value={pSort}
                onChange={(e) => setPSort(Number(e.target.value))}
              />
            </Field>
            <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-dim)' }}>
              <input
                type="checkbox"
                checked={pActive}
                onChange={(e) => setPActive(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              Active (visible to customers)
            </label>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowProd(false)}
                className="btn-ghost flex-1 min-h-[40px] text-xs"
              >
                Cancel
              </button>
              <button type="submit" disabled={uploadingThumb} className="btn-accent flex-1 min-h-[40px] text-xs">
                <Save size={13} /> {editProd ? 'Update' : 'Create'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Category Modal ── */}
      {showCat && (
        <Modal title="Add Category" onClose={() => setShowCat(false)}>
          <form onSubmit={saveCat} className="flex flex-col gap-3.5">
            <Field label="Name">
              <input
                style={inputStyle}
                type="text"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                required
              />
            </Field>
            <Field label="Slug (auto-generated if empty)">
              <input
                style={inputStyle}
                type="text"
                value={catSlug}
                onChange={(e) => setCatSlug(e.target.value)}
              />
            </Field>
            <Field label="Sort Order">
              <input
                style={inputStyle}
                type="number"
                value={catSort}
                onChange={(e) => setCatSort(Number(e.target.value))}
              />
            </Field>
            <div
              className="p-3 rounded-xl flex flex-col gap-2"
              style={{
                background: catMaint ? 'rgba(245,158,11,0.08)' : 'var(--bg-2)',
                border: catMaint ? '1px solid rgba(245,158,11,0.3)' : '1px solid var(--line)',
              }}
            >
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer" style={{ color: catMaint ? '#f59e0b' : 'var(--text-dim)' }}>
                <input
                  type="checkbox"
                  checked={catMaint}
                  onChange={(e) => setCatMaint(e.target.checked)}
                  style={{ accentColor: '#f59e0b' }}
                />
                <Wrench size={13} />
                {isBn ? 'ক্যাটাগরি মেইনটেন্যান্সে রাখুন' : 'Start Category in Maintenance'}
              </label>
              {catMaint && (
                <Field label={isBn ? 'মেইনটেন্যান্স নোট' : 'Maintenance Note'}>
                  <input
                    style={inputStyle}
                    type="text"
                    value={catMaintNote}
                    onChange={(e) => setCatMaintNote(e.target.value)}
                    aria-label="Category maintenance note"
                  />
                </Field>
              )}
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCat(false)}
                className="btn-ghost flex-1 text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="btn-accent flex-1 text-xs">
                <Save size={13} /> Create
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Package Modal ── */}
      {showPkg && (
        <Modal
          title={editPkg ? 'Edit Package' : 'Add Package'}
          onClose={() => setShowPkg(false)}
        >
          <form onSubmit={savePkg} className="flex flex-col gap-3.5">
            <Field label="Product">
              <select
                style={inputStyle}
                value={kgProd}
                onChange={(e) => {
                  const nextProd = e.target.value;
                  setKgProd(nextProd);
                  if (!editPkg) {
                    setKgDurationVal(getNextAvailableDuration(nextProd, kgDurationUnit));
                  }
                }}
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={isBn ? 'সময়সীমা (ঘণ্টা / দিন)' : 'Duration (Hours / Days)'}>
              <div className="flex items-center gap-2">
                <input
                  style={{ ...inputStyle, flex: 1 }}
                  type="number"
                  min={1}
                  value={kgDurationVal}
                  onChange={(e) => setKgDurationVal(Number(e.target.value))}
                />
                <div
                  className="inline-flex p-0.5 rounded-lg shrink-0"
                  style={{ background: 'var(--bg-2)', border: '1px solid var(--line-2)' }}
                >
                  {(['hours', 'days'] as const).map((unit) => {
                    const active = kgDurationUnit === unit;
                    return (
                      <button
                        key={unit}
                        type="button"
                        onClick={() => {
                          setKgDurationUnit(unit);
                          if (!editPkg) {
                            setKgDurationVal(getNextAvailableDuration(kgProd, unit));
                          }
                        }}
                        className="px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
                        style={{
                          background: active ? 'var(--accent)' : 'transparent',
                          color: active ? 'var(--btn-accent-fg, #fff)' : 'var(--text-mute)',
                          border: 'none',
                        }}
                      >
                        {unit === 'hours' ? (isBn ? 'ঘণ্টা' : 'Hours') : isBn ? 'দিন' : 'Days'}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                {(kgDurationUnit === 'hours' ? [1, 2, 6, 12, 24] : [1, 3, 7, 15, 30]).map((preset) => {
                  const selected = Number(kgDurationVal) === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setKgDurationVal(preset)}
                      className="px-2 py-1 rounded-md text-[11px] font-mono font-medium cursor-pointer"
                      style={{
                        background: selected ? 'var(--accent-s)' : 'var(--bg-2)',
                        border: `1px solid ${selected ? 'var(--accent-g)' : 'var(--line)'}`,
                        color: selected ? 'var(--accent)' : 'var(--text-mute)',
                      }}
                    >
                      {preset}
                      {kgDurationUnit === 'hours' ? 'h' : 'd'}
                    </button>
                  );
                })}
              </div>
              {(() => {
                const existingPkgs = sortPackagesByDuration(
                  packages.filter((pk) => pk.product_id === kgProd && pk.id !== editPkg?.id)
                );
                if (!existingPkgs.length) return null;
                return (
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-faint)' }}>
                    {isBn ? 'এই প্রোডাক্টে আগে থেকে আছে:' : 'Existing durations:'}{' '}
                    <span className="font-mono">
                      {existingPkgs.map((pk) => formatDurationShort(pk)).join(', ')}
                    </span>
                  </div>
                );
              })()}
            </Field>
            {conflictingPkg && (
              <div
                className="p-3 rounded-xl flex flex-col gap-2 text-xs"
                style={{
                  background: 'rgba(245,158,11,0.1)',
                  border: '1px solid rgba(245,158,11,0.3)',
                  color: '#f59e0b',
                }}
              >
                <div>
                  {editPkg
                    ? isBn
                      ? `এই প্রোডাক্টে ${currentPkgDurLabel} প্যাকেজ (৳${Number(conflictingPkg.price).toLocaleString()}) আগে থেকেই আছে। ডুপ্লিকেট এড়াতে আগেরটি Edit করুন।`
                      : `A ${currentPkgDurLabel} package (৳${Number(conflictingPkg.price).toLocaleString()}) already exists on another row. Switch to edit it.`
                    : isBn
                      ? `এই প্রোডাক্টে ${currentPkgDurLabel} প্যাকেজ (৳${Number(conflictingPkg.price).toLocaleString()}) আগে থেকেই আছে — সেভ করলে আগেরটিই ইন-প্লেস আপডেট (upsert) হবে।`
                      : `A ${currentPkgDurLabel} package (৳${Number(conflictingPkg.price).toLocaleString()}) already exists — saving will update it in place (upsert) without breaking stock or orders.`}
                </div>
                <button
                  type="button"
                  onClick={() => openEditPkgModal(conflictingPkg)}
                  className="self-start px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                  style={{
                    background: 'var(--bg-1)',
                    border: '1px solid rgba(245,158,11,0.4)',
                    color: 'var(--text)',
                  }}
                >
                  {isBn ? `আগের ${currentPkgDurShort} প্যাকেজ Edit করুন` : `Load existing ${currentPkgDurShort} package`}
                </button>
              </div>
            )}
            <Field label="Price (৳)">
              <input
                style={inputStyle}
                type="number"
                min={0}
                value={kgPrice}
                onChange={(e) => setKgPrice(Number(e.target.value))}
              />
            </Field>
            <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-dim)' }}>
              <input
                type="checkbox"
                checked={kgActive}
                onChange={(e) => setKgActive(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              Active
            </label>
            <div
              className="p-3 rounded-xl flex flex-col gap-2"
              style={{
                background: kgMaint ? 'rgba(245,158,11,0.08)' : 'var(--bg-2)',
                border: kgMaint ? '1px solid rgba(245,158,11,0.3)' : '1px solid var(--line)',
              }}
            >
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer" style={{ color: kgMaint ? '#f59e0b' : 'var(--text-dim)' }}>
                <input
                  type="checkbox"
                  checked={kgMaint}
                  onChange={(e) => setKgMaint(e.target.checked)}
                  style={{ accentColor: '#f59e0b' }}
                />
                <Wrench size={13} />
                {isBn ? 'প্যাকেজ মেইনটেন্যান্সে রাখুন' : 'Maintenance Mode (pauses package)'}
              </label>
              {kgMaint && (
                <Field label={isBn ? 'মেইনটেন্যান্স নোট' : 'Maintenance Note'}>
                  <input
                    style={inputStyle}
                    type="text"
                    value={kgMaintNote}
                    onChange={(e) => setKgMaintNote(e.target.value)}
                    aria-label="Package maintenance note"
                  />
                </Field>
              )}
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPkg(false)}
                className="btn-ghost flex-1 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(editPkg && conflictingPkg)}
                className="btn-accent flex-1 text-xs"
              >
                <Save size={13} /> {editPkg ? 'Update' : conflictingPkg ? 'Upsert' : 'Create'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Stock Modal ── */}
      {showStock && (
        <Modal title="Add Stock" onClose={() => setShowStock(false)}>
          <form onSubmit={saveStock} className="flex flex-col gap-3.5">
            <Field label="Package">
              <select style={inputStyle} value={skPkg} onChange={(e) => setSkPkg(e.target.value)}>
                {sortPackagesByDuration(packages).map((pk) => {
                  const prod = products.find((p) => p.id === pk.product_id);
                  return (
                    <option key={pk.id} value={pk.id}>
                      {prod?.name} — {formatDurationShort(pk)} — ৳{pk.price}
                    </option>
                  );
                })}
              </select>
            </Field>
            <Field label="Type">
              <select
                style={inputStyle}
                value={skType}
                onChange={(e) => setSkType(e.target.value as any)}
              >
                <option value="key">License Key</option>
                <option value="credentials">Credentials</option>
                <option value="custom">Custom</option>
              </select>
            </Field>
            <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-dim)' }}>
              <input
                type="checkbox"
                checked={skBulkMode}
                onChange={(e) => setSkBulkMode(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              Bulk insert (one per line)
            </label>
            {skBulkMode ? (
              <Field label="Values (one per line)">
                <textarea
                  style={{ ...textareaStyle, minHeight: 110 }}
                  value={skBulk}
                  onChange={(e) => setSkBulk(e.target.value)}
                />
              </Field>
            ) : skType === 'credentials' ? (
              <>
                <Field label="Username">
                  <input
                    style={inputStyle}
                    type="text"
                    value={skUser}
                    onChange={(e) => setSkUser(e.target.value)}
                  />
                </Field>
                <Field label="Password">
                  <div className="relative">
                    <input
                      style={{ ...inputStyle, paddingRight: '2.4rem' }}
                      type={showModalSecret ? 'text' : 'password'}
                      value={skPass}
                      onChange={(e) => setSkPass(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowModalSecret((v) => !v)}
                      aria-label={showModalSecret ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 bg-transparent border-0 p-1 cursor-pointer"
                      style={{ color: 'var(--text-mute)' }}
                    >
                      {showModalSecret ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </Field>
              </>
            ) : (
              <Field label="Key Value">
                <div className="relative">
                  <input
                    style={{ ...inputStyle, paddingRight: '2.4rem' }}
                    type={showModalSecret ? 'text' : 'password'}
                    value={skKey}
                    onChange={(e) => setSkKey(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowModalSecret((v) => !v)}
                    aria-label={showModalSecret ? 'Hide key' : 'Show key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 bg-transparent border-0 p-1 cursor-pointer"
                    style={{ color: 'var(--text-mute)' }}
                  >
                    {showModalSecret ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </Field>
            )}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowStock(false)}
                className="btn-ghost flex-1 text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="btn-accent flex-1 text-xs">
                <Plus size={13} /> Add Stock
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Announcement Modal ── */}
      {showAnn && (
        <Modal
          title={editAnn ? 'Edit Announcement' : 'Add Announcement'}
          onClose={() => setShowAnn(false)}
        >
          <form onSubmit={saveAnn} className="flex flex-col gap-3.5">
            <Field label="Title">
              <input
                style={inputStyle}
                type="text"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                required
              />
            </Field>
            <Field label="Message">
              <textarea
                style={textareaStyle}
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                required
              />
            </Field>
            <Field label="Type">
              <select
                style={inputStyle}
                value={annType}
                onChange={(e) => setAnnType(e.target.value as any)}
              >
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="emergency">Emergency</option>
              </select>
            </Field>
            <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-dim)' }}>
              <input
                type="checkbox"
                checked={annActive}
                onChange={(e) => setAnnActive(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              {isBn ? 'সক্রিয় (ইউজারদের দেখাবে)' : 'Active (visible to users)'}
            </label>

            <div
              className="rounded-xl p-3 flex flex-col gap-3"
              style={{ background: 'var(--glass)', border: '1px solid var(--line-2)' }}
            >
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer" style={{ color: 'var(--text)' }}>
                <input
                  type="checkbox"
                  checked={annPushNow}
                  onChange={(e) => setAnnPushNow(e.target.checked)}
                  style={{ accentColor: 'var(--accent)' }}
                />
                {isBn
                  ? 'সেভ করার সাথে সাথে সার্ভার থেকে নেটিভ পুশ পাঠান'
                  : 'Send native push notification from server now'}
              </label>

              {annPushNow && (
                <div className="flex flex-col gap-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Field label={isBn ? 'টার্গেট অডিয়েন্স' : 'Audience'}>
                      <select
                        style={inputStyle}
                        value={annAudience}
                        onChange={(e) => setAnnAudience(e.target.value as any)}
                      >
                        <option value="all">{isBn ? 'সবাই (Android + Web)' : 'All Users (Android + Web)'}</option>
                        <option value="android">{isBn ? 'শুধু Android অ্যাপ' : 'Android App Only'}</option>
                        <option value="web">{isBn ? 'শুধু Web/PWA' : 'Web / PWA Only'}</option>
                        <option value="user">{isBn ? 'নির্দিষ্ট ইউজার (Email/ID)' : 'Specific User (Email / ID)'}</option>
                      </select>
                    </Field>

                    <Field label={isBn ? 'অ্যাপ ওপেন পাথ' : 'Open Screen Path'}>
                      <select
                        style={inputStyle}
                        value={['/','/keys','/wallet','/products','/bundles'].includes(annTargetPath) ? annTargetPath : 'custom'}
                        onChange={(e) => {
                          if (e.target.value !== 'custom') setAnnTargetPath(e.target.value);
                        }}
                      >
                        <option value="/">{isBn ? 'হোম (/)' : 'Home (/)'}</option>
                        <option value="/keys">{isBn ? 'আমার কী (/keys)' : 'My Keys (/keys)'}</option>
                        <option value="/wallet">{isBn ? 'ওয়ালেট (/wallet)' : 'Wallet (/wallet)'}</option>
                        <option value="/products">{isBn ? 'পণ্য (/products)' : 'Products (/products)'}</option>
                        <option value="/bundles">{isBn ? 'বান্ডেল (/bundles)' : 'Bundles (/bundles)'}</option>
                        <option value="custom">{isBn ? 'কাস্টম পাথ' : 'Custom Path'}</option>
                      </select>
                    </Field>
                  </div>

                  {annAudience === 'user' && (
                    <Field label={isBn ? 'ইউজারের ইমেইল বা ইউজার আইডি' : 'Target User Email or ID'}>
                      <input
                        style={inputStyle}
                        type="text"
                        placeholder="user@gmail.com"
                        value={annTargetUserQuery}
                        onChange={(e) => setAnnTargetUserQuery(e.target.value)}
                      />
                    </Field>
                  )}

                  {!['/', '/keys', '/wallet', '/products', '/bundles'].includes(annTargetPath) && (
                    <Field label={isBn ? 'কাস্টম পাথ (যেমন /products/123)' : 'Custom Path (e.g. /products/123)'}>
                      <input
                        style={inputStyle}
                        type="text"
                        placeholder="/products"
                        value={annTargetPath}
                        onChange={(e) => setAnnTargetPath(e.target.value)}
                      />
                    </Field>
                  )}

                  <Field label={isBn ? 'ব্যানার ছবির লিংক (ঐচ্ছিক https://...)' : 'Rich Image URL (optional https://...)'}>
                    <input
                      style={inputStyle}
                      type="url"
                      placeholder="https://example.com/banner.webp"
                      value={annImageUrl}
                      onChange={(e) => setAnnImageUrl(e.target.value)}
                    />
                  </Field>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Field label={isBn ? 'কপি বাটন টেক্সট (ঐচ্ছিক)' : 'Quick Copy Value (optional)'}>
                      <input
                        style={inputStyle}
                        type="text"
                        placeholder="PROMO-CODE"
                        value={annCopyText}
                        onChange={(e) => setAnnCopyText(e.target.value)}
                      />
                    </Field>
                    <Field label={isBn ? 'কপি বাটন লেবেল' : 'Copy Button Label'}>
                      <input
                        style={inputStyle}
                        type="text"
                        placeholder={isBn ? 'কপি করুন' : 'Copy Code'}
                        value={annCopyLabel}
                        onChange={(e) => setAnnCopyLabel(e.target.value)}
                      />
                    </Field>
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAnn(false)}
                className="btn-ghost flex-1 text-xs"
              >
                Cancel
              </button>
              <button type="submit" disabled={pushSending} className="btn-accent flex-1 text-xs">
                <Save size={13} /> {editAnn ? 'Update' : annPushNow ? (isBn ? 'তৈরি ও পুশ করুন' : 'Create & Push') : 'Create'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Confirm Delete Modal ── */}
      {confirmDialog && (
        <Modal
          title={confirmDialog.title}
          onClose={() => {
            if (!confirmBusy) setConfirmDialog(null);
          }}
        >
          <div className="flex flex-col gap-4">
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-dim)', margin: 0 }}>
              {confirmDialog.message}
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="btn-ghost flex-1 text-xs"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmDialog.onConfirm();
                    setConfirmDialog(null);
                  } catch (err: any) {
                    showError(formatDbError(err, 'Action failed'));
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className="flex-1 min-h-[38px] px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{
                  background: '#ef4444',
                  color: '#ffffff',
                  border: 'none',
                  opacity: confirmBusy ? 0.65 : 1,
                }}
              >
                {confirmBusy ? (isBn ? 'মুছে ফেলা হচ্ছে...' : 'Deleting...') : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {/* ── Manual Payment Screenshot Lightbox Modal ── */}
      {screenshotPreview && (
        <div
          className="modal-overlay"
          onClick={() => setScreenshotPreview(null)}
          style={{ zIndex: 90 }}
        >
          <div
            className="modal-box"
            style={{ maxWidth: 640 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-4 py-3"
              style={{ borderBottom: '1px solid var(--line)' }}
            >
              <span className="text-xs sm:text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
                {screenshotPreview.title}
              </span>
              <button
                type="button"
                onClick={() => setScreenshotPreview(null)}
                aria-label="Close screenshot"
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                style={{ background: 'var(--glass)', border: '1px solid var(--line-2)', color: 'var(--text-mute)' }}
              >
                <X size={15} />
              </button>
            </div>
            <div className="p-3 bg-black flex items-center justify-center">
              <img
                src={screenshotPreview.url}
                alt={screenshotPreview.title}
                className="max-w-full max-h-[75vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
