/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface DbUser {
  id: string;
  email: string;
  display_name: string | null;
  balance: number;
  role: 'user' | 'admin';
  referrer_id: string | null;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
  is_active: boolean;
  is_maintenance?: boolean;
  maintenance_note?: string;
  created_at: string;
}

export interface ProductResource {
  label: string;
  url: string;
  kind?: 'app' | 'setup' | 'config' | 'video' | 'image' | 'text' | 'other';
  note?: string;
  section?: 'resource' | 'tutorial';
  text_content?: string;
  image_url?: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  category: string;
  category_id?: string | null;
  image_url: string;
  is_active: boolean;
  is_maintenance?: boolean;
  maintenance_note?: string;
  setup_guide?: string;
  app_download_url?: string;
  app_download_label?: string;
  resources?: ProductResource[];
  sort_order: number;
  created_at: string;
}

export interface Package {
  id: string;
  product_id: string;
  days: number;
  duration_value?: number;
  duration_unit?: 'hours' | 'days';
  price: number;
  is_active: boolean;
  is_maintenance?: boolean;
  maintenance_note?: string;
  stock_count?: number;
}

export interface StockItem {
  id: string;
  package_id: string;
  item_type: 'key' | 'credentials' | 'credential' | 'custom';
  key_value: string | null;
  username: string | null;
  password: string | null;
  is_sold: boolean;
  sold_to: string | null;
  sold_at: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  user_id: string;
  source: 'package' | 'bundle';
  package_id: string | null;
  bundle_id: string | null;
  amount_paid: number;
  status: 'pending' | 'completed' | 'cancelled';
  created_at: string;
  delivered_at: string | null;
  packages?: {
    days: number;
    duration_value?: number;
    duration_unit?: 'hours' | 'days';
    price: number;
    product_id: string;
    products?: { name: string; image_url: string; };
  };
  custom_bundles?: { name: string; };
}

export interface OrderItem {
  id: string;
  order_id: string;
  stock_item_id: string;
  stock_items?: StockItem;
}

export interface CustomBundle {
  id: string;
  name: string;
  description: string;
  price: number;
  is_active: boolean;
  created_at: string;
}

export interface BundleComponent {
  id: string;
  bundle_id: string;
  package_id: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: 'topup' | 'purchase' | 'refund' | 'bonus';
  amount: number;
  balance_after: number;
  ref_id: string | null;
  note: string | null;
  created_at: string;
}

export interface TopupSession {
  id: string;
  user_id: string;
  amount: number;
  vt_session_id: string | null;
  merchant_order_id: string | null;
  info_type: string | null;
  status: 'pending' | 'completed' | 'failed' | 'declined' | 'cancelled' | string;
  txn_id: string | null;
  mfs_type: string | null;
  sender_number?: string | null;
  screenshot_url?: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface StockRequest {
  id: string;
  user_id: string;
  product_name: string;
  note: string | null;
  stat: 'pending' | 'done';
  created_at: string;
  updated_at: string;
}

export interface AppUpdateConfig {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  changelog: string;
  forceUpdate?: boolean;
  minVersionCode?: number;
}

export interface SiteSettings {
  site_name: string;
  site_logo_url: string;
  primary_color: string;
  support_phone?: string;
  payout_tutorial?: string;
  launcher_icon_style?: string;
  launcher_icon_url?: string;
  app_update?: AppUpdateConfig | null;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'emergency';
  is_active: boolean;
  created_at: string;
}

export interface NotificationRecord extends Announcement {
  is_read: boolean;
  is_dismissed: boolean;
  read_at: string | null;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface NativeAndroidBridge {
  isNativeApp?: () => boolean;
  openInAppAuth?: (authUrl: string) => void;
  preparePaymentCheckout?: (checkoutUrl: string) => void;
  openPaymentCheckout?: (checkoutUrl: string) => void;
  getAppVersionCode?: () => number;
  getAppVersionName?: () => string;
  checkForUpdate?: () => void;
  setLauncherIconStyle?: (style: string) => void;
  syncRemoteUpdateConfig?: (
    versionCode: number,
    versionName: string,
    apkUrl: string,
    changelog: string,
    forceUpdate: boolean,
    minVersionCode: number
  ) => void;
  installRemoteUpdate?: (
    versionCode: number,
    versionName: string,
    apkUrl: string,
    changelog: string,
    forceUpdate: boolean
  ) => void;
  getFcmToken?: () => string;
  copyToClipboard?: (text: string) => void;
  hapticFeedback?: () => void;
  shareText?: (title: string, text: string) => void;
  getUnreadBadgeCount?: () => number;
  clearBadge?: () => void;
  showNotification?: (
    title: string,
    body: string,
    channelId: string,
    targetPath: string,
    imageUrl: string,
    copyText: string
  ) => void;
  scheduleNotification?: (
    title: string,
    body: string,
    channelId: string,
    targetPath: string,
    delaySeconds: number
  ) => void;
}

declare global {
  interface Window {
    AndroidBridge?: NativeAndroidBridge;
  }
}
