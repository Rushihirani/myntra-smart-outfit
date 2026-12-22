import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import type {
  CartResponse,
  Category,
  FitRating,
  FitType,
  GarmentKind,
  Occasion,
  Order,
  OrderItem,
  Outfit,
  PreferredFit,
  Product,
  SizeCode,
} from './src/types.ts';
import { calculateSizeRecommendation } from './server/sizeEngine.ts';
import {
  buildInsights,
  getStore,
  populateOutfit,
  resolveSafeUploadPath,
  saveStore,
  UPLOADS_DIR,
} from './server/store.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const FREE_SHIPPING_THRESHOLD = 1999;
const FLAT_SHIPPING_FEE = 149;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

const VALID_CATEGORIES = new Set<Category>(['Top', 'Bottom', 'Footwear', 'Accessory']);
const VALID_OCCASIONS = new Set<Occasion>(['Casual', 'Ethnic', 'Party', 'Office']);
const VALID_SIZES = new Set<SizeCode>(['S', 'M', 'L', 'XL']);
const VALID_FITS = new Set<PreferredFit>(['Slim', 'Regular', 'Relaxed']);
const VALID_FIT_TYPES = new Set<FitType>(['Runs Small', 'True to Size', 'Runs Large']);
const VALID_RATINGS = new Set<FitRating>(['Too Tight', 'Just Right', 'Too Loose']);
const VALID_PAYMENTS = new Set<'COD' | 'UPI' | 'Card'>(['COD', 'UPI', 'Card']);
const VALID_GARMENT_KINDS = new Set<GarmentKind>([
  'overshirt',
  'kurta',
  'blazer',
  'shirt',
  'knit',
  'tshirt',
  'trouser',
  'denim',
  'churidar',
  'skirt',
  'loafer',
  'sneaker',
  'jutti',
  'watch',
  'belt',
  'tote',
]);

// In-memory admin sessions & simple login throttle
const adminSessions = new Map<string, number>();
const failedLoginAttempts = new Map<string, { count: number; resetAt: number }>();

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function hashPasscode(passcode: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passcode, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash };
}

function timingSafeMatchString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) {
    // Compare against dummy to avoid leaking length quickly
    const dummy = Buffer.alloc(bufA.length);
    crypto.timingSafeEqual(bufA, dummy);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function createAdminSession(): string {
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return '';
  }
  return header.slice(7).trim();
}

function isValidAdminSession(req: Request): boolean {
  const token = extractBearerToken(req);
  if (!token) return false;
  const expiresAt = adminSessions.get(token);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    adminSessions.delete(token);
    return false;
  }
  return true;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!isValidAdminSession(req)) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  next();
}

function verifyAdminPassword(candidate: string): boolean {
  const envPasscode = getEnvPasscode();
  if (envPasscode.length > 0) {
    return timingSafeMatchString(candidate, envPasscode);
  }
  const saved = getStore().adminCredential;
  if (!saved) return false;
  const computed = hashPasscode(candidate, saved.salt).hash;
  return timingSafeMatchString(computed, saved.hash);
}

