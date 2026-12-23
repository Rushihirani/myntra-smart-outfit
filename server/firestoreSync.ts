import fs from 'fs';
import path from 'path';
import type {
  Category,
  FitType,
  GarmentKind,
  Occasion,
  Product,
  SizeCode,
} from '../src/types.ts';
import { SEED_PRODUCTS } from './seed.ts';
import { getStore, saveStore } from './store.ts';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  mapValue?: {
    fields?: Record<string, FirestoreRestValue>;
  };
}

interface FirestoreRestDoc {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}

const VALID_CATEGORIES = new Set<Category>(['Top', 'Bottom', 'Footwear', 'Accessory']);
const VALID_OCCASIONS = new Set<Occasion>(['Casual', 'Ethnic', 'Party', 'Office']);
const VALID_FIT_TYPES = new Set<FitType>(['Runs Small', 'True to Size', 'Runs Large']);
const VALID_GARMENT_KINDS = new Set<GarmentKind>([
  'overshirt', 'kurta', 'blazer', 'shirt', 'knit', 'tshirt',
  'trouser', 'denim', 'churidar', 'skirt',
  'loafer', 'sneaker', 'jutti',
  'watch', 'belt', 'tote',
]);

let cachedConfig: FirebaseAppletConfig | null = null;
let syncInFlight: Promise<boolean> | null = null;

function readFirebaseConfig(): FirebaseAppletConfig | null {
  if (cachedConfig) return cachedConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as Partial<FirebaseAppletConfig>;
    if (!raw.projectId || !raw.firestoreDatabaseId) return null;
    cachedConfig = {
      projectId: raw.projectId,
      firestoreDatabaseId: raw.firestoreDatabaseId,
    };
    return cachedConfig;
  } catch {
    return null;
  }
}

function getString(fields: Record<string, FirestoreRestValue>, key: string): string {
  const v = fields[key]?.stringValue;
  return typeof v === 'string' ? v : '';
}

function getNumber(fields: Record<string, FirestoreRestValue>, key: string): number {
  const entry = fields[key];
  if (!entry) return 0;
  if (typeof entry.doubleValue === 'number') return entry.doubleValue;
  if (typeof entry.integerValue === 'string') return Number(entry.integerValue) || 0;
  return 0;
}

function getBool(fields: Record<string, FirestoreRestValue>, key: string): boolean {
  return Boolean(fields[key]?.booleanValue);
}

function getTimestamp(fields: Record<string, FirestoreRestValue>, key: string): string | undefined {
  const t = fields[key]?.timestampValue;
  return typeof t === 'string' ? t : undefined;
}

function parseFirestoreProduct(doc: FirestoreRestDoc): Product | null {
  const fields = doc.fields;
  if (!fields || !doc.name) return null;
  const segments = doc.name.split('/');
  const id = getString(fields, 'id') || segments[segments.length - 1] || '';
  if (!id || !/^[a-zA-Z0-9_\-]{3,64}$/.test(id)) return null;

  const categoryRaw = getString(fields, 'category') as Category;
  const occasionRaw = getString(fields, 'occasion') as Occasion;
  const fitTypeRaw = getString(fields, 'fitType') as FitType;
  const kindRaw = getString(fields, 'garmentKind') as GarmentKind;

  if (!VALID_CATEGORIES.has(categoryRaw) || !VALID_OCCASIONS.has(occasionRaw)) {
    return null;
  }

  const stockFields = fields.stock?.mapValue?.fields ?? {};
  const stock: Record<SizeCode, number> = {
    S: Math.max(0, Math.min(999, Math.round(getNumber(stockFields, 'S')))),
    M: Math.max(0, Math.min(999, Math.round(getNumber(stockFields, 'M')))),
    L: Math.max(0, Math.min(999, Math.round(getNumber(stockFields, 'L')))),
    XL: Math.max(0, Math.min(999, Math.round(getNumber(stockFields, 'XL')))),
  };

  const price = Math.max(99, Math.min(500000, Math.round(getNumber(fields, 'price'))));
  const rawMrp = Math.round(getNumber(fields, 'mrp'));
  const mrp = rawMrp >= price ? Math.min(500000, rawMrp) : price;
  const rawImageUrl = getString(fields, 'imageUrl');
  const safeUrl =
    rawImageUrl.startsWith('https://') ||
    (rawImageUrl.startsWith('/src/assets/') && !rawImageUrl.includes('..'))
      ? rawImageUrl
      : undefined;

  return {
    id,
    sku: getString(fields, 'sku') || id.toUpperCase().slice(0, 16),
    title: getString(fields, 'title').slice(0, 90),
    brand: getString(fields, 'brand').slice(0, 50),
    category: categoryRaw,
    occasion: occasionRaw,
    price,
    mrp,
    fabric: getString(fields, 'fabric').slice(0, 80) || 'Cotton Blend',
    colorName: getString(fields, 'colorName').slice(0, 40) || 'Signature Tone',
    colorHex: /^#[0-9a-fA-F]{6}$/.test(getString(fields, 'colorHex'))
      ? getString(fields, 'colorHex')
      : '#1C1C20',
    accentHex: /^#[0-9a-fA-F]{6}$/.test(getString(fields, 'accentHex'))
      ? getString(fields, 'accentHex')
      : '#3A3A44',
    fitType: VALID_FIT_TYPES.has(fitTypeRaw) ? fitTypeRaw : 'True to Size',
    garmentKind: VALID_GARMENT_KINDS.has(kindRaw) ? kindRaw : 'tshirt',
    imageUrl: safeUrl,
    hasUploadedImage: getBool(fields, 'hasUploadedImage'),
    stock,
    rating: Math.max(1, Math.min(5, getNumber(fields, 'rating') || 4.7)),
    reviewCount: Math.max(0, Math.min(100000, Math.round(getNumber(fields, 'reviewCount')))),
    description: getString(fields, 'description').slice(0, 400),
    careNote: getString(fields, 'careNote').slice(0, 160),
    isCustom: getBool(fields, 'isCustom'),
    createdAt: getTimestamp(fields, 'createdAt'),
  };
}

