import fs from 'fs';
import path from 'path';
import type {
  CartItem,
  Category,
  FitFeedback,
  Order,
  Outfit,
  PopulatedOutfit,
  Product,
  StoreInsights,
  UserProfile,
} from '../src/types.ts';
import {
  SEED_FEEDBACK,
  SEED_ORDERS,
  SEED_OUTFITS,
  SEED_PRODUCTS,
  SEED_PROFILE,
} from './seed.ts';

export interface AdminCredential {
  salt: string;
  hash: string;
  claimedAt: string;
}

export interface DatabaseState {
  profile: UserProfile;
  products: Product[];
  outfits: Outfit[];
  cart: CartItem[];
  orders: Order[];
  feedback: FitFeedback[];
  orderSequence: number;
  adminCredential?: AdminCredential | null;
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const TEMP_PATH = path.resolve(DATA_DIR, 'store.json.tmp');

export function resolveSafeUploadPath(filename: string): string {
  const normalized = path.resolve(UPLOADS_DIR, filename);
  if (!normalized.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Resolved upload path escaped uploads directory');
  }
  return normalized;
}

function assertInsideDataDir(targetPath: string): void {
  const normalized = path.resolve(targetPath);
  if (!normalized.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Resolved storage path escaped data directory');
  }
}

function createInitialState(): DatabaseState {
  return {
    profile: structuredClone(SEED_PROFILE),
    products: structuredClone(SEED_PRODUCTS),
    outfits: structuredClone(SEED_OUTFITS),
    cart: [],
    orders: structuredClone(SEED_ORDERS),
    feedback: structuredClone(SEED_FEEDBACK),
    orderSequence: 1042,
    adminCredential: null,
  };
}

let cachedState: DatabaseState | null = null;

export function getStore(): DatabaseState {
  if (cachedState) {
    return cachedState;
  }

  assertInsideDataDir(STORE_PATH);
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.outfits)) {
        cachedState = parsed;
        return cachedState;
      }
    } catch {
      // Fall back to fresh seed if file is corrupt
    }
  }

  cachedState = createInitialState();
  saveStore(cachedState);
  return cachedState;
}

export function saveStore(state: DatabaseState): void {
  assertInsideDataDir(STORE_PATH);
  assertInsideDataDir(TEMP_PATH);
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const serialized = JSON.stringify(state, null, 2);
  fs.writeFileSync(TEMP_PATH, serialized, 'utf-8');
  fs.renameSync(TEMP_PATH, STORE_PATH);
  cachedState = state;
}

export function populateOutfit(outfit: Outfit, products: Product[]): PopulatedOutfit {
  const byId = new Map(products.map((p) => [p.id, p]));
  const top = outfit.topId ? byId.get(outfit.topId) ?? null : null;
  const bottom = outfit.bottomId ? byId.get(outfit.bottomId) ?? null : null;
  const footwear = outfit.footwearId ? byId.get(outfit.footwearId) ?? null : null;
  const accessory = outfit.accessoryId ? byId.get(outfit.accessoryId) ?? null : null;
  const computedTotal =
    (top?.price ?? 0) +
    (bottom?.price ?? 0) +
    (footwear?.price ?? 0) +
    (accessory?.price ?? 0);

  return {
    ...outfit,
    totalPrice: computedTotal,
    items: { top, bottom, footwear, accessory },
  };
}