function checkLoginThrottle(ip: string): boolean {
  const now = Date.now();
  const entry = failedLoginAttempts.get(ip);
  if (!entry || now > entry.resetAt) return true;
  return entry.count < 8;
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const entry = failedLoginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    failedLoginAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function cleanText(value: unknown, maxLen = 160): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isSafeProductImageUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith('/api/uploads/')) {
    return /^\/api\/uploads\/[a-f0-9]{16,32}\.(jpg|png|webp)$/.test(value);
  }
  if (value.startsWith('/src/assets/')) {
    return /^\/src\/assets\/[A-Za-z0-9/_\-.]+$/.test(value) && !value.includes('..');
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function detectImageExtension(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function defaultGarmentKindForCategory(category: Category): GarmentKind {
  if (category === 'Bottom') return 'trouser';
  if (category === 'Footwear') return 'loafer';
  if (category === 'Accessory') return 'tote';
  return 'overshirt';
}

function makeSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${base || 'atelier-look'}-${suffix}`;
}

function computeCartResponse(): CartResponse {
  const store = getStore();
  const productById = new Map(store.products.map((p) => [p.id, p]));
  const items = store.cart
    .map((item) => {
      const product = productById.get(item.productId);
      if (!product) return null;
      return {
        ...item,
        product,
        lineTotal: product.price * item.quantity,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const shippingFee =
    itemCount === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;

  return {
    items,
    subtotal,
    shippingFee,
    total: subtotal + shippingFee,
    freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
    itemCount,
  };
}

async function startServer() {
  const app = express();

  // Keep general JSON limit tight; allow larger body only on authenticated upload route
  const smallJson = express.json({ limit: '256kb' });
  const uploadJson = express.json({ limit: '6mb' });

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/api/admin/upload') {
      uploadJson(req, res, next);
      return;
    }
    smallJson(req, res, next);
  });

  // Ensure initial datastore and uploads dir exist at boot
  getStore();
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  // Health Check
  app.get('/api/health', (_req: Request, res: Response) => {
    const store = getStore();
    res.json({
      ok: true,
      productsCount: store.products.length,
      outfitsCount: store.outfits.length,
      ordersCount: store.orders.length,
    });
  });

  // Serve validated uploaded images safely
  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const filename = cleanText(req.params.filename, 64);
    if (!/^[a-f0-9]{16,32}\.(jpg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid image filename.' });
      return;
    }
    try {
      const target = resolveSafeUploadPath(filename);
      if (!fs.existsSync(target)) {
        res.status(404).json({ error: 'Image not found.' });
        return;
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(target);
    } catch {
      res.status(400).json({ error: 'Invalid image path.' });
    }
  });

  // Admin Auth Routes
  app.get('/api/admin/status', (req: Request, res: Response) => {
    const configuredByEnv = getEnvPasscode().length > 0;
    const claimed = Boolean(getStore().adminCredential);
    res.json({
      configuredByEnv,
      claimed,
      needsSetup: !configuredByEnv && !claimed,
      authenticated: isValidAdminSession(req),
    });
  });

  app.post('/api/admin/claim', (req: Request, res: Response) => {
    const store = getStore();
    if (getEnvPasscode().length > 0) {
      res.status(403).json({
        error: 'Admin passcode is already configured via environment secrets.',
      });
      return;
    }
    if (store.adminCredential) {
      res.status(409).json({
        error: 'Admin passcode has already been set. Please sign in instead.',
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 72) {
      res.status(400).json({ error: 'Choose a passcode between 6 and 72 characters.' });
      return;
    }

    const { salt, hash } = hashPasscode(passcode);
    store.adminCredential = {
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    saveStore(store);

    const token = createAdminSession();
    res.status(201).json({
      token,
      status: {
        configuredByEnv: false,
        claimed: true,
        needsSetup: false,
        authenticated: true,
      },
    });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'local';
    if (!checkLoginThrottle(ip)) {
      res.status(429).json({
        error: 'Too many failed attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || !verifyAdminPassword(passcode)) {
      recordFailedLogin(ip);
      res.status(401).json({ error: 'Incorrect admin passcode.' });
      return;
    }

    failedLoginAttempts.delete(ip);
    const token = createAdminSession();
    const configuredByEnv = getEnvPasscode().length > 0;
    const claimed = Boolean(getStore().adminCredential);
    res.json({
      token,
      status: {
        configuredByEnv,
        claimed,
        needsSetup: false,
        authenticated: true,
      },
    });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) adminSessions.delete(token);
    res.json({ ok: true });
  });

  // Protected Admin Image Upload (JPG / PNG / WebP only, magic-byte checked)
  app.post('/api/admin/upload', requireAdmin, (req: Request, res: Response) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Please upload a JPG, PNG, or WebP image file.' });
      return;
    }

    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'Image must be smaller than 4 MB.' });
      return;
    }

    const ext = detectImageExtension(buffer);
    if (!ext) {
      res.status(400).json({
        error: 'Uploaded file does not match a valid JPG, PNG, or WebP image.',
      });
      return;
    }

    try {
      if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      }
      const filename = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
      const target = resolveSafeUploadPath(filename);
      fs.writeFileSync(target, buffer);
      res.status(201).json({ imageUrl: `/api/uploads/${filename}` });
    } catch {
      res.status(500).json({ error: 'Failed to store uploaded image.' });
    }
  });

  // Protected Admin Custom Product Creation
  app.post('/api/admin/products', requireAdmin, (req: Request, res: Response) => {
    const store = getStore();
    const title = cleanText(req.body?.title, 90);
    const brand = cleanText(req.body?.brand, 50);
    const category = cleanText(req.body?.category, 24) as Category;
    const occasion = cleanText(req.body?.occasion, 24) as Occasion;
    const fitType = cleanText(req.body?.fitType, 24) as FitType;
    const fabric = cleanText(req.body?.fabric, 80) || 'Cotton Blend';
    const colorName = cleanText(req.body?.colorName, 40) || 'Signature Tone';
    const colorHexRaw = cleanText(req.body?.colorHex, 10);
    const colorHex = /^#[0-9a-fA-F]{6}$/.test(colorHexRaw) ? colorHexRaw : '#D4D4D8';
    const accentHexRaw = cleanText(req.body?.accentHex, 10);
    const accentHex = /^#[0-9a-fA-F]{6}$/.test(accentHexRaw) ? accentHexRaw : '#3F3F46';
    const imageUrl = cleanText(req.body?.imageUrl, 500);
    const description =
      cleanText(req.body?.description, 400) ||
      'Custom curated addition uploaded directly through the Myntra Atelier Admin Studio.';
    const careNote =
      cleanText(req.body?.careNote, 160) || 'Refer to garment care label before washing.';

    const price = Math.round(Number(req.body?.price));
    const rawMrp = Math.round(Number(req.body?.mrp));
    const mrp = !Number.isNaN(rawMrp) && rawMrp >= price ? rawMrp : price;

    if (title.length < 3) {
      res.status(400).json({ error: 'Item title must be at least 3 characters.' });
      return;
    }
    if (brand.length < 2) {
      res.status(400).json({ error: 'Brand name must be at least 2 characters.' });
      return;
    }
    if (!VALID_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Select a valid category.' });
      return;
    }
    if (!VALID_OCCASIONS.has(occasion)) {
      res.status(400).json({ error: 'Select a valid occasion.' });
      return;
    }
    if (!VALID_FIT_TYPES.has(fitType)) {
      res.status(400).json({ error: 'Select a valid fit tendency.' });
      return;
    }
    if (Number.isNaN(price) || price < 99 || price > 500000) {
      res.status(400).json({ error: 'Price must be between ₹99 and ₹5,00,000.' });
      return;
    }
    if (!isSafeProductImageUrl(imageUrl)) {
      res.status(400).json({
        error: 'Image must be an uploaded JPG/PNG/WebP or a valid https:// URL.',
      });
      return;
    }

    const stockInput = (req.body?.stock ?? {}) as Partial<Record<SizeCode, unknown>>;
    const stock: Record<SizeCode, number> = { S: 0, M: 0, L: 0, XL: 0 };
    let totalStock = 0;
    for (const sz of ['S', 'M', 'L', 'XL'] as SizeCode[]) {
      const val = Math.round(Number(stockInput[sz] ?? 8));
      stock[sz] = Number.isNaN(val) ? 0 : Math.max(0, Math.min(999, val));
      totalStock += stock[sz];
    }
    if (totalStock === 0) {
      res.status(400).json({ error: 'Add stock for at least one size (S, M, L, or XL).' });
      return;
    }

    const rawKind = cleanText(req.body?.garmentKind, 24) as GarmentKind;
    const garmentKind = VALID_GARMENT_KINDS.has(rawKind)
      ? rawKind
      : defaultGarmentKindForCategory(category);

    const id = `prod-custom-${crypto.randomBytes(4).toString('hex')}`;
    const skuCode = category.slice(0, 3).toUpperCase();
    const product: Product = {
      id,
      sku: `MYN-${skuCode}-${crypto.randomInt(500, 999)}`,
      title,
      brand,
      category,
      occasion,
      price,
      mrp,
      fabric,
      colorName,
      colorHex,
      accentHex,
      fitType,
      garmentKind,
      imageUrl: imageUrl || undefined,
      stock,
      rating: 4.8,
      reviewCount: 1,
      description,
      careNote,
      isCustom: true,
      createdAt: new Date().toISOString(),
    };

    store.products.unshift(product);
    saveStore(store);

    res.status(201).json({ product });
  });

  // Protected Admin Delete Custom Product
  app.delete('/api/admin/products/:id', requireAdmin, (req: Request, res: Response) => {
    const store = getStore();
    const id = cleanText(req.params.id, 64);
    const idx = store.products.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const product = store.products[idx];
    if (!product.isCustom) {
      res.status(403).json({ error: 'Only custom admin-added items can be deleted.' });
      return;
    }

    store.products.splice(idx, 1);

    // Clean up orphaned references in cart & outfits
    store.cart = store.cart.filter((item) => item.productId !== id);
    for (const outfit of store.outfits) {
      if (outfit.topId === id) outfit.topId = null;
      if (outfit.bottomId === id) outfit.bottomId = null;
      if (outfit.footwearId === id) outfit.footwearId = null;
      if (outfit.accessoryId === id) outfit.accessoryId = null;
    }

    saveStore(store);

    // Remove uploaded image file if unused by any other product
    if (product.imageUrl && product.imageUrl.startsWith('/api/uploads/')) {
      const stillUsed = store.products.some((p) => p.imageUrl === product.imageUrl);
      if (!stillUsed) {
        const filename = product.imageUrl.slice('/api/uploads/'.length);
        if (/^[a-f0-9]{16,32}\.(jpg|png|webp)$/.test(filename)) {
          try {
            const target = resolveSafeUploadPath(filename);
            if (fs.existsSync(target)) fs.unlinkSync(target);
          } catch {
            // Ignore cleanup failure
          }
        }
      }
    }

    res.json({ ok: true });
  });

  // Catalog with Smart Filters
  app.get('/api/products', (req: Request, res: Response) => {
    const store = getStore();
    const category = cleanText(req.query.category, 32);
    const occasion = cleanText(req.query.occasion, 32);
    const size = cleanText(req.query.size, 8);
    const q = cleanText(req.query.q, 80).toLowerCase();
    const sort = cleanText(req.query.sort, 24);
    const minPrice = Number(req.query.minPrice);
    const maxPrice = Number(req.query.maxPrice);

    let list = [...store.products];

    if (category && category !== 'All' && VALID_CATEGORIES.has(category as Category)) {
      list = list.filter((p) => p.category === category);
    }

    if (occasion && occasion !== 'All' && VALID_OCCASIONS.has(occasion as Occasion)) {
      list = list.filter((p) => p.occasion === occasion);
    }

    if (size && VALID_SIZES.has(size as SizeCode)) {
      list = list.filter((p) => p.stock[size as SizeCode] > 0);
    }

    if (!Number.isNaN(minPrice) && minPrice > 0) {
      list = list.filter((p) => p.price >= minPrice);
    }

    if (!Number.isNaN(maxPrice) && maxPrice > 0) {
      list = list.filter((p) => p.price <= maxPrice);
    }

    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.occasion.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.fabric.toLowerCase().includes(q) ||
          p.colorName.toLowerCase().includes(q)
      );
    }

    if (sort === 'price-asc') {
      list.sort((a, b) => a.price - b.price);
    } else if (sort === 'price-desc') {
      list.sort((a, b) => b.price - a.price);
    } else if (sort === 'rating') {
      list.sort((a, b) => b.rating - a.rating);
    }

    res.json({ products: list, total: list.length });
  });

  app.get('/api/products/:id', (req: Request, res: Response) => {
    const store = getStore();
    const product = store.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ product });
  });

  // Profile
  app.get('/api/profile', (_req: Request, res: Response) => {
    res.json({ profile: getStore().profile });
  });

  app.put('/api/profile', (req: Request, res: Response) => {
    const store = getStore();
    const heightCm = Number(req.body?.heightCm);
    const weightKg = Number(req.body?.weightKg);
    const preferredFit = cleanText(req.body?.preferredFit, 16) as PreferredFit;
    const name = cleanText(req.body?.name, 60) || store.profile.name;

    if (Number.isNaN(heightCm) || heightCm < 140 || heightCm > 210) {
      res.status(400).json({ error: 'Height must be between 140 and 210 cm.' });
      return;
    }
    if (Number.isNaN(weightKg) || weightKg < 38 || weightKg > 130) {
      res.status(400).json({ error: 'Weight must be between 38 and 130 kg.' });
      return;
    }
    if (!VALID_FITS.has(preferredFit)) {
      res.status(400).json({ error: 'Preferred fit must be Slim, Regular, or Relaxed.' });
      return;
    }

    store.profile = {
      ...store.profile,
      name,
      heightCm: Math.round(heightCm),
      weightKg: Math.round(weightKg),
      preferredFit,
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    res.json({ profile: store.profile });
  });

  // Deterministic Size & Fit Confidence Advisor
  app.post('/api/size-recommend', (req: Request, res: Response) => {
    const store = getStore();
    const heightCm = Number(req.body?.heightCm ?? store.profile.heightCm);
    const weightKg = Number(req.body?.weightKg ?? store.profile.weightKg);
    const preferredFit = (cleanText(req.body?.preferredFit, 16) ||
      store.profile.preferredFit) as PreferredFit;
    const productId = cleanText(req.body?.productId, 64);

    if (Number.isNaN(heightCm) || heightCm < 140 || heightCm > 210) {
      res.status(400).json({ error: 'Height must be between 140 and 210 cm.' });
      return;
    }
    if (Number.isNaN(weightKg) || weightKg < 38 || weightKg > 130) {
      res.status(400).json({ error: 'Weight must be between 38 and 130 kg.' });
      return;
    }
    if (!VALID_FITS.has(preferredFit)) {
      res.status(400).json({ error: 'Invalid preferred fit value.' });
      return;
    }

    const product = productId ? store.products.find((p) => p.id === productId) : undefined;
    const recommendation = calculateSizeRecommendation({
      heightCm,
      weightKg,
      preferredFit,
      fitType: product?.fitType,
    });

    res.json({ recommendation });
  });

  // Outfits (Mix-and-Match Lookbook)
  app.get('/api/outfits', (_req: Request, res: Response) => {
    const store = getStore();
    const outfits = [...store.outfits]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((o) => populateOutfit(o, store.products));
    res.json({ outfits });
  });

  app.get('/api/outfits/:slug', (req: Request, res: Response) => {
    const store = getStore();
    const slug = cleanText(req.params.slug, 80);
    const outfit = store.outfits.find((o) => o.shareSlug === slug || o.id === slug);
    if (!outfit) {
      res.status(404).json({ error: 'Shared outfit not found.' });
      return;
    }
    res.json({ outfit: populateOutfit(outfit, store.products) });
  });

  app.post('/api/outfits', (req: Request, res: Response) => {
    const store = getStore();
    const name = cleanText(req.body?.name, 64);
    const occasionRaw = cleanText(req.body?.occasion, 24) as Occasion;
    const occasion: Occasion = VALID_OCCASIONS.has(occasionRaw) ? occasionRaw : 'Casual';

    if (!name) {
      res.status(400).json({ error: 'Please give your outfit a name.' });
      return;
    }

    const validIds = new Set(store.products.map((p) => p.id));
    const pick = (val: unknown): string | null => {
      const id = cleanText(val, 64);
      return id && validIds.has(id) ? id : null;
    };

    const topId = pick(req.body?.topId);
    const bottomId = pick(req.body?.bottomId);
    const footwearId = pick(req.body?.footwearId);
    const accessoryId = pick(req.body?.accessoryId);

    if (!topId && !bottomId && !footwearId && !accessoryId) {
      res.status(400).json({ error: 'Select at least one piece to save an outfit.' });
      return;
    }

    const draft: Outfit = {
      id: `out-${crypto.randomBytes(4).toString('hex')}`,
      shareSlug: makeSlug(name),
      name,
      occasion,
      topId,
      bottomId,
      footwearId,
      accessoryId,
      totalPrice: 0,
      savesCount: 1,
      createdBy: store.profile.name,
      createdAt: new Date().toISOString(),
    };

    const populated = populateOutfit(draft, store.products);
    draft.totalPrice = populated.totalPrice;

    store.outfits.unshift(draft);
    saveStore(store);

    res.status(201).json({ outfit: populated });
  });

  app.post('/api/outfits/:slug/save', (req: Request, res: Response) => {
    const store = getStore();
    const slug = cleanText(req.params.slug, 80);
    const outfit = store.outfits.find((o) => o.shareSlug === slug || o.id === slug);
    if (!outfit) {
      res.status(404).json({ error: 'Outfit not found.' });
      return;
    }
    outfit.savesCount += 1;
    saveStore(store);
    res.json({ outfit: populateOutfit(outfit, store.products) });
  });

  app.delete('/api/outfits/:id', (req: Request, res: Response) => {
    const store = getStore();
    const id = cleanText(req.params.id, 64);
    const idx = store.outfits.findIndex((o) => o.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Outfit not found.' });
      return;
    }
    store.outfits.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  // Cart
  app.get('/api/cart', (_req: Request, res: Response) => {
    res.json(computeCartResponse());
  });

  app.post('/api/cart/items', (req: Request, res: Response) => {
    const store = getStore();
    const productId = cleanText(req.body?.productId, 64);
    const selectedSize = cleanText(req.body?.selectedSize, 8) as SizeCode;
    const recommendedRaw = cleanText(req.body?.recommendedSize, 8);
    const recommendedSize = VALID_SIZES.has(recommendedRaw as SizeCode)
      ? (recommendedRaw as SizeCode)
      : null;
    const confidenceRaw = Number(req.body?.fitConfidencePct);
    const fitConfidencePct =
      !Number.isNaN(confidenceRaw) && confidenceRaw >= 0 && confidenceRaw <= 100
        ? Math.round(confidenceRaw)
        : null;
    const quantity = Math.max(1, Math.min(10, Math.round(Number(req.body?.quantity) || 1)));

    const product = store.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (!VALID_SIZES.has(selectedSize)) {
      res.status(400).json({ error: 'Please select a valid size (S, M, L, or XL).' });
      return;
    }
    if (product.stock[selectedSize] <= 0) {
      res.status(400).json({ error: `Size ${selectedSize} is currently out of stock.` });
      return;
    }

    const existing = store.cart.find(
      (item) => item.productId === productId && item.selectedSize === selectedSize
    );
    if (existing) {
      existing.quantity = Math.min(10, existing.quantity + quantity);
      existing.recommendedSize = recommendedSize ?? existing.recommendedSize;
      existing.fitConfidencePct = fitConfidencePct ?? existing.fitConfidencePct;
    } else {
      store.cart.push({
        id: `cart-${crypto.randomBytes(4).toString('hex')}`,
        productId,
        selectedSize,
        recommendedSize,
        fitConfidencePct,
        quantity,
        addedAt: new Date().toISOString(),
      });
    }

    saveStore(store);
    res.status(201).json(computeCartResponse());
  });

  app.patch('/api/cart/items/:id', (req: Request, res: Response) => {
    const store = getStore();
    const id = cleanText(req.params.id, 64);
    const quantity = Math.round(Number(req.body?.quantity));
    const idx = store.cart.findIndex((item) => item.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Cart item not found.' });
      return;
    }
    if (Number.isNaN(quantity) || quantity <= 0) {
      store.cart.splice(idx, 1);
    } else {
      store.cart[idx].quantity = Math.min(10, quantity);
    }
    saveStore(store);
    res.json(computeCartResponse());
  });

  app.delete('/api/cart/items/:id', (req: Request, res: Response) => {
    const store = getStore();
    const id = cleanText(req.params.id, 64);
    const idx = store.cart.findIndex((item) => item.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Cart item not found.' });
      return;
    }
    store.cart.splice(idx, 1);
    saveStore(store);
    res.json(computeCartResponse());
  });

  // Orders & Post-Order Fit Feedback
  app.get('/api/orders', (_req: Request, res: Response) => {
    const store = getStore();
    res.json({
      orders: [...store.orders].sort((a, b) => b.placedAt.localeCompare(a.placedAt)),
    });
  });

  app.post('/api/orders', (req: Request, res: Response) => {
    const store = getStore();
    if (store.cart.length === 0) {
      res.status(400).json({ error: 'Your bag is empty.' });
      return;
    }

    const customerName = cleanText(req.body?.customerName, 80);
    const phone = cleanText(req.body?.phone, 20);
    const address = cleanText(req.body?.address, 240);
    const postalCode = cleanText(req.body?.postalCode, 12);
    const paymentRaw = cleanText(req.body?.paymentMethod, 12) as 'COD' | 'UPI' | 'Card';

    if (!customerName || customerName.length < 2) {
      res.status(400).json({ error: 'Please enter the recipient name.' });
      return;
    }
    if (!phone || !/^[0-9+\-\s]{7,18}$/.test(phone)) {
      res.status(400).json({ error: 'Please enter a valid phone number.' });
      return;
    }
    if (!address || address.length < 6) {
      res.status(400).json({ error: 'Please enter a complete delivery address.' });
      return;
    }
    if (!postalCode || !/^[A-Za-z0-9\-\s]{4,10}$/.test(postalCode)) {
      res.status(400).json({ error: 'Please enter a valid postal code.' });
      return;
    }
    const paymentMethod = VALID_PAYMENTS.has(paymentRaw) ? paymentRaw : 'COD';

    const productById = new Map(store.products.map((p) => [p.id, p]));
    const items: OrderItem[] = [];
    const feedbackSubmitted: Record<string, boolean> = {};

    for (const cartItem of store.cart) {
      const product = productById.get(cartItem.productId);
      if (!product) continue;
      items.push({
        productId: product.id,
        title: product.title,
        brand: product.brand,
        category: product.category,
        selectedSize: cartItem.selectedSize,
        recommendedSize: cartItem.recommendedSize,
        fitConfidencePct: cartItem.fitConfidencePct,
        unitPrice: product.price,
        quantity: cartItem.quantity,
      });
      feedbackSubmitted[product.id] = false;
    }

    if (items.length === 0) {
      res.status(400).json({ error: 'No valid products found in bag.' });
      return;
    }

    const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    const shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;
    const seq = store.orderSequence++;

    const order: Order = {
      id: `ord-${seq}`,
      orderNumber: `MYN-${seq}`,
      customerName,
      phone,
      address,
      postalCode,
      paymentMethod,
      items,
      subtotal,
      shippingFee,
      total: subtotal + shippingFee,
      status: 'Confirmed',
      placedAt: new Date().toISOString(),
      feedbackSubmitted,
    };

    store.orders.unshift(order);
    store.cart = [];
    saveStore(store);

    res.status(201).json({ order, cart: computeCartResponse() });
  });

  app.post('/api/orders/:id/feedback', (req: Request, res: Response) => {
    const store = getStore();
    const orderId = cleanText(req.params.id, 64);
    const productId = cleanText(req.body?.productId, 64);
    const fitRating = cleanText(req.body?.fitRating, 24) as FitRating;
    const returnReason =
      cleanText(req.body?.returnReason, 80) || 'No issue — keeping item';
    const note = cleanText(req.body?.note, 300);

    const order = store.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!VALID_RATINGS.has(fitRating)) {
      res.status(400).json({ error: 'Fit rating must be Too Tight, Just Right, or Too Loose.' });
      return;
    }

    const orderItem = order.items.find((i) => i.productId === productId);
    if (!orderItem) {
      res.status(404).json({ error: 'Product not found on this order.' });
      return;
    }

    store.feedback.unshift({
      id: `fb-${crypto.randomBytes(4).toString('hex')}`,
      orderId: order.id,
      productId: orderItem.productId,
      productTitle: orderItem.title,
      brand: orderItem.brand,
      category: orderItem.category,
      selectedSize: orderItem.selectedSize,
      recommendedSize: orderItem.recommendedSize,
      fitRating,
      returnReason,
      note,
      createdAt: new Date().toISOString(),
    });

    order.feedbackSubmitted[orderItem.productId] = true;
    saveStore(store);

    res.status(201).json({
      order,
      insights: buildInsights(store),
    });
  });

  // Aggregated Store Insights
  app.get('/api/insights', (_req: Request, res: Response) => {
    res.json({ insights: buildInsights(getStore()) });
  });

  // Vite dev middleware or static dist serving
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Myntra Atelier server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
