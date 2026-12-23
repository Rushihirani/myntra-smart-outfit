import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  Category,
  FitType,
  GarmentKind,
  Occasion,
  Product,
  SizeCode,
} from '../types.ts';
import {
  db,
  handleFirestoreError,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
} from './firebase.ts';
import type { CompressedImage } from './imageCompress.ts';

// Mirrored verbatim from firebase-blueprint.json & firestore.rules
export const PRODUCT_LIMITS = {
  idMin: 3,
  idMax: 64,
  skuMin: 2,
  skuMax: 28,
  titleMin: 3,
  titleMax: 90,
  brandMin: 2,
  brandMax: 50,
  priceMin: 99,
  priceMax: 500000,
  fabricMax: 80,
  colorNameMax: 40,
  imageUrlMax: 500,
  descriptionMax: 400,
  careNoteMax: 160,
  stockMax: 999,
  reviewCountMax: 100000,
  imageDataUrlMax: 350000,
} as const;

export const PRODUCT_PATTERNS = {
  productId: /^[a-zA-Z0-9_\-]+$/,
  sku: /^[A-Z0-9_\-]+$/,
  hex: /^#[0-9a-fA-F]{6}$/,
  httpsUrl: /^https:\/\/[^\s]+$/,
  assetUrl: /^\/src\/assets\/[A-Za-z0-9/_\-.]+$/,
  imageDataUrl: /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/,
} as const;

const IMAGE_CACHE_KEY = 'myntra_product_img_cache_v1';
const memoryImageCache = new Map<string, string>();
let localCacheLoaded = false;

function loadImageCache(): void {
  if (localCacheLoaded) return;
  localCacheLoaded = true;
  try {
    const raw = window.localStorage.getItem(IMAGE_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && PRODUCT_PATTERNS.imageDataUrl.test(v)) {
        memoryImageCache.set(k, v);
      }
    }
  } catch {
    // Ignore storage read errors
  }
}

function persistImageCache(): void {
  try {
    const entries = [...memoryImageCache.entries()].slice(-12);
    const obj: Record<string, string> = {};
    for (const [k, v] of entries) obj[k] = v;
    window.localStorage.setItem(IMAGE_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota errors on localStorage cache
  }
}

export function setCachedProductImage(productId: string, dataUrl: string): void {
  loadImageCache();
  memoryImageCache.set(productId, dataUrl);
  persistImageCache();
}

export function removeCachedProductImage(productId: string): void {
  loadImageCache();
  memoryImageCache.delete(productId);
  persistImageCache();
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email === PRIMARY_ADMIN_EMAIL) return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    // Non-admins get permission denied or missing doc; treat safely as non-admin
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission')) return false;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface RemoteCatalogSnapshot {
  products: Product[];
  deletedIds: Set<string>;
}

function docToProduct(id: string, data: Record<string, unknown>, resolvedImageUrl?: string): Product {
  const stockRaw = (data.stock ?? {}) as Partial<Record<SizeCode, unknown>>;
  const rawImg = typeof data.imageUrl === 'string' ? data.imageUrl : '';
  const hasUploadedImage = Boolean(data.hasUploadedImage);

  return {
    id,
    sku: typeof data.sku === 'string' ? data.sku : id.toUpperCase().slice(0, 16),
    title: typeof data.title === 'string' ? data.title : 'Untitled Item',
    brand: typeof data.brand === 'string' ? data.brand : 'Myntra Atelier',
    category: (data.category as Category) || 'Top',
    occasion: (data.occasion as Occasion) || 'Casual',
    price: Number(data.price) || 999,
    mrp: Number(data.mrp) || Number(data.price) || 999,
    fabric: typeof data.fabric === 'string' ? data.fabric : 'Cotton Blend',
    colorName: typeof data.colorName === 'string' ? data.colorName : 'Signature Tone',
    colorHex: typeof data.colorHex === 'string' ? data.colorHex : '#1C1C20',
    accentHex: typeof data.accentHex === 'string' ? data.accentHex : '#3A3A44',
    fitType: (data.fitType as FitType) || 'True to Size',
    garmentKind: (data.garmentKind as GarmentKind) || 'tshirt',
    imageUrl: hasUploadedImage ? resolvedImageUrl || rawImg || undefined : rawImg || undefined,
    hasUploadedImage,
    stock: {
      S: Math.max(0, Math.round(Number(stockRaw.S) || 0)),
      M: Math.max(0, Math.round(Number(stockRaw.M) || 0)),
      L: Math.max(0, Math.round(Number(stockRaw.L) || 0)),
      XL: Math.max(0, Math.round(Number(stockRaw.XL) || 0)),
    },
    rating: Number(data.rating) || 4.7,
    reviewCount: Math.max(0, Math.round(Number(data.reviewCount) || 0)),
    description: typeof data.description === 'string' ? data.description : '',
    careNote: typeof data.careNote === 'string' ? data.careNote : '',
    isCustom: Boolean(data.isCustom),
    createdAt:
      typeof data.createdAt === 'string'
        ? data.createdAt
        : data.createdAt &&
          typeof (data.createdAt as { toDate?: () => Date }).toDate === 'function'
        ? (data.createdAt as { toDate: () => Date }).toDate().toISOString()
        : undefined,
  };
}

