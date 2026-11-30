import React, { useEffect, useMemo, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Category, Product, Package, StockItem } from '../types';
import {
  ArrowLeft,
  Zap,
  Copy,
  Check,
  Ticket,
  AlertTriangle,
  PackageCheck,
  PlayCircle,
  Wrench,
  Download,
  FileText,
  ExternalLink,
  BookOpen,
  Image as ImageIcon,
  X,
  ZoomIn,
} from 'lucide-react';
import { useLang } from '../context/LangContext';
import {
  findProductCategory,
  getEffectiveMaintenance,
  isSafeActionUrl,
  normalizeProductResources,
} from '../utils/maintenance';
import { formatDurationFull, sortPackagesByDuration } from '../utils/duration';

export default function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, dbUser, balance, refreshBalance } = useAuth();
  const { showSuccess, showError, showInfo } = useToast();
  const { t, lang } = useLang();
  const isBn = lang === 'bn';

  const extractVideoId = (desc: string): string | null => {
    if (!desc) return null;
    const m = desc.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/);
    return m ? m[1] : null;
  };
  const navigate = useNavigate();

  const [product, setProduct] = useState<Product | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [stockCounts, setStockCounts] = useState<{ [packageId: string]: number }>({});
  const [selectedPackage, setSelectedPackage] = useState<Package | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [purchaseSuccess, setPurchaseSuccess] = useState<boolean>(false);
  const [deliveredItem, setDeliveredItem] = useState<StockItem | null>(null);
  const [copying, setCopying] = useState<boolean>(false);
  const [imgError, setImgError] = useState(false);
  const [descTab, setDescTab] = useState<'description' | 'tutorial'>('description');
  const [copiedStepIdx, setCopiedStepIdx] = useState<number | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(null);

  useEffect(() => {
    async function loadProductDetails() {
      if (!id) return;
      try {
        setLoading(true);
        const [
          { data: prodData, error: prodError },
          { data: pkgData, error: pkgError },
          { data: stockData, error: stockError },
          { data: catData },
        ] = await Promise.all([
          supabase.from('products').select('*').eq('id', id).single(),
          supabase.from('packages').select('*').eq('product_id', id).eq('is_active', true),
          supabase.rpc('get_stock_counts'),
          supabase.from('categories').select('*'),
        ]);
        if (prodError) throw prodError;
        if (pkgError) throw pkgError;
        if (stockError) throw stockError;

        const loadedCats = (catData as Category[]) || [];
        const loadedProd = prodData as Product;
        const loadedPkgs = sortPackagesByDuration((pkgData as Package[]) || []);
        setCategories(loadedCats);
        setProduct(loadedProd);
        setPackages(loadedPkgs);

        const counts: { [packageId: string]: number } = {};
        if (stockData) stockData.forEach((item: any) => { counts[item.package_id] = Number(item.available_count) || 0; });
        setStockCounts(counts);

        if (loadedPkgs.length > 0) {
          const availablePkg = loadedPkgs.find((p) => (counts[p.id] || 0) > 0 && !p.is_maintenance);
          const nonMaintPkg = loadedPkgs.find((p) => !p.is_maintenance);
          setSelectedPackage(availablePkg || nonMaintPkg || loadedPkgs[0]);
        }

        const normalized = normalizeProductResources(loadedProd?.resources);
        const hasDesc = Boolean((loadedProd?.description || '').trim());
        const hasTutorial = Boolean(
          (loadedProd?.setup_guide || '').trim() ||
            normalized.some((r) => r.section === 'tutorial')
        );
        if (!hasDesc && hasTutorial) setDescTab('tutorial');
        else setDescTab('description');
      } catch {
        showError('Failed to load product details. Please try again.');
      } finally {
        setLoading(false);
      }
    }
    loadProductDetails();
  }, [id, showError]);

  const productCategory = useMemo(
    () => findProductCategory(product, categories),
    [product, categories]
  );

  const productLevelMaint = useMemo(
    () => getEffectiveMaintenance({ category: productCategory, product, pkg: null }),
    [productCategory, product]
  );

  const selectedPackageMaint = useMemo(
    () => getEffectiveMaintenance({ category: productCategory, product, pkg: selectedPackage }),
    [productCategory, product, selectedPackage]
  );

  const allPackagesInMaintenance = useMemo(
    () => packages.length > 0 && packages.every((pk) => Boolean(pk.is_maintenance)),
    [packages]
  );

  const effectiveMaintenance = selectedPackageMaint.inMaintenance
    ? selectedPackageMaint
    : productLevelMaint.inMaintenance
      ? productLevelMaint
      : allPackagesInMaintenance
        ? { inMaintenance: true, scope: 'package' as const, note: '' }
        : { inMaintenance: false, scope: null, note: '' };

  const primaryAppUrl = useMemo(
    () => (isSafeActionUrl(product?.app_download_url) ? String(product?.app_download_url).trim() : ''),
    [product?.app_download_url]
  );

  const allNormalizedResources = useMemo(
    () => normalizeProductResources(product?.resources),
    [product?.resources]
  );

  const downloadResources = useMemo(
    () => allNormalizedResources.filter((r) => r.section !== 'tutorial'),
    [allNormalizedResources]
  );

  const tutorialSteps = useMemo(
    () => allNormalizedResources.filter((r) => r.section === 'tutorial'),
    [allNormalizedResources]
  );

  const setupGuideText = (product?.setup_guide || '').trim();
  const hasTutorialTab = Boolean(
    setupGuideText || tutorialSteps.length > 0 || primaryAppUrl || downloadResources.length > 0
  );
  const hasDescriptionBlock = Boolean((product?.description || '').trim() || hasTutorialTab);

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) return;
    showInfo('This promo code is expired or not applicable.');
  };

  const handlePurchase = async () => {
    if (!user) { navigate('/login'); return; }
    if (!selectedPackage) { showError('Select a package to continue'); return; }

    if (effectiveMaintenance.inMaintenance) {
      showError(effectiveMaintenance.note || t.maintenance_desc);
      return;
    }

    const price = Number(selectedPackage.price);
    const stockAvailable = stockCounts[selectedPackage.id] || 0;

    if (stockAvailable <= 0) { showError('This package is out of stock. Choose another package.'); return; }

    setPurchasing(true);
    let freshBalance = balance;
    try { freshBalance = await refreshBalance(); } catch (e) { console.warn('Error refreshing balance:', e); }

    if (freshBalance < price) {
      showError('Wallet balance is insufficient. Add funds to complete your purchase.');
      setPurchasing(false);
      return;
    }

    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('purchase_package', { package_id_param: selectedPackage.id });
      if (rpcError) throw rpcError;
      if (!rpcData) throw new Error('Purchase succeeded but no digital keys or credentials were returned.');
      showSuccess('Purchase completed');
      setDeliveredItem(rpcData);
      setPurchaseSuccess(true);
      await refreshBalance();
      if (dbUser?.role !== 'admin') {
        setStockCounts((prev) => ({ ...prev, [selectedPackage.id]: Math.max(0, (prev[selectedPackage.id] || 1) - 1) }));
      }
    } catch (err: any) {
      showError(err.message || 'Failed to complete purchase. Refresh your balance or stock details.');
    } finally {
      setPurchasing(false);
    }
  };

  const handleCopyCode = () => {
    if (!deliveredItem) return;
    let str = '';
    if (deliveredItem.item_type === 'key') str = deliveredItem.key_value || '';
    else if (deliveredItem.item_type === 'credential') str = `USER: ${deliveredItem.username || ''} PASS: ${deliveredItem.password || ''}`;
    else str = deliveredItem.key_value || '';
    navigator.clipboard.writeText(str);
    setCopying(true);
    showSuccess('Credentials copied to clipboard');
    setTimeout(() => setCopying(false), 2000);
  };

  if (loading) {
    return (
      <div className="page-enter page-wrap">
        <div style={{ maxWidth: 1140, margin: '0 auto', padding: '1.25rem 1rem 3rem' }}>
          <div className="sk" style={{ width: 96, height: 32, borderRadius: 8, marginBottom: '1.25rem' }} />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 sk" style={{ borderRadius: 12, aspectRatio: '16/10' }} />
            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="sk" style={{ height: 34, borderRadius: 8, width: '70%' }} />
              <div className="sk" style={{ height: 54, borderRadius: 8 }} />
              <div className="sk" style={{ height: 110, borderRadius: 10 }} />
              <div className="sk" style={{ height: 48, borderRadius: 10 }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="page-enter" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <AlertTriangle size={36} color="#f87171" style={{ marginBottom: 10 }} />
          <p style={{ color: '#f87171', fontWeight: 600, marginBottom: 10 }}>{t.product_not_found}</p>
          <Link to="/" style={{ color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', textDecoration: 'none' }}>
            <ArrowLeft size={14} /> {t.return_gallery}
          </Link>
        </div>
      </div>
    );
  }

  if (purchaseSuccess && deliveredItem) {
    let deliveryStr = '';
    if (deliveredItem.item_type === 'key') deliveryStr = deliveredItem.key_value || '';
    else if (deliveredItem.item_type === 'credential') deliveryStr = `USER: ${deliveredItem.username || ''}\nPASS: ${deliveredItem.password || ''}`;
    else deliveryStr = deliveredItem.key_value || '';

    return (
      <div className="page-enter" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '5rem 1rem 2rem' }}>
        <div style={{ width: '100%', maxWidth: 460 }}>
          <div className="glass-card--static" style={{ padding: '2rem', textAlign: 'center' }}>
            <PackageCheck size={34} color="var(--accent)" style={{ margin: '0 auto 0.75rem' }} />
            <h1 style={{ fontSize: '1.3rem', fontWeight: 600, color: 'var(--text)', margin: '0 0 1.25rem' }}>
              {t.purchase_complete}
            </h1>

            <div style={{
              background: 'var(--code-bg)', border: '1px solid var(--code-border)',
              borderRadius: 10, padding: '1rem', marginBottom: '1rem', textAlign: 'left',
            }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-mute)', fontFamily: 'var(--font-mono)', marginBottom: '0.4rem' }}>
                {deliveredItem.item_type}
              </div>
              <code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent)', wordBreak: 'break-all', display: 'block', userSelect: 'all', whiteSpace: 'pre-wrap' }}>
                {deliveryStr}
              </code>
            </div>

            <button onClick={handleCopyCode} className={copying ? 'btn-accent' : 'btn-ghost'} style={{ width: '100%', marginBottom: '0.75rem' }}>
              {copying ? <><Check size={14} /> {t.copied}</> : <><Copy size={14} /> {t.copy_code}</>}
            </button>

            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <Link to="/" className="btn-ghost" style={{ flex: 1, textDecoration: 'none' }}>{t.go_home}</Link>
              <Link to="/codes" className="btn-accent" style={{ flex: 1, textDecoration: 'none' }}>{t.my_keys}</Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const selectedStock = selectedPackage ? (stockCounts[selectedPackage.id] || 0) : 0;
  const showImage = Boolean(product.image_url && !imgError);
  const initials = (product.name || 'PB')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');

  return (
    <div className="page-enter page-wrap">
      <div style={{ maxWidth: 1140, margin: '0 auto', padding: '1.25rem 1rem 3rem' }}>
        {/* Breadcrumb Back */}
        <div className="flex items-center gap-2 mb-5 text-xs" style={{ color: 'var(--text-mute)' }}>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 no-underline font-medium"
            style={{ color: 'var(--text-dim)' }}
          >
            <ArrowLeft size={14} />
            {isBn ? 'স্টোর' : 'Store'}
          </Link>
          {product.category && (
            <>
              <span>/</span>
              <span>{product.category}</span>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT — Media + Description/Setup Tabs + App Download Button */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div
              className="overflow-hidden"
              style={{
                background: 'var(--card-bg)',
                border: '1px solid var(--card-border)',
                borderRadius: 16,
              }}
            >
              <div style={{ aspectRatio: '16/10', background: 'var(--bg-2)' }}>
                {showImage ? (
                  <img
                    src={product.image_url}
                    alt={product.name}
                    onError={() => setImgError(true)}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      background:
                        'radial-gradient(circle at 30% 25%, var(--accent-s) 0%, transparent 60%), var(--bg-2)',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '2.25rem',
                        fontWeight: 600,
                        color: 'var(--text-dim)',
                      }}
                    >
                      {initials}
                    </span>
                    {product.category && (
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-mute)' }}>
                        {product.category}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Description, Attached Resources & Structured Tutorial */}
            {hasDescriptionBlock && (
              <div className="glass-card--static p-4 sm:p-5">
                {hasTutorialTab ? (
                  <div
                    className="flex items-center gap-2 pb-3.5 mb-4 overflow-x-auto scrollbar-none"
                    style={{ borderBottom: '1px solid var(--line)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setDescTab('description')}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                      style={{
                        background: descTab === 'description' ? 'var(--accent-s)' : 'transparent',
                        color: descTab === 'description' ? 'var(--accent)' : 'var(--text-mute)',
                        border: descTab === 'description' ? '1px solid var(--accent-g)' : '1px solid transparent',
                      }}
                    >
                      <FileText size={14} />
                      {t.description}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDescTab('tutorial')}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                      style={{
                        background: descTab === 'tutorial' ? 'var(--accent-s)' : 'transparent',
                        color: descTab === 'tutorial' ? 'var(--accent)' : 'var(--text-mute)',
                        border: descTab === 'tutorial' ? '1px solid var(--accent-g)' : '1px solid transparent',
                      }}
                    >
                      <BookOpen size={14} />
                      <span>{isBn ? 'টিউটোরিয়াল ও গাইড' : 'Tutorial & Setup'}</span>
                      {tutorialSteps.length > 0 && (
                        <span
                          className="font-mono text-[11px] tabular-nums"
                          style={{
                            color: descTab === 'tutorial' ? 'var(--accent)' : 'var(--text-mute)',
                          }}
                        >
                          · {tutorialSteps.length}
                        </span>
                      )}
                    </button>
                  </div>
                ) : (
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)', marginBottom: '0.65rem' }}>
                    {t.description}
                  </div>
                )}

                {descTab === 'description' ? (
                  <div className="flex flex-col gap-4">
                    {product.description ? (
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-dim)', lineHeight: 1.7, whiteSpace: 'pre-line' }}>
                        {product.description.replace(/https?:\/\/\S+/g, '').trim()}
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-mute)' }}>
                        {isBn ? 'টিউটোরিয়াল ও গাইড ট্যাবে ব্যবহারের নিয়ম এবং ফাইল দেখুন।' : 'See the Tutorial & Setup tab for step-by-step instructions and files.'}
                      </div>
                    )}

                    {(() => {
                      const vid = extractVideoId(product.description);
                      if (!vid) return null;
                      return (
                        <div>
                          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--accent)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <PlayCircle size={14} /> {t.setup_video}
                          </div>
                          <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--line)', aspectRatio: '16/9', background: '#000' }}>
                            <iframe
                              src={`https://www.youtube.com/embed/${vid}?rel=0&modestbranding=1`}
                              title={t.setup_video}
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                              style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
                            />
                          </div>
                        </div>
                      );
                    })()}

                    {/* Attached Downloadable Resources inside Description */}
                    {(primaryAppUrl || downloadResources.length > 0) && (
                      <div className="pt-3.5 flex flex-col gap-2.5" style={{ borderTop: '1px solid var(--line)' }}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
                            {isBn ? 'ডাউনলোড রিসোর্স ও ফাইল' : 'Attached Resources & Downloads'}
                          </span>
                          {(tutorialSteps.length > 0 || setupGuideText) && (
                            <button
                              type="button"
                              onClick={() => setDescTab('tutorial')}
                              className="text-[11px] font-semibold bg-transparent border-0 p-0 cursor-pointer inline-flex items-center gap-1"
                              style={{ color: 'var(--accent)' }}
                            >
                              <BookOpen size={12} />
                              {isBn ? 'টিউটোরিয়াল দেখুন' : 'View Tutorial'}
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {primaryAppUrl && (() => {
                            const isLocalApi = primaryAppUrl.startsWith('/api/');
                            const isDataUrl = primaryAppUrl.startsWith('data:');
                            return (
                              <a
                                href={primaryAppUrl}
                                target={isLocalApi || isDataUrl ? undefined : '_blank'}
                                rel={isLocalApi || isDataUrl ? undefined : 'noopener noreferrer'}
                                download={product.app_download_label?.trim() || 'download'}
                                className="btn-accent no-underline flex-1 sm:flex-initial"
                                style={{ minHeight: 40, padding: '0.55rem 1.15rem', fontSize: '0.82rem' }}
                              >
                                <Download size={15} />
                                <span>{product.app_download_label?.trim() || t.download_app}</span>
                              </a>
                            );
                          })()}

                          {downloadResources.map((res, idx) => {
                            const isLocalApi = res.url.startsWith('/api/');
                            const isDataUrl = res.url.startsWith('data:');
                            return (
                              <a
                                key={`desc-dl-${res.label}-${idx}`}
                                href={res.url}
                                target={isLocalApi || isDataUrl ? undefined : '_blank'}
                                rel={isLocalApi || isDataUrl ? undefined : 'noopener noreferrer'}
                                download={res.kind !== 'video' ? res.label : undefined}
                                className="btn-ghost no-underline"
                                style={{ minHeight: 40, padding: '0.55rem 0.95rem', fontSize: '0.78rem' }}
                                title={res.note || res.label}
                              >
                                {res.kind === 'video' ? <ExternalLink size={14} /> : <Download size={14} />}
                                <span>{res.label}</span>
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {/* General Setup Guide */}
                    {setupGuideText && (
                      <div
                        className="p-3.5 rounded-xl"
                        style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}
                      >
                        <div className="text-[11px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--accent)' }}>
                          {isBn ? 'সেটআপ নির্দেশিকা' : 'Setup Overview'}
                        </div>
                        <div style={{ fontSize: '0.84rem', color: 'var(--text-dim)', lineHeight: 1.7, whiteSpace: 'pre-line' }}>
                          {setupGuideText}
                        </div>
                      </div>
                    )}

                    {/* Structured Multi-Step Tutorial (Image / Text / Files) */}
                    {tutorialSteps.length > 0 ? (
                      <div className="flex flex-col gap-3">
                        {tutorialSteps.map((step, idx) => {
                          const imgSrc = step.image_url || (step.kind === 'image' ? step.url : '');
                          const textBody = step.text_content || (step.kind === 'text' ? step.note : '');
                          return (
                            <div
                              key={`tut-${idx}-${step.label}`}
                              className="p-3.5 rounded-xl flex flex-col gap-2.5"
                              style={{ background: 'var(--bg-2)', border: '1px solid var(--line)' }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold shrink-0"
                                    style={{
                                      background: 'var(--accent-s)',
                                      border: '1px solid var(--accent-g)',
                                      color: 'var(--accent)',
                                    }}
                                  >
                                    {idx + 1}
                                  </span>
                                  <span className="text-xs sm:text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>
                                    {step.label}
                                  </span>
                                </div>
                                <span
                                  className="text-[10px] font-mono uppercase px-2 py-0.5 rounded shrink-0"
                                  style={{ background: 'var(--bg-1)', color: 'var(--text-mute)', border: '1px solid var(--line)' }}
                                >
                                  {step.kind || 'step'}
                                </span>
                              </div>

                              {step.kind === 'image' && imgSrc && (
                                <div className="flex flex-col gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setLightboxImage({ src: imgSrc, title: step.label })}
                                    className="relative group rounded-lg overflow-hidden border p-0 cursor-pointer bg-black text-left"
                                    style={{ borderColor: 'var(--line)' }}
                                  >
                                    <img
                                      src={imgSrc}
                                      alt={step.label}
                                      referrerPolicy="no-referrer"
                                      className="w-full max-h-72 object-contain block"
                                    />
                                    <span
                                      className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium"
                                      style={{ background: 'rgba(0,0,0,0.72)', color: '#fff' }}
                                    >
                                      <ZoomIn size={12} /> {isBn ? 'বড় করে দেখুন' : 'Zoom'}
                                    </span>
                                  </button>
                                  {step.note && (
                                    <div className="text-xs leading-relaxed" style={{ color: 'var(--text-dim)', whiteSpace: 'pre-line' }}>
                                      {step.note}
                                    </div>
                                  )}
                                </div>
                              )}

                              {step.kind === 'text' && textBody && (
                                <div className="flex flex-col gap-2">
                                  <div
                                    className="p-3 rounded-lg relative"
                                    style={{ background: 'var(--code-bg)', border: '1px solid var(--code-border)' }}
                                  >
                                    <pre
                                      className="m-0 text-xs leading-relaxed whitespace-pre-wrap break-words font-sans"
                                      style={{ color: 'var(--text-dim)' }}
                                    >
                                      {textBody}
                                    </pre>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(textBody);
                                        setCopiedStepIdx(idx);
                                        showSuccess(isBn ? 'কপি হয়েছে' : 'Copied to clipboard');
                                        setTimeout(() => setCopiedStepIdx(null), 1500);
                                      }}
                                      className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer"
                                      style={{
                                        background: copiedStepIdx === idx ? 'var(--accent-s)' : 'var(--bg-1)',
                                        border: '1px solid var(--line)',
                                        color: copiedStepIdx === idx ? 'var(--accent)' : 'var(--text-mute)',
                                      }}
                                    >
                                      {copiedStepIdx === idx ? <Check size={11} /> : <Copy size={11} />}
                                      {copiedStepIdx === idx ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'টেক্সট কপি' : 'Copy'}
                                    </button>
                                  </div>
                                  {step.note && step.text_content && (
                                    <div className="text-xs" style={{ color: 'var(--text-mute)' }}>
                                      {step.note}
                                    </div>
                                  )}
                                </div>
                              )}

                              {step.kind !== 'image' && step.kind !== 'text' && (
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                  {step.note ? (
                                    <div className="text-xs leading-relaxed" style={{ color: 'var(--text-dim)' }}>
                                      {step.note}
                                    </div>
                                  ) : (
                                    <div className="text-xs" style={{ color: 'var(--text-mute)' }}>
                                      {isBn ? 'টিউটোরিয়াল রিসোর্স ফাইল' : 'Tutorial resource file'}
                                    </div>
                                  )}
                                  {step.url && (() => {
                                    const isLocalApi = step.url.startsWith('/api/');
                                    const isDataUrl = step.url.startsWith('data:');
                                    return (
                                      <a
                                        href={step.url}
                                        target={isLocalApi || isDataUrl ? undefined : '_blank'}
                                        rel={isLocalApi || isDataUrl ? undefined : 'noopener noreferrer'}
                                        download={step.kind !== 'video' ? step.label : undefined}
                                        className="btn-accent no-underline shrink-0"
                                        style={{ minHeight: 36, padding: '0.45rem 0.9rem', fontSize: '0.75rem' }}
                                      >
                                        {step.kind === 'video' ? <ExternalLink size={13} /> : <Download size={13} />}
                                        <span>{step.kind === 'video' ? (isBn ? 'ভিডিও দেখুন' : 'Watch / Open') : (isBn ? 'ডাউনলোড করুন' : 'Download')}</span>
                                      </a>
                                    );
                                  })()}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      !setupGuideText && (
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-mute)' }}>
                          {isBn
                            ? 'নিচের বাটন থেকে অফিসিয়াল অ্যাপ বা রিসোর্স ডাউনলোড করে ব্যবহার করুন।'
                            : 'Use the download buttons below to get the required app and resources for this product.'}
                        </div>
                      )
                    )}

                    {/* Quick Downloadable Files inside Tutorial tab as well */}
                    {(primaryAppUrl || downloadResources.length > 0) && (
                      <div className="flex flex-col gap-2 pt-2.5" style={{ borderTop: '1px solid var(--line)' }}>
                        <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-mute)' }}>
                          {t.resources}
                        </div>
                        {primaryAppUrl && (() => {
                          const isLocalApi = primaryAppUrl.startsWith('/api/');
                          const isDataUrl = primaryAppUrl.startsWith('data:');
                          return (
                            <a
                              href={primaryAppUrl}
                              target={isLocalApi || isDataUrl ? undefined : '_blank'}
                              rel={isLocalApi || isDataUrl ? undefined : 'noopener noreferrer'}
                              download={product.app_download_label?.trim() || 'download'}
                              className="flex items-center justify-between gap-3 p-2.5 rounded-lg no-underline"
                              style={{
                                background: 'var(--accent-s)',
                                border: '1px solid var(--accent-g)',
                                color: 'var(--text)',
                              }}
                            >
                              <span className="text-xs font-semibold truncate">
                                {product.app_download_label?.trim() || t.download_app}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold shrink-0" style={{ color: 'var(--accent)' }}>
                                <Download size={12} /> {isBn ? 'ডাউনলোড' : 'Get'}
                              </span>
                            </a>
                          );
                        })()}
                        {downloadResources.map((res, idx) => {
                          const isLocalApi = res.url.startsWith('/api/');
                          const isDataUrl = res.url.startsWith('data:');
                          return (
                            <a
                              key={`tut-dl-${res.label}-${idx}`}
                              href={res.url}
                              target={isLocalApi || isDataUrl ? undefined : '_blank'}
                              rel={isLocalApi || isDataUrl ? undefined : 'noopener noreferrer'}
                              download={res.kind !== 'video' ? res.label : undefined}
                              className="flex items-center justify-between gap-3 p-2.5 rounded-lg no-underline"
                              style={{
                                background: 'var(--bg-2)',
                                border: '1px solid var(--line)',
                                color: 'var(--text)',
                              }}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">{res.label}</div>
                                {res.note && (
                                  <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-mute)' }}>
                                    {res.note}
                                  </div>
                                )}
                              </div>
                              <span
                                className="inline-flex items-center gap-1 text-[11px] font-semibold shrink-0"
                                style={{ color: 'var(--accent)' }}
                              >
                                {res.kind === 'video' ? <ExternalLink size={12} /> : <Download size={12} />}
                                {res.kind === 'video' ? (isBn ? 'দেখুন' : 'Open') : (isBn ? 'ডাউনলোড' : 'Get')}
                              </span>
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Quick Resource Bar if product has no description card at all */}
            {!hasDescriptionBlock && (primaryAppUrl || downloadResources.length > 0) && (
              <div className="glass-card--static p-4 flex flex-wrap items-center gap-2.5">
                {primaryAppUrl && (
                  <a
                    href={primaryAppUrl}
                    target={primaryAppUrl.startsWith('/api/') || primaryAppUrl.startsWith('data:') ? undefined : '_blank'}
                    rel="noopener noreferrer"
                    download
                    className="btn-accent no-underline"
                  >
                    <Download size={16} />
                    <span>{product.app_download_label?.trim() || t.download_app}</span>
                  </a>
                )}
                {downloadResources.map((res, idx) => (
                  <a
                    key={`solo-dl-${idx}`}
                    href={res.url}
                    target={res.url.startsWith('/api/') || res.url.startsWith('data:') ? undefined : '_blank'}
                    rel="noopener noreferrer"
                    download={res.kind !== 'video' ? res.label : undefined}
                    className="btn-ghost no-underline"
                  >
                    <Download size={14} />
                    <span>{res.label}</span>
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT — Sticky Purchase Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 flex flex-col gap-4">
            <div className="glass-card--static p-5">
              {product.category && (
                <div style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-mute)', marginBottom: '0.35rem' }}>
                  {product.category}
                </div>
              )}
              <div className="flex items-start justify-between gap-2 mb-3">
                <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 600, color: 'var(--text)', letterSpacing: '-0.02em', lineHeight: 1.25 }}>
                  {product.name}
                </h1>
                {effectiveMaintenance.inMaintenance && (
                  <span
                    className="badge badge-yellow shrink-0"
                    style={{ marginTop: 2 }}
                  >
                    <Wrench size={11} />
                    {t.maintenance}
                  </span>
                )}
              </div>

              {/* Maintenance Alert Banner */}
              {effectiveMaintenance.inMaintenance && (
                <div
                  className="p-3.5 rounded-xl mb-4 flex items-start gap-2.5"
                  style={{
                    background: 'rgba(245,158,11,0.10)',
                    border: '1px solid rgba(245,158,11,0.32)',
                    color: '#f59e0b',
                  }}
                >
                  <Wrench size={16} className="shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{t.under_maintenance}</div>
                    <div className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--text-dim)' }}>
                      {effectiveMaintenance.note || t.maintenance_desc}
                    </div>
                  </div>
                </div>
              )}

              {selectedPackage && (
                <div className="flex items-baseline justify-between pb-4 mb-4" style={{ borderBottom: '1px solid var(--line)' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.5rem', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'var(--text)' }}>
                    ৳{Number(selectedPackage.price).toLocaleString()}
                  </span>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 500,
                      color: effectiveMaintenance.inMaintenance
                        ? '#f59e0b'
                        : selectedStock > 0
                          ? 'var(--accent)'
                          : '#ef4444',
                    }}
                  >
                    {effectiveMaintenance.inMaintenance
                      ? t.under_maintenance
                      : selectedStock > 0
                        ? `${selectedStock} ${isBn ? 'টি স্টকে' : 'in stock'}`
                        : t.out_of_stock}
                  </span>
                </div>
              )}

              {/* Plan Options */}
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-mute)', marginBottom: '0.6rem' }}>
                {t.select_package}
              </div>

              {packages.length === 0 ? (
                <div style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-mute)', fontSize: '0.8rem' }}>
                  {t.no_packages}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.15rem' }}>
                  {packages.map((pkg) => {
                    const pkgMaint = getEffectiveMaintenance({ category: productCategory, product, pkg });
                    const inStock = (stockCounts[pkg.id] || 0) > 0;
                    const disabled = pkgMaint.inMaintenance || !inStock;
                    const isSelected = selectedPackage?.id === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setSelectedPackage(pkg)}
                        disabled={disabled && !pkgMaint.inMaintenance}
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          padding: '0.75rem 0.9rem',
                          background: isSelected ? (pkgMaint.inMaintenance ? 'rgba(245,158,11,0.09)' : 'var(--accent-s)') : 'var(--bg-2)',
                          border: `1px solid ${
                            isSelected
                              ? pkgMaint.inMaintenance
                                ? 'rgba(245,158,11,0.45)'
                                : 'var(--accent)'
                              : 'var(--line)'
                          }`,
                          borderRadius: 10,
                          cursor: disabled ? 'not-allowed' : 'pointer',
                          opacity: disabled ? 0.62 : 1,
                          width: '100%',
                        }}
                      >
                        <div style={{ textAlign: 'left' }}>
                          <div
                            style={{
                              fontWeight: 600,
                              fontSize: '0.875rem',
                              color: pkgMaint.inMaintenance
                                ? '#f59e0b'
                                : isSelected
                                  ? 'var(--accent)'
                                  : 'var(--text)',
                            }}
                          >
                            {formatDurationFull(pkg, isBn)}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: pkgMaint.inMaintenance ? '#f59e0b' : 'var(--text-mute)' }}>
                            {pkgMaint.inMaintenance
                              ? t.maintenance
                              : inStock
                                ? `${stockCounts[pkg.id]} ${isBn ? 'টি আছে' : 'in stock'}`
                                : t.out_of_stock}
                          </div>
                        </div>
                        <div style={{
                          fontFamily: 'var(--font-mono)', fontSize: '0.95rem', fontWeight: 600,
                          fontVariantNumeric: 'tabular-nums',
                          color: pkgMaint.inMaintenance ? '#f59e0b' : isSelected ? 'var(--accent)' : 'var(--text)',
                        }}>
                          ৳{Number(pkg.price).toLocaleString()}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Promo Code */}
              <form onSubmit={handleApplyPromo} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.15rem' }}>
                <input
                  type="text"
                  aria-label={t.promo_code}
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  className="lumen-input-plain"
                  style={{ flex: 1, fontSize: '0.8125rem' }}
                />
                <button type="submit" className="btn-ghost" style={{ padding: '0.65rem 0.95rem', fontSize: '0.78rem', flexShrink: 0 }}>
                  <Ticket size={14} /> {t.apply}
                </button>
              </form>

              {/* Buy Action */}
              {selectedPackage && (
                <>
                  {effectiveMaintenance.inMaintenance ? (
                    <button
                      type="button"
                      disabled
                      className="btn-ghost"
                      style={{
                        width: '100%',
                        opacity: 0.78,
                        cursor: 'not-allowed',
                        borderColor: 'rgba(245,158,11,0.35)',
                        color: '#f59e0b',
                      }}
                    >
                      <Wrench size={15} /> {t.under_maintenance}
                    </button>
                  ) : !user ? (
                    <Link to="/login" className="btn-primary" style={{ width: '100%', textDecoration: 'none' }}>
                      {t.login_to_purchase}
                    </Link>
                  ) : selectedStock > 0 ? (
                    <button
                      onClick={handlePurchase}
                      disabled={purchasing}
                      className="btn-accent"
                      style={{ width: '100%', padding: '0.82rem 1.25rem', opacity: purchasing ? 0.7 : 1 }}
                    >
                      {purchasing ? (
                        <><span style={{ display: 'inline-block', width: 15, height: 15, border: '2px solid rgba(255,255,255,0.35)', borderTopColor: '#fff', borderRadius: 999, animation: 'spin 0.8s linear infinite' }} /> {isBn ? 'প্রসেসিং…' : 'Processing…'}</>
                      ) : (
                        <><Zap size={15} /> {t.buy_now} · ৳{Number(selectedPackage.price).toLocaleString()}</>
                      )}
                      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
                    </button>
                  ) : (
                    <button disabled className="btn-ghost" style={{ width: '100%', opacity: 0.5, cursor: 'not-allowed' }}>
                      {t.out_of_stock}
                    </button>
                  )}

                  {user && (
                    <div className="flex flex-col gap-1.5 mt-3 pt-3 text-xs" style={{ borderTop: '1px solid var(--line)', color: 'var(--text-mute)' }}>
                      <div className="flex items-center justify-between">
                        <span>{t.balance}: <strong className="font-mono" style={{ color: 'var(--text)' }}>৳{balance.toLocaleString()}</strong></span>
                        {!effectiveMaintenance.inMaintenance && balance < Number(selectedPackage?.price || 0) && selectedStock > 0 && (
                          <Link to="/add-fund" style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>
                            + {t.add_funds}
                          </Link>
                        )}
                      </div>
                      {dbUser?.role === 'admin' && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--accent)' }}>
                          {isBn
                            ? 'অ্যাডমিন মোড: আপনার কেনা কী স্টকে সংরক্ষিত থাকবে এবং ইউজারদের জন্য দৃশ্যমান থাকবে।'
                            : 'Admin mode: purchased keys remain in stock and visible to users.'}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tutorial Image Zoom Lightbox */}
      {lightboxImage && (
        <div
          className="modal-overlay"
          style={{ zIndex: 90 }}
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-3xl w-full p-3 rounded-2xl flex flex-col gap-2"
            style={{ background: 'var(--bg-1)', border: '1px solid var(--line)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>
                <ImageIcon size={14} color="var(--accent)" />
                <span className="truncate">{lightboxImage.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close preview"
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                style={{ background: 'var(--glass)', border: '1px solid var(--line)', color: 'var(--text-mute)' }}
              >
                <X size={15} />
              </button>
            </div>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.title}
              referrerPolicy="no-referrer"
              className="w-full max-h-[78vh] object-contain rounded-xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
