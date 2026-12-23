import {
  Check,
  ImagePlus,
  Link2,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.ts';
import { formatINR } from '../format.ts';
import {
  checkIsAdminUser,
  deleteProductFromFirestore,
  fetchProductImage,
  PRODUCT_LIMITS,
  saveProductToFirestore,
} from '../lib/catalogStore.ts';
import {
  auth,
  formatReadableFirestoreError,
  googleProvider,
} from '../lib/firebase.ts';
import { compressProductImageFile, type CompressedImage } from '../lib/imageCompress.ts';
import type {
  Category,
  FitType,
  GarmentKind,
  Occasion,
  Product,
  SizeCode,
} from '../types.ts';
import { GarmentVisual } from './GarmentVisual.tsx';

interface AdminSectionProps {
  products: Product[];
  onProductCreated: (product: Product) => void;
  onProductUpdated: (product: Product) => void;
  onProductDeleted: (id: string) => void;
  onInspectProduct: (product: Product) => void;
  onAddToOutfit: (product: Product) => void;
}

const CATEGORIES: Category[] = ['Top', 'Bottom', 'Footwear', 'Accessory'];
const OCCASIONS: Occasion[] = ['Casual', 'Ethnic', 'Party', 'Office'];
const FIT_TYPES: FitType[] = ['True to Size', 'Runs Small', 'Runs Large'];
const SIZES: SizeCode[] = ['S', 'M', 'L', 'XL'];

const GARMENT_KINDS_BY_CATEGORY: Record<Category, Array<{ value: GarmentKind; label: string }>> = {
  Top: [
    { value: 'tshirt', label: 'T-Shirt' },
    { value: 'shirt', label: 'Shirt' },
    { value: 'overshirt', label: 'Overshirt / Jacket' },
    { value: 'kurta', label: 'Kurta' },
    { value: 'blazer', label: 'Blazer' },
    { value: 'knit', label: 'Knit / Pullover' },
  ],
  Bottom: [
    { value: 'trouser', label: 'Trousers' },
    { value: 'denim', label: 'Denim Jeans' },
    { value: 'churidar', label: 'Churidar / Ethnic Pant' },
    { value: 'skirt', label: 'Skirt' },
  ],
  Footwear: [
    { value: 'sneaker', label: 'Sneakers' },
    { value: 'loafer', label: 'Loafers' },
    { value: 'jutti', label: 'Festive Juttis' },
  ],
  Accessory: [
    { value: 'watch', label: 'Watch' },
    { value: 'belt', label: 'Belt' },
    { value: 'tote', label: 'Tote / Bag' },
  ],
};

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
  Top: 'tshirt',
  Bottom: 'trouser',
  Footwear: 'sneaker',
  Accessory: 'tote',
};