export async function fetchProductImage(productId: string): Promise<string | undefined> {
  loadImageCache();
  const cached = memoryImageCache.get(productId);
  if (cached) return cached;

  const path = `productImages/${productId}`;
  try {
    const snap = await getDoc(doc(db, 'productImages', productId));
    if (!snap.exists()) return undefined;
    const dataUrl = snap.data().dataUrl;
    if (typeof dataUrl === 'string' && PRODUCT_PATTERNS.imageDataUrl.test(dataUrl)) {
      setCachedProductImage(productId, dataUrl);
      return dataUrl;
    }
    return undefined;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchRemoteCatalogState(): Promise<RemoteCatalogSnapshot> {
  loadImageCache();
  const products: Product[] = [];
  const deletedIds = new Set<string>();

  try {
    const pq = query(
      collection(db, 'products'),
      where('price', '>=', 0),
      limit(200)
    );
    const dq = query(
      collection(db, 'catalogDeletions'),
      where('productId', '>=', ''),
      limit(200)
    );

    const [pSnap, dSnap] = await Promise.all([getDocs(pq), getDocs(dq)]);

    for (const d of dSnap.docs) {
      deletedIds.add(d.id);
    }

    const imageFetches: Array<Promise<void>> = [];
    for (const d of pSnap.docs) {
      const raw = d.data() as Record<string, unknown>;
      const product = docToProduct(d.id, raw, memoryImageCache.get(d.id));
      products.push(product);
      if (product.hasUploadedImage && !product.imageUrl) {
        imageFetches.push(
          fetchProductImage(d.id)
            .then((url) => {
              if (url) product.imageUrl = url;
            })
            .catch(() => {})
        );
      }
    }

    if (imageFetches.length > 0) {
      await Promise.all(imageFetches);
    }

    return { products, deletedIds };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export interface ProductSaveInput {
  id?: string;
  sku?: string;
  title: string;
  brand: string;
  category: Category;
  occasion: Occasion;
  fitType: FitType;
  garmentKind: GarmentKind;
  price: number;
  mrp: number;
  fabric: string;
  colorName: string;
  colorHex: string;
  accentHex: string;
  imageUrl?: string;
  uploadedImage?: CompressedImage | null;
  removeUploadedImage?: boolean;
  existingHasUploadedImage?: boolean;
  stock: Record<SizeCode, number>;
  rating: number;
  reviewCount: number;
  description: string;
  careNote: string;
  isCustom: boolean;
}

function generateProductId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `prod-custom-${hex}`;
}

function sanitizeSku(raw: string | undefined, category: Category): string {
  const cleaned = (raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_\-]/g, '')
    .slice(0, PRODUCT_LIMITS.skuMax);
  if (cleaned.length >= PRODUCT_LIMITS.skuMin) return cleaned;
  const code = category.slice(0, 3).toUpperCase();
  const num = Math.floor(500 + Math.random() * 499);
  return `MYN-${code}-${num}`;
}

function sanitizeStoredImageUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().slice(0, PRODUCT_LIMITS.imageUrlMax);
  if (!trimmed) return '';
  if (
    PRODUCT_PATTERNS.httpsUrl.test(trimmed) ||
    (PRODUCT_PATTERNS.assetUrl.test(trimmed) && !trimmed.includes('..'))
  ) {
    return trimmed;
  }
  return '';
}

export async function saveProductToFirestore(
  user: User,
  input: ProductSaveInput
): Promise<Product> {
  const productId = (input.id?.trim() || generateProductId()).slice(0, PRODUCT_LIMITS.idMax);
  if (!PRODUCT_PATTERNS.productId.test(productId) || productId.length < PRODUCT_LIMITS.idMin) {
    throw new Error('Invalid product ID format.');
  }

  const title = input.title.trim().slice(0, PRODUCT_LIMITS.titleMax);
  if (title.length < PRODUCT_LIMITS.titleMin) {
    throw new Error('Item title must be at least 3 characters.');
  }

  const brand = input.brand.trim().slice(0, PRODUCT_LIMITS.brandMax);
  if (brand.length < PRODUCT_LIMITS.brandMin) {
    throw new Error('Brand name must be at least 2 characters.');
  }

  const price = Math.round(Number(input.price));
  if (Number.isNaN(price) || price < PRODUCT_LIMITS.priceMin || price > PRODUCT_LIMITS.priceMax) {
    throw new Error('Selling price must be between ₹99 and ₹5,00,000.');
  }

  const rawMrp = Math.round(Number(input.mrp));
  const mrp = !Number.isNaN(rawMrp) && rawMrp >= price ? Math.min(PRODUCT_LIMITS.priceMax, rawMrp) : price;

  const stock: Record<SizeCode, number> = {
    S: Math.max(0, Math.min(PRODUCT_LIMITS.stockMax, Math.round(Number(input.stock.S) || 0))),
    M: Math.max(0, Math.min(PRODUCT_LIMITS.stockMax, Math.round(Number(input.stock.M) || 0))),
    L: Math.max(0, Math.min(PRODUCT_LIMITS.stockMax, Math.round(Number(input.stock.L) || 0))),
    XL: Math.max(0, Math.min(PRODUCT_LIMITS.stockMax, Math.round(Number(input.stock.XL) || 0))),
  };
  if (stock.S + stock.M + stock.L + stock.XL <= 0) {
    throw new Error('Add stock for at least one size (S, M, L, or XL).');
  }

  const colorHex = PRODUCT_PATTERNS.hex.test(input.colorHex) ? input.colorHex : '#1C1C20';
  const accentHex = PRODUCT_PATTERNS.hex.test(input.accentHex) ? input.accentHex : '#3A3A44';
  const fabric = (input.fabric.trim() || 'Cotton Blend').slice(0, PRODUCT_LIMITS.fabricMax);
  const colorName = (input.colorName.trim() || 'Signature Tone').slice(0, PRODUCT_LIMITS.colorNameMax);
  const description = (
    input.description.trim() ||
    'Custom curated addition published permanently via Myntra Atelier Admin Studio.'
  ).slice(0, PRODUCT_LIMITS.descriptionMax);
  const careNote = (
    input.careNote.trim() || 'Refer to garment care label before washing.'
  ).slice(0, PRODUCT_LIMITS.careNoteMax);
  const rating = Math.max(1, Math.min(5, Math.round((Number(input.rating) || 4.7) * 10) / 10));
  const reviewCount = Math.max(
    0,
    Math.min(PRODUCT_LIMITS.reviewCountMax, Math.round(Number(input.reviewCount) || 0))
  );
  const sku = sanitizeSku(input.sku, input.category);

  const hasNewUpload = Boolean(input.uploadedImage);
  const clearUpload = Boolean(input.removeUploadedImage);
  const hasUploadedImage = hasNewUpload
    ? true
    : clearUpload
    ? false
    : Boolean(input.existingHasUploadedImage && !input.imageUrl);

  const storedImageUrl = hasNewUpload ? '' : sanitizeStoredImageUrl(input.imageUrl);

  const productRef = doc(db, 'products', productId);
  const imageRef = doc(db, 'productImages', productId);
  const deletionRef = doc(db, 'catalogDeletions', productId);

  const baseFields = {
    sku,
    title,
    brand,
    category: input.category,
    occasion: input.occasion,
    fitType: input.fitType,
    garmentKind: input.garmentKind,
    price,
    mrp,
    fabric,
    colorName,
    colorHex,
    accentHex,
    imageUrl: storedImageUrl,
    hasUploadedImage,
    stock,
    rating,
    reviewCount,
    description,
    careNote,
    isCustom: Boolean(input.isCustom),
  };

  try {
    const existingSnap = await getDoc(productRef);
    const batch = writeBatch(db);

    if (existingSnap.exists()) {
      batch.update(productRef, {
        ...baseFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(productRef, {
        id: productId,
        ...baseFields,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (hasNewUpload && input.uploadedImage) {
      if (
        input.uploadedImage.dataUrl.length > PRODUCT_LIMITS.imageDataUrlMax ||
        !PRODUCT_PATTERNS.imageDataUrl.test(input.uploadedImage.dataUrl)
      ) {
        throw new Error('Compressed image does not meet storage limits.');
      }
      const existingImg = await getDoc(imageRef);
      if (existingImg.exists()) {
        batch.update(imageRef, {
          dataUrl: input.uploadedImage.dataUrl,
          mimeType: input.uploadedImage.mimeType,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(imageRef, {
          productId,
          dataUrl: input.uploadedImage.dataUrl,
          mimeType: input.uploadedImage.mimeType,
          uploadedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (clearUpload || (!hasUploadedImage && storedImageUrl)) {
      batch.delete(imageRef);
    }

    // Clear any deletion tombstone for this ID
    batch.delete(deletionRef);

    await batch.commit();

    let displayImageUrl: string | undefined = storedImageUrl || undefined;
    if (hasNewUpload && input.uploadedImage) {
      setCachedProductImage(productId, input.uploadedImage.dataUrl);
      displayImageUrl = input.uploadedImage.dataUrl;
    } else if (clearUpload || (!hasUploadedImage && storedImageUrl)) {
      removeCachedProductImage(productId);
    } else if (hasUploadedImage) {
      displayImageUrl = memoryImageCache.get(productId) || (await fetchProductImage(productId));
    }

    return {
      id: productId,
      ...baseFields,
      imageUrl: displayImageUrl,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${productId}`);
  }
}

export async function deleteProductFromFirestore(user: User, product: Product): Promise<void> {
  const productId = product.id;
  if (!PRODUCT_PATTERNS.productId.test(productId)) {
    throw new Error('Invalid product ID.');
  }

  const productRef = doc(db, 'products', productId);
  const imageRef = doc(db, 'productImages', productId);
  const deletionRef = doc(db, 'catalogDeletions', productId);

  try {
    const batch = writeBatch(db);
    batch.delete(productRef);
    batch.delete(imageRef);
    if (!product.isCustom) {
      batch.set(deletionRef, {
        productId,
        deletedByUid: user.uid,
        deletedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    removeCachedProductImage(productId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function removeCatalogDeletionIfExists(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'catalogDeletions', productId));
  } catch {
    // Ignore optional cleanup
  }
}

export function mergeCatalogProducts(
  baseProducts: Product[],
  remoteProducts: Product[],
  deletedIds: Set<string>
): Product[] {
  const remoteById = new Map(remoteProducts.map((p) => [p.id, p]));
  const baseIds = new Set(baseProducts.map((p) => p.id));

  const mergedBase: Product[] = [];
  for (const bp of baseProducts) {
    if (deletedIds.has(bp.id)) continue;
    const override = remoteById.get(bp.id);
    mergedBase.push(override ? { ...bp, ...override, isCustom: bp.isCustom } : bp);
  }

  const customAdditions = remoteProducts
    .filter((rp) => !baseIds.has(rp.id) && !deletedIds.has(rp.id))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));

  return [...customAdditions, ...mergedBase];
}