export function buildInsights(state: DatabaseState): StoreInsights {
  const totalFeedbackCount = state.feedback.length;
  const justRightTotal = state.feedback.filter((f) => f.fitRating === 'Just Right').length;
  const returnIntentTotal = state.feedback.filter(
    (f) => f.returnReason && f.returnReason !== 'No issue — keeping item'
  ).length;

  const justRightRatePct =
    totalFeedbackCount > 0 ? Math.round((justRightTotal / totalFeedbackCount) * 100) : 0;
  const returnIntentRatePct =
    totalFeedbackCount > 0 ? Math.round((returnIntentTotal / totalFeedbackCount) * 100) : 0;
  const totalOutfitSaves = state.outfits.reduce((sum, o) => sum + o.savesCount, 0);

  const mostSavedOutfits = [...state.outfits]
    .sort((a, b) => b.savesCount - a.savesCount)
    .slice(0, 5)
    .map((o) => {
      const pop = populateOutfit(o, state.products);
      const itemCount = [
        pop.items.top,
        pop.items.bottom,
        pop.items.footwear,
        pop.items.accessory,
      ].filter(Boolean).length;
      return {
        id: pop.id,
        shareSlug: pop.shareSlug,
        name: pop.name,
        occasion: pop.occasion,
        totalPrice: pop.totalPrice,
        savesCount: pop.savesCount,
        itemCount,
      };
    });

  // Aggregate sizing issues per product
  const productById = new Map(state.products.map((p) => [p.id, p]));
  const issueMap = new Map<
    string,
    { tight: number; loose: number; justRight: number }
  >();

  for (const fb of state.feedback) {
    const entry = issueMap.get(fb.productId) ?? { tight: 0, loose: 0, justRight: 0 };
    if (fb.fitRating === 'Too Tight') entry.tight += 1;
    else if (fb.fitRating === 'Too Loose') entry.loose += 1;
    else entry.justRight += 1;
    issueMap.set(fb.productId, entry);
  }

  const topSizingIssues = [...issueMap.entries()]
    .map(([productId, counts]) => {
      const product = productById.get(productId);
      if (!product) return null;
      const totalReports = counts.tight + counts.loose + counts.justRight;
      let dominantIssue: 'Too Tight' | 'Too Loose' | 'Balanced' = 'Balanced';
      if (counts.tight > counts.loose && counts.tight >= counts.justRight) {
        dominantIssue = 'Too Tight';
      } else if (counts.loose > counts.tight && counts.loose >= counts.justRight) {
        dominantIssue = 'Too Loose';
      } else if (counts.tight > 0 && counts.tight >= counts.loose) {
        dominantIssue = 'Too Tight';
      } else if (counts.loose > 0) {
        dominantIssue = 'Too Loose';
      }
      return {
        productId,
        title: product.title,
        brand: product.brand,
        category: product.category,
        fitType: product.fitType,
        tightCount: counts.tight,
        looseCount: counts.loose,
        justRightCount: counts.justRight,
        totalReports,
        dominantIssue,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => (b.tightCount + b.looseCount) - (a.tightCount + a.looseCount))
    .slice(0, 6);

  // Return reason breakdown (excluding keeping item)
  const reasonMap = new Map<string, number>();
  for (const fb of state.feedback) {
    if (fb.returnReason && fb.returnReason !== 'No issue — keeping item') {
      reasonMap.set(fb.returnReason, (reasonMap.get(fb.returnReason) ?? 0) + 1);
    }
  }
  const returnReasons = [...reasonMap.entries()]
    .map(([reason, count]) => ({
      reason,
      count,
      pct: returnIntentTotal > 0 ? Math.round((count / returnIntentTotal) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const categories: Category[] = ['Top', 'Bottom', 'Footwear', 'Accessory'];
  const categoryFitRates = categories.map((category) => {
    const matching = state.feedback.filter((f) => f.category === category);
    const right = matching.filter((f) => f.fitRating === 'Just Right').length;
    return {
      category,
      justRightPct: matching.length > 0 ? Math.round((right / matching.length) * 100) : 0,
      reports: matching.length,
    };
  });

  return {
    summary: {
      totalOrders: state.orders.length,
      totalFeedbackCount,
      justRightRatePct,
      returnIntentRatePct,
      totalOutfitSaves,
    },
    mostSavedOutfits,
    topSizingIssues,
    returnReasons,
    categoryFitRates,
  };
}
