import {
  Check,
  ImagePlus,
  Link2,
  Lock,
  LogOut,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api.ts';
import { formatINR } from '../format.ts';
import type {
  AdminStatus,
  Category,
  FitType,
  GarmentKind,
  Occasion,
  Product,
  SizeCode,
} from '../types.ts';
import { GarmentVisual } from './GarmentVisual.tsx';

interface AdminSectionProps {
  token: string | null;
  products: Product[];
  onTokenChange: (token: string | null) => void;
  onProductCreated: (product: Product) => void;
  onProductDeleted: (id: string) => void;
  onInspectProduct: (product: Product) => void;
  onAddToOutfit: (product: Product) => void;
}

const CATEGORIES: Category[] = ['Top', 'Bottom', 'Footwear', 'Accessory'];
const OCCASIONS: Occasion[] = ['Casual', 'Ethnic', 'Party', 'Office'];
const FIT_TYPES: FitType[] = ['True to Size', 'Runs Small', 'Runs Large'];
const SIZES: SizeCode[] = ['S', 'M', 'L', 'XL'];

const COLOR_SWATCHES = [
  { name: 'Chalk Ivory', hex: '#ECEAE4', accent: '#8C7A65' },
  { name: 'Ink Navy', hex: '#1F2A44', accent: '#3B4D75' },
  { name: 'Obsidian Black', hex: '#1C1C20', accent: '#3A3A44' },
  { name: 'Muted Moss', hex: '#4B5546', accent: '#2E352B' },
  { name: 'Oxblood Wine', hex: '#5B1F2E', accent: '#9E3C54' },
  { name: 'Charcoal Slate', hex: '#43454B', accent: '#232429' },
  { name: 'Burnished Tan', hex: '#7A4A2E', accent: '#2C2C31' },
  { name: 'Powder Slate', hex: '#CFD8E3', accent: '#4E6278' },
];

const DEFAULT_KIND_BY_CATEGORY: Record<Category, GarmentKind> = {
  Top: 'overshirt',
  Bottom: 'trouser',
  Footwear: 'loafer',
  Accessory: 'tote',
};

const MAX_CLIENT_BYTES = 4 * 1024 * 1024;

export function AdminSection({
  token,
  products,
  onTokenChange,
  onProductCreated,
  onProductDeleted,
  onInspectProduct,
  onAddToOutfit,
}: AdminSectionProps) {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  // Auth form state
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Custom item form state
  const [title, setTitle] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<Category>('Top');
  const [occasion, setOccasion] = useState<Occasion>('Casual');
  const [fitType, setFitType] = useState<FitType>('True to Size');
  const [price, setPrice] = useState('2499');
  const [mrp, setMrp] = useState('3299');
  const [fabric, setFabric] = useState('100% Organic Cotton');
  const [colorIdx, setColorIdx] = useState(0);
  const [stock, setStock] = useState<Record<SizeCode, number>>({
    S: 8,
    M: 12,
    L: 10,
    XL: 6,
  });
  const [description, setDescription] = useState('');
  const [careNote, setCareNote] = useState('Cold gentle wash, dry in shade.');

  // Image state
  const [imageMode, setImageMode] = useState<'upload' | 'url'>('upload');
  const [imageUrl, setImageUrl] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Submit state
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedTitle, setSavedTitle] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingStatus(true);
    api
      .getAdminStatus(token)
      .then((res) => {
        if (active) setStatus(res);
      })
      .catch(() => {
        if (active) {
          setStatus({
            configuredByEnv: false,
            claimed: false,
            needsSetup: false,
            authenticated: false,
          });
        }
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!status) return;

    if (status.needsSetup) {
      if (passcode.trim().length < 6) {
        setAuthError('Choose a passcode with at least 6 characters.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setAuthError('Passcodes do not match.');
        return;
      }
    }

    setAuthSubmitting(true);
    try {
      const res = status.needsSetup
        ? await api.claimAdmin(passcode)
        : await api.loginAdmin(passcode);
      onTokenChange(res.token);
      setStatus(res.status);
      setPasscode('');
      setConfirmPasscode('');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Authentication failed.';
      if (status.needsSetup) {
        try {
          const freshStatus = await api.getAdminStatus(token);
          setStatus(freshStatus);
          if (!freshStatus.needsSetup) {
            setPasscode('');
            setConfirmPasscode('');
            setAuthError(
              'Your ADMIN_PASSCODE secret is active. Please sign in with that passcode below.'
            );
            return;
          }
        } catch {
          // Fall through to original error
        }
      }
      setAuthError(message);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await api.logoutAdmin(token);
      } catch {
        // Ignore transient network errors on logout
      }
    }
    onTokenChange(null);
    setPasscode('');
    setConfirmPasscode('');
  };

  const handleUploadFile = async (file: File) => {
    setUploadError(null);
    if (!token) {
      setUploadError('Please sign in first.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadError('Only JPG, PNG, or WebP images are supported.');
      return;
    }
    if (file.size > MAX_CLIENT_BYTES) {
      setUploadError('Image must be smaller than 4 MB.');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.uploadAdminImage(token, dataUrl);
      setImageUrl(res.imageUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleApplyUrl = () => {
    setUploadError(null);
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setImageUrl('');
      return;
    }
    if (!trimmed.startsWith('https://')) {
      setUploadError('Image URL must start with https://');
      return;
    }
    setImageUrl(trimmed);
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setFormError(null);
    setSavedTitle(null);

    const parsedPrice = Number(price);
    const parsedMrp = Number(mrp) >= parsedPrice ? Number(mrp) : parsedPrice;
    if (Number.isNaN(parsedPrice) || parsedPrice < 99) {
      setFormError('Enter a valid price of at least ₹99.');
      return;
    }

    const swatch = COLOR_SWATCHES[colorIdx] ?? COLOR_SWATCHES[0];

    setSaving(true);
    try {
      const res = await api.createCustomProduct(token, {
        title: title.trim(),
        brand: brand.trim(),
        category,
        occasion,
        fitType,
        price: parsedPrice,
        mrp: parsedMrp,
        fabric: fabric.trim(),
        colorName: swatch.name,
        colorHex: swatch.hex,
        accentHex: swatch.accent,
        garmentKind: DEFAULT_KIND_BY_CATEGORY[category],
        imageUrl: imageUrl || undefined,
        stock,
        description: description.trim(),
        careNote: careNote.trim(),
      });
      onProductCreated(res.product);
      setSavedTitle(res.product.title);
      setTitle('');
      setBrand('');
      setDescription('');
      setImageUrl('');
      setUrlInput('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not publish custom item.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product: Product) => {
    if (!token) return;
    setFormError(null);
    try {
      await api.deleteCustomProduct(token, product.id);
      onProductDeleted(product.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not delete item.');
    }
  };

  const swatch = COLOR_SWATCHES[colorIdx] ?? COLOR_SWATCHES[0];
  const parsedPreviewPrice = Math.max(0, Number(price) || 0);
  const parsedPreviewMrp = Math.max(parsedPreviewPrice, Number(mrp) || parsedPreviewPrice);
  const previewDiscount =
    parsedPreviewMrp > parsedPreviewPrice
      ? Math.round(((parsedPreviewMrp - parsedPreviewPrice) / parsedPreviewMrp) * 100)
      : 0;

  const previewProduct: Product = {
    id: 'preview',
    sku: 'PREVIEW',
    title: title.trim() || 'Your Custom Item Title',
    brand: brand.trim() || 'House Brand',
    category,
    occasion,
    price: parsedPreviewPrice || 2499,
    mrp: parsedPreviewMrp || 3299,
    fabric: fabric.trim() || '100% Organic Cotton',
    colorName: swatch.name,
    colorHex: swatch.hex,
    accentHex: swatch.accent,
    fitType,
    garmentKind: DEFAULT_KIND_BY_CATEGORY[category],
    imageUrl: imageUrl || undefined,
    stock,
    rating: 4.8,
    reviewCount: 1,
    description: description.trim(),
    careNote: careNote.trim(),
    isCustom: true,
  };

  const customProducts = products.filter((p) => p.isCustom);

  if (loadingStatus) {
    return (
      <section className="mx-auto max-w-[1320px] px-4 py-16 text-center text-sm text-[#5C5C66] sm:px-6 lg:px-8">
        Checking admin studio access…
      </section>
    );
  }

  // Unauthenticated gate: first-run setup or passcode sign-in
  if (!token || !status?.authenticated) {
    const isSetup = Boolean(status?.needsSetup);
    return (
      <section className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="mx-auto max-w-[460px] border border-[#E4E4E7] bg-white p-6 sm:p-8">
          <div className="flex items-center gap-2 text-xs font-medium text-[#5C5C66]">
            <Lock className="h-3.5 w-3.5 text-[#C81E51]" aria-hidden="true" />
            <span>{isSetup ? 'First-Time Admin Setup' : 'Admin Access Required'}</span>
          </div>

          <h2 className="font-editorial mt-2 text-2xl font-bold tracking-[-0.025em] text-[#111113] sm:text-3xl">
            {isSetup ? 'Set Admin Passcode' : 'Sign In to Admin Studio'}
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-[#5C5C66]">
            {isSetup
              ? 'Create a passcode once to protect custom item uploads and product images. It is hashed and stored securely on the server.'
              : 'Enter your admin passcode to upload custom fashion pieces, attach product images, and publish them live to the catalog.'}
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-pass" className="block text-xs font-medium text-[#111113]">
                {isSetup ? 'New Admin Passcode' : 'Admin Passcode'}
              </label>
              <input
                id="admin-pass"
                type="password"
                required
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={isSetup ? 'At least 6 characters' : 'Enter passcode'}
                className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm text-[#111113] focus:border-[#111113] focus:outline-none"
              />
            </div>

            {isSetup && (
              <div>
                <label
                  htmlFor="admin-pass-confirm"
                  className="block text-xs font-medium text-[#111113]"
                >
                  Confirm Passcode
                </label>
                <input
                  id="admin-pass-confirm"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="Re-enter passcode"
                  className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm text-[#111113] focus:border-[#111113] focus:outline-none"
                />
              </div>
            )}

            {authError && <p className="text-xs text-[#C81E51]">{authError}</p>}

            <button
              type="submit"
              disabled={authSubmitting}
              className="min-h-[46px] w-full cursor-pointer bg-[#111113] py-3 text-sm font-medium text-white transition-colors hover:bg-[#C81E51] disabled:opacity-50"
            >
              {authSubmitting
                ? 'Verifying…'
                : isSetup
                ? 'Claim Admin & Open Studio'
                : 'Unlock Admin Studio'}
            </button>
          </form>

          {status?.configuredByEnv && (
            <p className="mt-5 border-t border-[#E4E4E7] pt-4 text-[11px] text-[#5C5C66]">
              Managed by the server <span className="font-mono">ADMIN_PASSCODE</span> secret.
            </p>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-6 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-editorial text-[clamp(1.75rem,3vw,2.4rem)] font-bold tracking-[-0.025em] text-[#111113]">
            Admin Catalog Studio
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#5C5C66]">
            Add custom clothing, footwear, or accessories with your own product photo. Published items immediately appear in the Catalog, Lookbook Builder, and Size Studio.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 border border-[#E4E4E7] bg-white px-4 text-xs font-medium text-[#111113] transition-colors hover:border-[#111113] whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Main Split Editor + Live Card Preview */}
      <div className="mt-7 grid grid-cols-1 gap-8 lg:mt-8 lg:grid-cols-12 lg:gap-10">
        {/* Left: Form */}
        <form
          onSubmit={handleCreateProduct}
          className="space-y-6 border border-[#E4E4E7] bg-white p-5 sm:p-7 lg:col-span-8"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-title" className="block text-xs font-medium text-[#111113]">
                Item Title *
              </label>
              <input
                id="adm-title"
                type="text"
                required
                maxLength={90}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Handwoven Khadi Nehru Jacket"
                className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
              />
            </div>

            <div>
              <label htmlFor="adm-brand" className="block text-xs font-medium text-[#111113]">
                Brand Name *
              </label>
              <input
                id="adm-brand"
                type="text"
                required
                maxLength={50}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Fabindia Edit"
                className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="adm-cat" className="block text-xs font-medium text-[#111113]">
                Category
              </label>
              <select
                id="adm-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
                className="mt-1.5 h-11 w-full cursor-pointer border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="adm-occ" className="block text-xs font-medium text-[#111113]">
                Occasion
              </label>
              <select
                id="adm-occ"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value as Occasion)}
                className="mt-1.5 h-11 w-full cursor-pointer border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
              >
                {OCCASIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="adm-fit" className="block text-xs font-medium text-[#111113]">
                Fit Tendency
              </label>
              <select
                id="adm-fit"
                value={fitType}
                onChange={(e) => setFitType(e.target.value as FitType)}
                className="mt-1.5 h-11 w-full cursor-pointer border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
              >
                {FIT_TYPES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="adm-price" className="block text-xs font-medium text-[#111113]">
                Selling Price (₹) *
              </label>
              <input
                id="adm-price"
                type="number"
                required
                min={99}
                max={500000}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 font-mono text-sm tabular-nums focus:border-[#111113] focus:outline-none sm:h-10"
              />
            </div>

            <div>
              <label htmlFor="adm-mrp" className="block text-xs font-medium text-[#111113]">
                MRP (₹)
              </label>
              <input
                id="adm-mrp"
                type="number"
                min={99}
                max={500000}
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 font-mono text-sm tabular-nums focus:border-[#111113] focus:outline-none sm:h-10"
              />
            </div>

            <div>
              <label htmlFor="adm-fabric" className="block text-xs font-medium text-[#111113]">
                Fabric / Material
              </label>
              <input
                id="adm-fabric"
                type="text"
                maxLength={80}
                value={fabric}
                onChange={(e) => setFabric(e.target.value)}
                className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
              />
            </div>
          </div>

          {/* Image Upload or HTTPS URL */}
          <div className="border-t border-[#E4E4E7] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#111113]">Product Image</span>
              <div className="flex items-center gap-1 bg-[#F3F3F5] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setImageMode('upload')}
                  className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 px-2.5 py-1 font-medium ${
                    imageMode === 'upload' ? 'bg-white text-[#111113]' : 'text-[#5C5C66]'
                  }`}
                >
                  <Upload className="h-3 w-3" aria-hidden="true" />
                  <span>Upload File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImageMode('url')}
                  className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 px-2.5 py-1 font-medium ${
                    imageMode === 'url' ? 'bg-white text-[#111113]' : 'text-[#5C5C66]'
                  }`}
                >
                  <Link2 className="h-3 w-3" aria-hidden="true" />
                  <span>Image URL</span>
                </button>
              </div>
            </div>

            {imageMode === 'upload' ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleUploadFile(file);
                }}
                className={`mt-2.5 flex flex-col items-center justify-center border border-dashed px-4 py-7 text-center transition-colors ${
                  dragActive
                    ? 'border-[#C81E51] bg-[#C81E51]/5'
                    : 'border-[#D4D4D8] bg-[#FBFBFB]'
                }`}
              >
                <ImagePlus className="h-6 w-6 text-[#5C5C66]" aria-hidden="true" />
                <p className="mt-2 text-xs font-medium text-[#111113]">
                  {uploading
                    ? 'Uploading image…'
                    : imageUrl
                    ? 'Image ready — drop another file to replace'
                    : 'Drag and drop a product photo here'}
                </p>
                <p className="mt-1 text-[11px] text-[#5C5C66]">
                  JPG, PNG, or WebP · Max 4 MB
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadFile(file);
                  }}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3 min-h-[38px] cursor-pointer border border-[#111113] bg-white px-4 text-xs font-medium text-[#111113] hover:bg-[#111113] hover:text-white disabled:opacity-50"
                >
                  Choose Image
                </button>
              </div>
            ) : (
              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/product-photo.jpg"
                  className="h-11 flex-1 border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
                />
                <button
                  type="button"
                  onClick={handleApplyUrl}
                  className="h-11 cursor-pointer border border-[#111113] bg-white px-4 text-xs font-medium text-[#111113] hover:bg-[#111113] hover:text-white sm:h-10"
                >
                  Apply URL
                </button>
              </div>
            )}

            {imageUrl && (
              <div className="mt-2 flex items-center justify-between text-xs text-[#5C5C66]">
                <span className="truncate font-mono text-[11px]">{imageUrl}</span>
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setUrlInput('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="cursor-pointer text-[#C81E51] hover:underline shrink-0 ml-3"
                >
                  Remove image
                </button>
              </div>
            )}
            {uploadError && <p className="mt-2 text-xs text-[#C81E51]">{uploadError}</p>}
          </div>

          {/* Colorway & Size Stock */}
          <div className="grid grid-cols-1 gap-5 border-t border-[#E4E4E7] pt-5 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-medium text-[#111113]">
                Color Swatch · {swatch.name}
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {COLOR_SWATCHES.map((sw, idx) => (
                  <button
                    key={sw.name}
                    type="button"
                    onClick={() => setColorIdx(idx)}
                    title={sw.name}
                    aria-label={sw.name}
                    aria-pressed={colorIdx === idx}
                    className={`h-8 w-8 cursor-pointer border transition-transform ${
                      colorIdx === idx
                        ? 'scale-110 border-[#C81E51] ring-1 ring-[#C81E51]'
                        : 'border-black/20 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#111113]">
                Stock Availability by Size
              </span>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {SIZES.map((sz) => (
                  <label key={sz} className="block">
                    <span className="block font-mono text-[10.5px] text-[#5C5C66]">{sz}</span>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={stock[sz]}
                      onChange={(e) =>
                        setStock((prev) => ({
                          ...prev,
                          [sz]: Math.max(0, Math.min(999, Number(e.target.value) || 0)),
                        }))
                      }
                      className="mt-1 h-9 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-2 font-mono text-xs tabular-nums focus:border-[#111113] focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Description & Care */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-desc" className="block text-xs font-medium text-[#111113]">
                Description
              </label>
              <textarea
                id="adm-desc"
                rows={3}
                maxLength={400}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Fabric drape, silhouette details, styling pairing note…"
                className="mt-1.5 w-full border border-[#E4E4E7] bg-[#FBFBFB] p-3 text-sm focus:border-[#111113] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="adm-care" className="block text-xs font-medium text-[#111113]">
                Care Instruction
              </label>
              <textarea
                id="adm-care"
                rows={3}
                maxLength={160}
                value={careNote}
                onChange={(e) => setCareNote(e.target.value)}
                className="mt-1.5 w-full border border-[#E4E4E7] bg-[#FBFBFB] p-3 text-sm focus:border-[#111113] focus:outline-none"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-[#C81E51]">{formError}</p>}

          {savedTitle && (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Published &ldquo;{savedTitle}&rdquo; to the live catalog.</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E4E4E7] pt-5">
            <button
              type="submit"
              disabled={saving || uploading}
              className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 bg-[#C81E51] px-6 text-sm font-medium text-white transition-colors hover:bg-[#A91642] disabled:opacity-50 sm:w-auto"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Publishing…' : 'Publish Custom Item'}</span>
            </button>
          </div>
        </form>

        {/* Right: Live Storefront Card Preview */}
        <div className="lg:col-span-4">
          <div className="sticky top-24 border border-[#E4E4E7] bg-white p-5">
            <div className="text-xs font-medium text-[#5C5C66]">Live Catalog Preview</div>
            <div className="mt-3 overflow-hidden border border-[#E4E4E7]/80 bg-[#F3F3F5]">
              <GarmentVisual product={previewProduct} className="aspect-[3/4] w-full" />
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#5C5C66]">
              <span className="font-medium text-[#111113]">{previewProduct.brand}</span>
              <span aria-hidden="true">·</span>
              <span>{previewProduct.occasion}</span>
              <span aria-hidden="true">·</span>
              <span>{previewProduct.fitType}</span>
            </div>
            <div className="mt-1 text-[15.5px] font-semibold leading-snug text-[#111113]">
              {previewProduct.title}
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono text-[15px] font-medium text-[#111113] tabular-nums">
                {formatINR(previewProduct.price)}
              </span>
              {previewDiscount > 0 && (
                <>
                  <span className="font-mono text-xs text-[#8E8E98] line-through tabular-nums">
                    {formatINR(previewProduct.mrp)}
                  </span>
                  <span className="font-mono text-xs text-[#C81E51] tabular-nums">
                    {previewDiscount}% off
                  </span>
                </>
              )}
            </div>
            <div className="mt-3 border-t border-[#E4E4E7] pt-3 font-mono text-[11px] text-[#5C5C66]">
              In stock: {SIZES.filter((s) => stock[s] > 0).join(' · ') || 'None'}
            </div>
          </div>
        </div>
      </div>

      {/* Custom Items Added by Admin */}
      <div className="mt-12 border-t border-[#E4E4E7] pt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-editorial text-2xl font-bold tracking-[-0.025em] text-[#111113]">
              Custom Items Added
            </h3>
            <p className="mt-1 text-sm text-[#5C5C66]">
              Manage pieces created inside the Admin Studio. Removing an item also clears it from bags and outfits.
            </p>
          </div>
          <span className="font-mono text-xs text-[#5C5C66] tabular-nums">
            {customProducts.length} custom {customProducts.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        {customProducts.length === 0 ? (
          <div className="mt-6 border border-[#E4E4E7] bg-white px-6 py-12 text-center text-sm text-[#5C5C66]">
            No custom items added yet. Fill out the form above to publish your first piece.
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {customProducts.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between border border-[#E4E4E7] bg-white p-3.5"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onInspectProduct(item)}
                    className="block w-full cursor-pointer overflow-hidden bg-[#F3F3F5]"
                  >
                    <GarmentVisual product={item} className="aspect-[3/4] w-full" />
                  </button>
                  <div className="mt-3 text-[11px] text-[#5C5C66]">
                    {item.brand} · {item.category} · {item.occasion}
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-[#111113]">
                    {item.title}
                  </div>
                  <div className="mt-1 font-mono text-sm font-medium text-[#111113] tabular-nums">
                    {formatINR(item.price)}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onInspectProduct(item)}
                      className="cursor-pointer text-xs font-semibold text-[#111113] hover:text-[#C81E51]"
                    >
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddToOutfit(item)}
                      className="cursor-pointer text-xs font-medium text-[#5C5C66] hover:text-[#111113]"
                    >
                      Pair
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center text-[#5C5C66] hover:text-[#C81E51]"
                    title={`Delete ${item.title}`}
                    aria-label={`Delete ${item.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