async function runStructuredQuery(
  config: FirebaseAppletConfig,
  collectionId: string,
  fieldPath: string,
  op: 'GREATER_THAN_OR_EQUAL',
  value: { integerValue: string } | { stringValue: string }
): Promise<FirestoreRestDoc[]> {
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    config.projectId
  )}/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents:runQuery`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op,
            value,
          },
        },
        limit: 200,
      },
    }),
  });

  if (!res.ok) {
    return [];
  }

  const rows = (await res.json()) as Array<{ document?: FirestoreRestDoc }>;
  return rows.map((r) => r.document).filter((d): d is FirestoreRestDoc => Boolean(d));
}

export async function syncCatalogFromFirestore(): Promise<boolean> {
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const config = readFirebaseConfig();
    if (!config) return false;

    try {
      const [productDocs, deletionDocs] = await Promise.all([
        runStructuredQuery(config, 'products', 'price', 'GREATER_THAN_OR_EQUAL', {
          integerValue: '0',
        }),
        runStructuredQuery(config, 'catalogDeletions', 'productId', 'GREATER_THAN_OR_EQUAL', {
          stringValue: '',
        }),
      ]);

      const deletedIds = new Set<string>();
      for (const d of deletionDocs) {
        const pid = d.fields ? getString(d.fields, 'productId') : '';
        if (pid) deletedIds.add(pid);
      }

      const remoteProducts = productDocs
        .map(parseFirestoreProduct)
        .filter((p): p is Product => p !== null);

      const store = getStore();
      const remoteById = new Map(remoteProducts.map((p) => [p.id, p]));
      const seedById = new Map(SEED_PRODUCTS.map((p) => [p.id, p]));

      // Start from seeded catalog (keeping any non-custom local edits only if not overridden)
      const nextSeeded: Product[] = [];
      for (const sp of SEED_PRODUCTS) {
        if (deletedIds.has(sp.id)) continue;
        const override = remoteById.get(sp.id);
        if (override) {
          nextSeeded.push({ ...sp, ...override, isCustom: false });
        } else {
          const existingLocal = store.products.find((p) => p.id === sp.id);
          nextSeeded.push(existingLocal ? existingLocal : structuredClone(sp));
        }
      }

      const customFromFirestore = remoteProducts
        .filter((rp) => !seedById.has(rp.id) && !deletedIds.has(rp.id))
        .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));

      // Also keep any local custom items not yet deleted if Firestore had none for them?
      // No — Firestore is the authoritative permanent store for custom items once synced.
      const nextProducts = [...customFromFirestore, ...nextSeeded];

      // Clean up cart/wishlist/recentlyViewed/outfit references to deleted items
      const validIds = new Set(nextProducts.map((p) => p.id));
      store.products = nextProducts;
      store.cart = store.cart.filter((item) => validIds.has(item.productId));
      store.wishlist = store.wishlist.filter((id) => validIds.has(id));
      store.recentlyViewed = store.recentlyViewed.filter((id) => validIds.has(id));
      for (const outfit of store.outfits) {
        if (outfit.topId && !validIds.has(outfit.topId)) outfit.topId = null;
        if (outfit.bottomId && !validIds.has(outfit.bottomId)) outfit.bottomId = null;
        if (outfit.footwearId && !validIds.has(outfit.footwearId)) outfit.footwearId = null;
        if (outfit.accessoryId && !validIds.has(outfit.accessoryId)) outfit.accessoryId = null;
      }

      saveStore(store);
      return true;
    } catch (err) {
      console.error('Firestore catalog sync skipped:', err instanceof Error ? err.message : err);
      return false;
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}
