import type { Category, Package, Product, ProductResource } from '../types';

export interface MaintenanceResolution {
  inMaintenance: boolean;
  scope: 'category' | 'product' | 'package' | null;
  note: string;
}

export function findProductCategory(
  product: Pick<Product, 'category' | 'category_id'> | null | undefined,
  categories: Category[]
): Category | undefined {
  if (!product || !categories.length) return undefined;
  if (product.category_id) {
    const byId = categories.find((c) => c.id === product.category_id);
    if (byId) return byId;
  }
  const catName = (product.category || '').trim().toLowerCase();
  if (!catName) return undefined;
  return categories.find((c) => c.name.trim().toLowerCase() === catName);
}

export function getEffectiveMaintenance(params: {
  category?: Category | null;
  product?: Product | null;
  pkg?: Package | null;
}): MaintenanceResolution {
  const { category, product, pkg } = params;

  if (category?.is_maintenance) {
    return {
      inMaintenance: true,
      scope: 'category',
      note: (category.maintenance_note || '').trim(),
    };
  }
  if (product?.is_maintenance) {
    return {
      inMaintenance: true,
      scope: 'product',
      note: (product.maintenance_note || '').trim(),
    };
  }
  if (pkg?.is_maintenance) {
    return {
      inMaintenance: true,
      scope: 'package',
      note: (pkg.maintenance_note || '').trim(),
    };
  }
  return { inMaintenance: false, scope: null, note: '' };
}

const SAFE_DATA_URL_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
  'data:image/gif;base64,',
  'data:text/plain;base64,',
  'data:application/json;base64,',
  'data:application/pdf;base64,',
  'data:application/octet-stream;base64,',
];

export function isSafeActionUrl(url?: string | null): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('/api/media/') ||
    trimmed.startsWith('/api/files/') ||
    trimmed.startsWith('/downloads/')
  ) {
    return true;
  }
  const lower = trimmed.toLowerCase();
  if (SAFE_DATA_URL_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const VALID_KINDS = ['app', 'setup', 'config', 'video', 'image', 'text', 'other'] as const;

export function normalizeProductResources(raw: unknown): ProductResource[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, any> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const kind = (VALID_KINDS.includes(String(item.kind) as any)
        ? item.kind
        : 'other') as ProductResource['kind'];
      const section: ProductResource['section'] =
        item.section === 'tutorial' ? 'tutorial' : 'resource';
      const url = String(item.url || '').trim();
      const imageUrl = String(item.image_url || '').trim();
      const textContent = String(item.text_content || '').trim();
      return {
        label: String(item.label || '').trim(),
        url,
        kind,
        section,
        note: item.note ? String(item.note).trim() : undefined,
        text_content: textContent || undefined,
        image_url: imageUrl && isSafeActionUrl(imageUrl) ? imageUrl : undefined,
      };
    })
    .filter((item) => {
      if (!item.label) return false;
      if (item.section === 'tutorial') {
        if (item.kind === 'text') {
          return Boolean(item.text_content || item.note);
        }
        if (item.kind === 'image') {
          return isSafeActionUrl(item.image_url || item.url);
        }
      }
      return isSafeActionUrl(item.url);
    });
}

export function formatMissingMigrationError(err: any, fallback: string): string {
  const msg = String(err?.message || err || '');
  if (
    /column .* does not exist/i.test(msg) ||
    /schema cache/i.test(msg) ||
    /PGRST204/i.test(String(err?.code || ''))
  ) {
    return 'Database schema update needed: please run the migration SQL script in Supabase SQL Editor.';
  }
  return msg || fallback;
}