export function AdminSection({
  products,
  onProductCreated,
  onProductUpdated,
  onProductDeleted,
  onInspectProduct,
  onAddToOutfit,
}: AdminSectionProps) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authChecking, setAuthChecking] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Editor mode state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const editingId = editingProduct?.id ?? null;

  // Item form fields
  const [sku, setSku] = useState('');
  const [title, setTitle] = useState('');
  const [brand, setBrand] = useState('Myntra Essentials');
  const [category, setCategory] = useState<Category>('Top');
  const [garmentKind, setGarmentKind] = useState<GarmentKind>('tshirt');
  const [occasion, setOccasion] = useState<Occasion>('Casual');
  const [fitType, setFitType] = useState<FitType>('True to Size');
  const [price, setPrice] = useState('899');
  const [mrp, setMrp] = useState('1499');
  const [fabric, setFabric] = useState('100% Combed Cotton');
  const [colorName, setColorName] = useState('Obsidian Black');
  const [colorHex, setColorHex] = useState('#1C1C20');
  const [accentHex, setAccentHex] = useState('#3A3A44');
  const [rating, setRating] = useState('4.7');
  const [reviewCount, setReviewCount] = useState('24');
  const [stock, setStock] = useState<Record<SizeCode, number>>({
    S: 10,
    M: 14,
    L: 12,
    XL: 8,
  });
  const [description, setDescription] = useState('');
  const [careNote, setCareNote] = useState('Machine wash cold inside out.');

  // Image state (supports compressed permanent Firestore upload OR https:// URL)
  const [imageMode, setImageMode] = useState<'upload' | 'url'>('upload');
  const [imageUrl, setImageUrl] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [uploadedImage, setUploadedImage] = useState<CompressedImage | null>(null);
  const [removeUploadedImage, setRemoveUploadedImage] = useState(false);
  const [existingHasUploadedImage, setExistingHasUploadedImage] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Inventory manager state
  const [inventoryFilter, setInventoryFilter] = useState<'all' | 'custom' | 'default'>('all');
  const [inventoryQuery, setInventoryQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Submit state
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const formTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthError(null);
      if (!nextUser) {
        setIsAdmin(false);
        setAuthReady(true);
        setAuthChecking(false);
        return;
      }
      setAuthChecking(true);
      try {
        const allowed = await checkIsAdminUser(nextUser);
        if (active) setIsAdmin(allowed);
      } catch {
        if (active) setIsAdmin(false);
      } finally {
        if (active) {
          setAuthReady(true);
          setAuthChecking(false);
        }
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const resetForm = () => {
    setEditingProduct(null);
    setSku('');
    setTitle('');
    setBrand('Myntra Essentials');
    setCategory('Top');
    setGarmentKind('tshirt');
    setOccasion('Casual');
    setFitType('True to Size');
    setPrice('899');
    setMrp('1499');
    setFabric('100% Combed Cotton');
    setColorName('Obsidian Black');
    setColorHex('#1C1C20');
    setAccentHex('#3A3A44');
    setRating('4.7');
    setReviewCount('24');
    setStock({ S: 10, M: 14, L: 12, XL: 8 });
    setDescription('');
    setCareNote('Machine wash cold inside out.');
    setImageUrl('');
    setUrlInput('');
    setUploadedImage(null);
    setRemoveUploadedImage(false);
    setExistingHasUploadedImage(false);
    setUploadError(null);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCategoryChange = (nextCategory: Category) => {
    setCategory(nextCategory);
    const validForCat = GARMENT_KINDS_BY_CATEGORY[nextCategory];
    if (!validForCat.some((opt) => opt.value === garmentKind)) {
      setGarmentKind(DEFAULT_KIND_BY_CATEGORY[nextCategory]);
    }
  };

  const startEditProduct = (item: Product) => {
    setEditingProduct(item);
    setSku(item.sku);
    setTitle(item.title);
    setBrand(item.brand);
    setCategory(item.category);
    setGarmentKind(item.garmentKind);
    setOccasion(item.occasion);
    setFitType(item.fitType);
    setPrice(String(item.price));
    setMrp(String(item.mrp));
    setFabric(item.fabric);
    setColorName(item.colorName);
    setColorHex(item.colorHex);
    setAccentHex(item.accentHex);
    setRating(String(item.rating));
    setReviewCount(String(item.reviewCount));
    setStock({ ...item.stock });
    setDescription(item.description);
    setCareNote(item.careNote);
    setUploadedImage(null);
    setRemoveUploadedImage(false);
    setExistingHasUploadedImage(Boolean(item.hasUploadedImage));

    const currentImg = item.imageUrl ?? '';
    setImageUrl(currentImg);
    if (currentImg.startsWith('https://')) {
      setImageMode('url');
      setUrlInput(currentImg);
    } else {
      setImageMode('upload');
      setUrlInput('');
      if (item.hasUploadedImage && !currentImg) {
        fetchProductImage(item.id)
          .then((fetched) => {
            if (fetched) setImageUrl(fetched);
          })
          .catch(() => {});
      }
    }

    setUploadError(null);
    setFormError(null);
    setSavedNotice(null);
    setConfirmDeleteId(null);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const allowed = await checkIsAdminUser(cred.user);
      setIsAdmin(allowed);
      if (!allowed) {
        setAuthError(
          `Signed in as ${cred.user.email || 'this account'}, which does not have store admin access.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(formatReadableFirestoreError(err));
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore transient sign-out errors
    }
    setIsAdmin(false);
    setAuthError(null);
    resetForm();
  };

  const handleUploadFile = async (file: File) => {
    setUploadError(null);
    if (!user || !isAdmin) {
      setUploadError('Please sign in as the store admin first.');
      return;
    }

    setUploading(true);
    try {
      const compressed = await compressProductImageFile(file);
      setUploadedImage(compressed);
      setRemoveUploadedImage(false);
      setImageUrl(compressed.dataUrl);
      setUrlInput('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not prepare image.');
    } finally {
      setUploading(false);
    }
  };

  const handleApplyUrl = () => {
    setUploadError(null);
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setImageUrl('');
      setUploadedImage(null);
      setRemoveUploadedImage(true);
      return;
    }
    if (!trimmed.startsWith('https://')) {
      setUploadError('Image URL must start with https://');
      return;
    }
    setUploadedImage(null);
    setRemoveUploadedImage(true);
    setImageUrl(trimmed);
  };

  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) {
      setFormError('Admin sign-in is required to save permanently.');
      return;
    }
    setFormError(null);
    setSavedNotice(null);

    const parsedPrice = Number(price);
    const parsedMrp = Number(mrp) >= parsedPrice ? Number(mrp) : parsedPrice;
    if (Number.isNaN(parsedPrice) || parsedPrice < PRODUCT_LIMITS.priceMin) {
      setFormError('Enter a valid price of at least ₹99.');
      return;
    }

    const parsedRating = Number(rating);
    const parsedReviewCount = Number(reviewCount);

    setSaving(true);
    try {
      const isEditingExisting = Boolean(editingProduct);
      const isCustom = isEditingExisting ? Boolean(editingProduct?.isCustom) : true;
      const safeNonDataImageUrl =
        imageUrl && !imageUrl.startsWith('data:') ? imageUrl : undefined;

      const saved = await saveProductToFirestore(user, {
        id: editingId ?? undefined,
        sku: sku.trim() || undefined,
        title: title.trim(),
        brand: brand.trim(),
        category,
        garmentKind,
        occasion,
        fitType,
        price: parsedPrice,
        mrp: parsedMrp,
        fabric: fabric.trim(),
        colorName: colorName.trim() || 'Signature Tone',
        colorHex,
        accentHex,
        imageUrl: safeNonDataImageUrl,
        uploadedImage,
        removeUploadedImage,
        existingHasUploadedImage,
        stock,
        rating: !Number.isNaN(parsedRating) ? parsedRating : 4.7,
        reviewCount: !Number.isNaN(parsedReviewCount) ? parsedReviewCount : 1,
        description: description.trim(),
        careNote: careNote.trim(),
        isCustom,
      });

      // Keep server catalog in sync for cart, orders, outfits, and search
      void api.refreshCatalog().catch(() => {});

      if (isEditingExisting) {
        onProductUpdated(saved);
        setSavedNotice(`Saved "${saved.title}" permanently.`);
      } else {
        onProductCreated(saved);
        setSavedNotice(`Published "${saved.title}" permanently to the live catalog.`);
      }
      resetForm();
    } catch (err) {
      setFormError(formatReadableFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (product: Product) => {
    if (!user || !isAdmin) return;
    setFormError(null);
    setDeletingId(product.id);
    try {
      await deleteProductFromFirestore(user, product);
      void api.refreshCatalog().catch(() => {});
      if (editingId === product.id) {
        resetForm();
      }
      onProductDeleted(product.id);
      setConfirmDeleteId(null);
      setSavedNotice(`Permanently removed "${product.title}" from the catalog.`);
    } catch (err) {
      setFormError(formatReadableFirestoreError(err));
    } finally {
      setDeletingId(null);
    }
  };

  const parsedPreviewPrice = Math.max(0, Number(price) || 0);
  const parsedPreviewMrp = Math.max(parsedPreviewPrice, Number(mrp) || parsedPreviewPrice);
  const previewDiscount =
    parsedPreviewMrp > parsedPreviewPrice
      ? Math.round(((parsedPreviewMrp - parsedPreviewPrice) / parsedPreviewMrp) * 100)
      : 0;

  const previewProduct: Product = {
    id: editingId ?? 'preview',
    sku: sku.trim().toUpperCase() || 'AUTO-SKU',
    title: title.trim() || 'Your Custom Item Title',
    brand: brand.trim() || 'Myntra Essentials',
    category,
    occasion,
    price: parsedPreviewPrice || 899,
    mrp: parsedPreviewMrp || 1499,
    fabric: fabric.trim() || '100% Combed Cotton',
    colorName: colorName.trim() || 'Signature Tone',
    colorHex,
    accentHex,
    fitType,
    garmentKind,
    imageUrl: imageUrl || undefined,
    stock,
    rating: Math.max(1, Math.min(5, Number(rating) || 4.7)),
    reviewCount: Math.max(0, Math.round(Number(reviewCount) || 1)),
    description: description.trim(),
    careNote: careNote.trim(),
    isCustom: true,
  };

  const customCount = useMemo(
    () => products.filter((p) => p.isCustom).length,
    [products]
  );
  const defaultCount = products.length - customCount;

  const filteredInventory = useMemo(() => {
    const q = inventoryQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (inventoryFilter === 'custom' && !p.isCustom) return false;
      if (inventoryFilter === 'default' && p.isCustom) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.occasion.toLowerCase().includes(q)
      );
    });
  }, [products, inventoryFilter, inventoryQuery]);

  if (!authReady || authChecking) {
    return (
      <section className="mx-auto max-w-[1320px] px-4 py-16 text-center text-sm text-[#5C5C66] sm:px-6 lg:px-8">
        Checking admin studio access…
      </section>
    );
  }

  // Unauthenticated or non-admin gate
  if (!user || !isAdmin) {
    return (
      <section className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="mx-auto max-w-[460px] border border-[#E4E4E7] bg-white p-6 sm:p-8">
          <div className="flex items-center gap-2 text-xs font-medium text-[#5C5C66]">
            <Lock className="h-3.5 w-3.5 text-[#C81E51]" aria-hidden="true" />
            <span>{user ? 'Admin Account Required' : 'Admin Access Required'}</span>
          </div>

          <h2 className="font-editorial mt-2 text-2xl font-bold tracking-[-0.025em] text-[#111113] sm:text-3xl">
            Sign In to Admin Studio
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-[#5C5C66]">
            {user
              ? `You are signed in as ${user.email || 'a non-admin account'}. Switch to the verified store admin Google account to publish, edit, or delete catalog items permanently.`
              : 'Sign in with your verified Google admin account to add, edit, upload photos, or remove store items permanently across restarts and devices.'}
          </p>

          {authError && <p className="mt-4 text-xs text-[#C81E51]">{authError}</p>}

          <div className="mt-6 space-y-3">
            <button
              type="button"
              disabled={authSubmitting}
              onClick={handleGoogleSignIn}
              className="min-h-[46px] w-full cursor-pointer bg-[#111113] py-3 text-sm font-medium text-white transition-colors hover:bg-[#C81E51] disabled:opacity-50"
            >
              {authSubmitting
                ? 'Opening Google Sign-In…'
                : user
                ? 'Switch Google Account'
                : 'Continue with Google'}
            </button>

            {user && (
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[42px] w-full cursor-pointer border border-[#E4E4E7] bg-white py-2.5 text-xs font-medium text-[#111113] hover:border-[#111113]"
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  const kindOptions = GARMENT_KINDS_BY_CATEGORY[category];
  const imageLabel = uploadedImage
    ? `Compressed ${uploadedImage.mimeType.replace('image/', '').toUpperCase()} attached (saves permanently)`
    : imageUrl.startsWith('data:')
    ? 'Saved product photo attached'
    : imageUrl;

  return (
    <section
      ref={formTopRef}
      className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 sm:py-12 lg:px-8"
    >
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-6 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-editorial text-[clamp(1.75rem,3vw,2.4rem)] font-bold tracking-[-0.025em] text-[#111113]">
            Admin Catalog Studio
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#5C5C66]">
            Add new pieces, upload photos, edit existing products, or remove items. Every change saves permanently to the cloud catalog.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <span className="hidden truncate text-xs text-[#5C5C66] sm:inline">
            {user.email}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 border border-[#E4E4E7] bg-white px-4 text-xs font-medium text-[#111113] transition-colors hover:border-[#111113] whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Main Split Editor + Live Card Preview */}
      <div className="mt-7 grid grid-cols-1 gap-8 lg:mt-8 lg:grid-cols-12 lg:gap-10">
        {/* Left: Form */}
        <form
          onSubmit={handleSubmitProduct}
          className="space-y-6 border border-[#E4E4E7] bg-white p-5 sm:p-7 lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] pb-4">
            <div>
              <h3 className="font-editorial text-xl font-bold tracking-[-0.02em] text-[#111113]">
                {editingId ? 'Edit Item Settings' : 'Add New Store Item'}
              </h3>
              <p className="mt-0.5 text-xs text-[#5C5C66]">
                {editingId
                  ? 'Update title, brand, pricing, photo, fit pattern, color, or stock sizes.'
                  : 'Fill in item details and upload a photo or paste an HTTPS image link.'}
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 border border-[#E4E4E7] px-3 text-xs font-medium text-[#111113] hover:border-[#111113]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cancel Edit</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-title" className="block text-xs font-medium text-[#111113]">
                Item Title *
              </label>
              <input
                id="adm-title"
                type="text"
                required
                minLength={PRODUCT_LIMITS.titleMin}
                maxLength={PRODUCT_LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Heavy Cotton Oversized T-Shirt"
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
                minLength={PRODUCT_LIMITS.brandMin}
                maxLength={PRODUCT_LIMITS.brandMax}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Myntra Essentials"
                className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="adm-cat" className="block text-xs font-medium text-[#111113]">
                Category
              </label>
              <select
                id="adm-cat"
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as Category)}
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
              <label htmlFor="adm-kind" className="block text-xs font-medium text-[#111113]">
                Item Style
              </label>
              <select
                id="adm-kind"
                value={garmentKind}
                onChange={(e) => setGarmentKind(e.target.value as GarmentKind)}
                className="mt-1.5 h-11 w-full cursor-pointer border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
              >
                {kindOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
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
                min={PRODUCT_LIMITS.priceMin}
                max={PRODUCT_LIMITS.priceMax}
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
                min={PRODUCT_LIMITS.priceMin}
                max={PRODUCT_LIMITS.priceMax}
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
                maxLength={PRODUCT_LIMITS.fabricMax}
                value={fabric}
                onChange={(e) => setFabric(e.target.value)}
                className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="adm-sku" className="block text-xs font-medium text-[#111113]">
                Custom SKU (optional)
              </label>
              <input
                id="adm-sku"
                type="text"
                maxLength={PRODUCT_LIMITS.skuMax}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Auto-generated if blank"
                className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 font-mono text-xs uppercase focus:border-[#111113] focus:outline-none sm:h-10"
              />
            </div>

            <div>
              <label htmlFor="adm-rating" className="block text-xs font-medium text-[#111113]">
                Display Rating (1.0–5.0)
              </label>
              <input
                id="adm-rating"
                type="number"
                min={1}
                max={5}
                step={0.1}
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 font-mono text-sm tabular-nums focus:border-[#111113] focus:outline-none sm:h-10"
              />
            </div>

            <div>
              <label htmlFor="adm-reviews" className="block text-xs font-medium text-[#111113]">
                Review Count
              </label>
              <input
                id="adm-reviews"
                type="number"
                min={0}
                max={PRODUCT_LIMITS.reviewCountMax}
                value={reviewCount}
                onChange={(e) => setReviewCount(e.target.value)}
                className="mt-1.5 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 font-mono text-sm tabular-nums focus:border-[#111113] focus:outline-none sm:h-10"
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
                  if (file) void handleUploadFile(file);
                }}
                className={`mt-2.5 flex flex-col items-center justify-center border border-dashed px-4 py-6 text-center transition-colors ${
                  dragActive
                    ? 'border-[#C81E51] bg-[#C81E51]/5'
                    : 'border-[#D4D4D8] bg-[#FBFBFB]'
                }`}
              >
                <ImagePlus className="h-6 w-6 text-[#5C5C66]" aria-hidden="true" />
                <p className="mt-2 text-xs font-medium text-[#111113]">
                  {uploading
                    ? 'Optimizing image for permanent storage…'
                    : imageUrl
                    ? 'Image attached — drop another file to replace'
                    : 'Drag and drop a product photo here'}
                </p>
                <p className="mt-1 text-[11px] text-[#5C5C66]">
                  JPG, PNG, or WebP · Automatically optimized and saved permanently
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleUploadFile(file);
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
                <span className="truncate font-mono text-[11px]">{imageLabel}</span>
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setUrlInput('');
                    setUploadedImage(null);
                    setRemoveUploadedImage(true);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="ml-3 shrink-0 cursor-pointer text-[#C81E51] hover:underline"
                >
                  Remove image
                </button>
              </div>
            )}
            {uploadError && <p className="mt-2 text-xs text-[#C81E51]">{uploadError}</p>}
          </div>

          {/* Custom Colorway & Size Stock */}
          <div className="grid grid-cols-1 gap-6 border-t border-[#E4E4E7] pt-5 sm:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#111113]">Color Settings</span>
                <span className="text-[11px] text-[#5C5C66]">Presets or custom</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {COLOR_SWATCHES.map((sw) => {
                  const active =
                    colorHex.toLowerCase() === sw.hex.toLowerCase() &&
                    colorName.toLowerCase() === sw.name.toLowerCase();
                  return (
                    <button
                      key={sw.name}
                      type="button"
                      onClick={() => {
                        setColorName(sw.name);
                        setColorHex(sw.hex);
                        setAccentHex(sw.accent);
                      }}
                      title={sw.name}
                      aria-label={sw.name}
                      className={`h-7 w-7 cursor-pointer border transition-transform ${
                        active
                          ? 'scale-110 border-[#C81E51] ring-1 ring-[#C81E51]'
                          : 'border-black/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2">
                <label className="block">
                  <span className="block text-[10.5px] text-[#5C5C66]">Color Name</span>
                  <input
                    type="text"
                    maxLength={PRODUCT_LIMITS.colorNameMax}
                    value={colorName}
                    onChange={(e) => setColorName(e.target.value)}
                    placeholder="Jet Black"
                    className="mt-1 h-9 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-2.5 text-xs focus:border-[#111113] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="block text-[10.5px] text-[#5C5C66]">Base</span>
                  <input
                    type="color"
                    value={colorHex}
                    onChange={(e) => setColorHex(e.target.value)}
                    aria-label="Pick base garment color"
                    className="mt-1 h-9 w-10 cursor-pointer border border-[#E4E4E7] bg-white p-0.5"
                  />
                </label>

                <label className="block">
                  <span className="block text-[10.5px] text-[#5C5C66]">Accent</span>
                  <input
                    type="color"
                    value={accentHex}
                    onChange={(e) => setAccentHex(e.target.value)}
                    aria-label="Pick accent detail color"
                    className="mt-1 h-9 w-10 cursor-pointer border border-[#E4E4E7] bg-white p-0.5"
                  />
                </label>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#111113]">
                Stock Availability by Size
              </span>
              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {SIZES.map((sz) => (
                  <label key={sz} className="block">
                    <span className="block font-mono text-[10.5px] text-[#5C5C66]">{sz}</span>
                    <input
                      type="number"
                      min={0}
                      max={PRODUCT_LIMITS.stockMax}
                      value={stock[sz]}
                      onChange={(e) =>
                        setStock((prev) => ({
                          ...prev,
                          [sz]: Math.max(
                            0,
                            Math.min(PRODUCT_LIMITS.stockMax, Number(e.target.value) || 0)
                          ),
                        }))
                      }
                      className="mt-1 h-9 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-2 font-mono text-xs tabular-nums focus:border-[#111113] focus:outline-none"
                    />
                  </label>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-[#5C5C66]">
                Set a size to <span className="font-mono">0</span> to mark it out of stock.
              </p>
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
                maxLength={PRODUCT_LIMITS.descriptionMax}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Fabric drape, fit notes, styling pairing…"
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
                maxLength={PRODUCT_LIMITS.careNoteMax}
                value={careNote}
                onChange={(e) => setCareNote(e.target.value)}
                className="mt-1.5 w-full border border-[#E4E4E7] bg-[#FBFBFB] p-3 text-sm focus:border-[#111113] focus:outline-none"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-[#C81E51]">{formError}</p>}

          {savedNotice && (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{savedNotice}</span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 border-t border-[#E4E4E7] pt-5 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[46px] cursor-pointer border border-[#E4E4E7] px-5 text-xs font-medium text-[#111113] hover:border-[#111113]"
              >
                Discard Changes
              </button>
            )}
            <button
              type="submit"
              disabled={saving || uploading}
              className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 bg-[#C81E51] px-6 text-sm font-medium text-white transition-colors hover:bg-[#A91642] disabled:opacity-50 sm:w-auto"
            >
              {editingId ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {saving
                  ? editingId
                    ? 'Saving…'
                    : 'Publishing…'
                  : editingId
                  ? 'Save Item Permanently'
                  : 'Publish Item Permanently'}
              </span>
            </button>
          </div>
        </form>

        {/* Right: Live Storefront Card Preview */}
        <div className="lg:col-span-4">
          <div className="sticky top-24 border border-[#E4E4E7] bg-white p-5">
            <div className="flex items-center justify-between text-xs text-[#5C5C66]">
              <span className="font-medium">Live Catalog Preview</span>
              <span className="font-mono text-[10.5px]">{previewProduct.sku}</span>
            </div>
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
            <div className="mt-3 flex items-center justify-between border-t border-[#E4E4E7] pt-3 font-mono text-[11px] text-[#5C5C66]">
              <span>Sizes: {SIZES.filter((s) => stock[s] > 0).join(' · ') || 'None'}</span>
              <span>{previewProduct.rating.toFixed(1)} ★</span>
            </div>
          </div>
        </div>
      </div>

      {/* Manage Full Store Catalog */}
      <div className="mt-12 border-t border-[#E4E4E7] pt-10">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <h3 className="font-editorial text-2xl font-bold tracking-[-0.025em] text-[#111113]">
              Manage Catalog Items
            </h3>
            <p className="mt-1 text-sm text-[#5C5C66]">
              Edit settings or permanently remove any item from the storefront. Changes persist across restarts and deployments.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-1 bg-[#F3F3F5] p-1 text-xs">
              {(
                [
                  { id: 'all', label: `All (${products.length})` },
                  { id: 'custom', label: `Custom (${customCount})` },
                  { id: 'default', label: `Default (${defaultCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInventoryFilter(tab.id)}
                  className={`min-h-[32px] cursor-pointer px-3 py-1 font-medium transition-colors whitespace-nowrap ${
                    inventoryFilter === tab.id
                      ? 'bg-white text-[#111113] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[#5C5C66] hover:text-[#111113]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-56">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#5C5C66]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={inventoryQuery}
                onChange={(e) => setInventoryQuery(e.target.value)}
                placeholder="Search title, brand, SKU…"
                aria-label="Search inventory"
                className="h-10 w-full border border-[#E4E4E7] bg-white pr-3 pl-8 text-xs focus:border-[#111113] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filteredInventory.length === 0 ? (
          <div className="mt-6 border border-[#E4E4E7] bg-white px-6 py-12 text-center text-sm text-[#5C5C66]">
            No items match that filter.
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filteredInventory.map((item) => {
              const totalStock = SIZES.reduce((sum, sz) => sum + item.stock[sz], 0);
              const confirming = confirmDeleteId === item.id;
              const isEditing = editingId === item.id;

              return (
                <article
                  key={item.id}
                  className={`flex flex-col justify-between border bg-white p-3.5 transition-colors ${
                    isEditing ? 'border-[#C81E51]' : 'border-[#E4E4E7]'
                  }`}
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => onInspectProduct(item)}
                      className="block w-full cursor-pointer overflow-hidden bg-[#F3F3F5]"
                    >
                      <GarmentVisual product={item} className="aspect-[3/4] w-full" />
                    </button>
                    <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-[#5C5C66]">
                      <span className="truncate">
                        {item.brand} · {item.category}
                      </span>
                      <span className="font-mono text-[10px] shrink-0">
                        {item.isCustom ? 'Custom' : 'Default'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-sm font-semibold leading-snug text-[#111113]">
                      {item.title}
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-xs text-[#111113] tabular-nums">
                      <span>{formatINR(item.price)}</span>
                      <span className="text-[10.5px] text-[#5C5C66]">{totalStock} in stock</span>
                    </div>
                  </div>

                  <div className="mt-3 border-t border-[#E4E4E7] pt-3">
                    {confirming ? (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#C81E51]">Remove item?</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="cursor-pointer text-[#5C5C66] hover:text-[#111113]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={() => void handleConfirmDelete(item)}
                            className="cursor-pointer bg-[#C81E51] px-2.5 py-1 font-medium text-white hover:bg-[#A91642] disabled:opacity-50"
                          >
                            {deletingId === item.id ? 'Removing…' : 'Confirm'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => startEditProduct(item)}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#C81E51] hover:underline"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onInspectProduct(item)}
                            className="cursor-pointer text-xs font-medium text-[#111113] hover:text-[#C81E51]"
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
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center text-[#5C5C66] hover:text-[#C81E51]"
                          title={`Remove ${item.title}`}
                          aria-label={`Remove ${item.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
