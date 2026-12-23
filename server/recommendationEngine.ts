import type {
  Category,
  Coupon,
  EvaluatedCoupon,
  Occasion,
  PincodeCheck,
  PopulatedCartItem,
  Product,
  ProductRecommendations,
  RecommendedProduct,
  SearchSuggestions,
} from '../src/types.ts';
import type { DatabaseState } from './store.ts';

export const STORE_COUPONS: Coupon[] = [
  {
    code: 'FIRSTBUY',
    title: 'Flat ₹300 Off',
    description: 'Flat ₹300 off on orders above ₹1,200',
    discountType: 'flat',
    value: 300,
    maxDiscount: 300,
    minSubtotal: 1200,
    active: true,
  },
  {
    code: 'MYNTRA10',
    title: '10% Off Up To ₹500',
    description: 'Save 10% on bags worth ₹1,500 or more',
    discountType: 'percent',
    value: 10,
    maxDiscount: 500,
    minSubtotal: 1500,
    active: true,
  },
  {
    code: 'LOOKBOOK15',
    title: '15% Off Bundle',
    description: 'Save 15% up to ₹900 when styling orders over ₹3,500',
    discountType: 'percent',
    value: 15,
    maxDiscount: 900,
    minSubtotal: 3500,
    active: true,
  },
  {
    code: 'ETHNIC20',
    title: '20% Off Ethnic Edit',
    description: 'Save 20% up to ₹800 on Ethnic wear above ₹1,999',
    discountType: 'percent',
    value: 20,
    maxDiscount: 800,
    minSubtotal: 1999,
    occasionScope: 'Ethnic',
    active: true,
  },
  {
    code: 'FREESHIP',
    title: 'Free Express Shipping',
    description: 'Waives the ₹149 shipping fee on orders above ₹499',
    discountType: 'freeship',
    value: 149,
    maxDiscount: 149,
    minSubtotal: 499,
    active: true,
  },
];

interface HSL {
  h: number;
  s: number;
  l: number;
}

function hexToHsl(hex: string): HSL {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { h: 0, s: 0, l: 50 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

function colorHarmonyScore(hexA: string, hexB: string): number {
  const a = hexToHsl(hexA);
  const b = hexToHsl(hexB);
  // Neutrals pair harmoniously with anything
  if (a.s < 18 || b.s < 18 || a.l < 16 || b.l < 16 || a.l > 88 || b.l > 88) {
    return 16;
  }
  const diff = Math.abs(a.h - b.h);
  const hueDist = Math.min(diff, 360 - diff);
  // Analogous or complementary tones score higher
  if (hueDist <= 38) return 14;
  if (hueDist >= 145 && hueDist <= 215) return 15;
  if (hueDist >= 80 && hueDist <= 135) return 10;
  return 6;
}

function colorSimilarityScore(hexA: string, hexB: string): number {
  const a = hexToHsl(hexA);
  const b = hexToHsl(hexB);
  if (a.s < 18 && b.s < 18) return Math.abs(a.l - b.l) < 25 ? 12 : 6;
  const diff = Math.abs(a.h - b.h);
  const hueDist = Math.min(diff, 360 - diff);
  if (hueDist <= 25) return 12;
  if (hueDist <= 55) return 8;
  return 2;
}

function extractTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3)
  );
}

function tokenOverlapScore(a: Set<string>, b: Set<string>): number {
  let hits = 0;
  for (const tok of a) {
    if (b.has(tok)) hits += 1;
  }
  return hits;
}

function hasAnyStock(product: Product): boolean {
  return (
    product.stock.S > 0 ||
    product.stock.M > 0 ||
    product.stock.L > 0 ||
    product.stock.XL > 0
  );
}

function buildCoOccurrenceMap(state: DatabaseState): Map<string, Map<string, number>> {
  const map = new Map<string, Map<string, number>>();
  const link = (a: string, b: string, weight: number) => {
    if (a === b) return;
    let inner = map.get(a);
    if (!inner) {
      inner = new Map<string, number>();
      map.set(a, inner);
    }
    inner.set(b, (inner.get(b) ?? 0) + weight);
  };

  for (const outfit of state.outfits) {
    const ids = [outfit.topId, outfit.bottomId, outfit.footwearId, outfit.accessoryId].filter(
      (id): id is string => Boolean(id)
    );
    const weight = 2 + Math.min(5, Math.floor(outfit.savesCount / 15));
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        link(ids[i], ids[j], weight);
        link(ids[j], ids[i], weight);
      }
    }
  }

  for (const order of state.orders) {
    if (order.status === 'Cancelled') continue;
    const ids = order.items.map((item) => item.productId);
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        link(ids[i], ids[j], 4);
        link(ids[j], ids[i], 4);
      }
    }
  }

  return map;
}

function buildFitAccuracyMap(state: DatabaseState): Map<string, { pct: number; total: number }> {
  const map = new Map<string, { right: number; total: number }>();
  for (const fb of state.feedback) {
    const cur = map.get(fb.productId) ?? { right: 0, total: 0 };
    cur.total += 1;
    if (fb.fitRating === 'Just Right') cur.right += 1;
    map.set(fb.productId, cur);
  }
  const result = new Map<string, { pct: number; total: number }>();
  for (const [id, counts] of map.entries()) {
    result.set(id, {
      pct: counts.total > 0 ? Math.round((counts.right / counts.total) * 100) : 0,
      total: counts.total,
    });
  }
  return result;
}

export function getProductRecommendations(
  product: Product,
  state: DatabaseState
): ProductRecommendations {
  const others = state.products.filter((p) => p.id !== product.id && hasAnyStock(p));
  const coMap = buildCoOccurrenceMap(state);
  const coCounts = coMap.get(product.id) ?? new Map<string, number>();
  const targetTokens = extractTokens(`${product.title} ${product.fabric} ${product.description}`);

  // 1. Similar items (same category preferred)
  const similar: RecommendedProduct[] = others
    .map((candidate) => {
      let score = 0;
      const reasons: string[] = [];

      if (candidate.category === product.category) {
        score += 42;
      }
      if (candidate.occasion === product.occasion) {
        score += 22;
        reasons.push(`Same ${candidate.occasion} vibe`);
      }
      if (candidate.brand === product.brand) {
        score += 12;
        reasons.push(`More from ${candidate.brand}`);
      }
      const priceRatio =
        Math.min(candidate.price, product.price) /
        Math.max(candidate.price, product.price, 1);
      if (priceRatio >= 0.72) {
        score += 14;
      } else if (priceRatio >= 0.5) {
        score += 7;
      }
      const candTokens = extractTokens(
        `${candidate.title} ${candidate.fabric} ${candidate.description}`
      );
      const overlap = tokenOverlapScore(targetTokens, candTokens);
      if (overlap > 0) {
        score += Math.min(16, overlap * 5);
        if (reasons.length === 0) reasons.push(`Similar ${candidate.fabric.toLowerCase()} finish`);
      }
      const colScore = colorSimilarityScore(product.colorHex, candidate.colorHex);
      score += colScore;
      score += candidate.rating * 1.5;

      return {
        product: candidate,
        score: Math.round(score),
        reason: reasons[0] ?? `Similar ${candidate.category.toLowerCase()} style`,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  // 2. Complete the Look (one best item from each OTHER category)
  const otherCategories = (['Top', 'Bottom', 'Footwear', 'Accessory'] as Category[]).filter(
    (c) => c !== product.category
  );

  const completeTheLook: RecommendedProduct[] = otherCategories
    .map((cat) => {
      const candidates = others.filter((p) => p.category === cat);
      if (candidates.length === 0) return null;

      const ranked = candidates
        .map((candidate) => {
          let score = 0;
          let reason = `Pairs cleanly for ${product.occasion} wear`;

          const co = coCounts.get(candidate.id) ?? 0;
          if (co > 0) {
            score += Math.min(45, co * 10);
            reason = 'Paired in saved lookbooks';
          }
          if (candidate.occasion === product.occasion) {
            score += 30;
            if (co === 0) reason = `Matches ${product.occasion} occasion`;
          } else if (
            (product.occasion === 'Office' && candidate.occasion === 'Casual') ||
            (product.occasion === 'Casual' && candidate.occasion === 'Office')
          ) {
            score += 12;
          }
          const harmony = colorHarmonyScore(product.colorHex, candidate.colorHex);
          score += harmony;
          if (harmony >= 15 && co === 0 && candidate.occasion !== product.occasion) {
            reason = `Balanced ${candidate.colorName} shade`;
          }
          score += candidate.rating * 2;

          return { product: candidate, score: Math.round(score), reason };
        })
        .sort((a, b) => b.score - a.score);

      return ranked[0] ?? null;
    })
    .filter((entry): entry is RecommendedProduct => entry !== null);

  // 3. Frequently Bought / Styled Together (co-occurrence first, then cross-category affinity)
  const boughtTogether: RecommendedProduct[] = others
    .filter((p) => p.category !== product.category)
    .map((candidate) => {
      const co = coCounts.get(candidate.id) ?? 0;
      let score = co * 18 + candidate.rating * 2;
      let reason = co > 0 ? `Bought & saved together` : `Popular ${candidate.occasion} pairing`;
      if (candidate.occasion === product.occasion) score += 16;
      if (candidate.brand === product.brand) {
        score += 10;
        if (co === 0) reason = `Same label (${candidate.brand})`;
      }
      score += colorHarmonyScore(product.colorHex, candidate.colorHex) * 0.6;
      return {
        product: candidate,
        score: Math.round(score),
        reason,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return { similar, completeTheLook, boughtTogether };
}

export function getTrendingProducts(state: DatabaseState, limit = 6): RecommendedProduct[] {
  const popularity = new Map<string, number>();
  const add = (id: string | null, pts: number) => {
    if (!id) return;
    popularity.set(id, (popularity.get(id) ?? 0) + pts);
  };

  for (const order of state.orders) {
    if (order.status === 'Cancelled') continue;
    for (const item of order.items) {
      add(item.productId, item.quantity * 12);
    }
  }
  for (const outfit of state.outfits) {
    const pts = 3 + Math.min(10, Math.round(outfit.savesCount / 8));
    add(outfit.topId, pts);
    add(outfit.bottomId, pts);
    add(outfit.footwearId, pts);
    add(outfit.accessoryId, pts);
  }
  for (const id of state.wishlist) add(id, 6);
  for (const id of state.recentlyViewed) add(id, 3);

  const fitMap = buildFitAccuracyMap(state);

  return state.products
    .filter((p) => hasAnyStock(p))
    .map((product) => {
      const pop = popularity.get(product.id) ?? 0;
      const fitInfo = fitMap.get(product.id);
      const discountPct =
        product.mrp > 0 ? Math.round(((product.mrp - product.price) / product.mrp) * 100) : 0;
      const score =
        pop +
        product.rating * 6 +
        Math.min(12, Math.log10(product.reviewCount + 1) * 4) +
        discountPct * 0.12;

      let reason = `Top rated (${product.rating}★)`;
      if (fitInfo && fitInfo.total >= 1 && fitInfo.pct >= 75) {
        reason = `${fitInfo.pct}% fit accuracy`;
      } else if (pop >= 15) {
        reason = 'Trending in lookbooks & orders';
      } else if (discountPct >= 30) {
        reason = `${discountPct}% off seasonal drop`;
      }

      return { product, score: Math.round(score), reason };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function getPersonalizedFeed(state: DatabaseState, limit = 6): RecommendedProduct[] {
  const productById = new Map(state.products.map((p) => [p.id, p]));
  const wishlistSet = new Set(state.wishlist);
  const cartSet = new Set(state.cart.map((c) => c.productId));
  const viewedSet = new Set(state.recentlyViewed);
  const fitMap = buildFitAccuracyMap(state);
  const coMap = buildCoOccurrenceMap(state);

  // Build user affinity profile from wishlist, recent views, cart, and non-cancelled orders
  const brandScore = new Map<string, number>();
  const occasionScore = new Map<Occasion, number>();
  const categoryScore = new Map<Category, number>();
  const priceSamples: number[] = [];

  const registerAffinity = (product: Product | undefined, weight: number) => {
    if (!product) return;
    brandScore.set(product.brand, (brandScore.get(product.brand) ?? 0) + weight);
    occasionScore.set(product.occasion, (occasionScore.get(product.occasion) ?? 0) + weight);
    categoryScore.set(product.category, (categoryScore.get(product.category) ?? 0) + weight * 0.6);
    priceSamples.push(product.price);
  };

  for (const id of state.wishlist) registerAffinity(productById.get(id), 4);
  for (const id of state.recentlyViewed) registerAffinity(productById.get(id), 2.5);
  for (const item of state.cart) registerAffinity(productById.get(item.productId), 3.5);
  for (const order of state.orders) {
    if (order.status === 'Cancelled') continue;
    for (const item of order.items) {
      registerAffinity(productById.get(item.productId), 3);
    }
  }

  const hasSignals = priceSamples.length > 0;
  if (!hasSignals) {
    return getTrendingProducts(state, limit);
  }

  const avgPrice = priceSamples.reduce((s, p) => s + p, 0) / priceSamples.length;
  const cartCategories = new Set(
    state.cart
      .map((c) => productById.get(c.productId)?.category)
      .filter((c): c is Category => Boolean(c))
  );

  // Seed anchor items for "pairs with ..." reasons
  const anchorIds = [...state.cart.map((c) => c.productId), ...state.wishlist, ...state.recentlyViewed];

  return state.products
    .filter((p) => hasAnyStock(p) && !cartSet.has(p.id))
    .map((product) => {
      let score = product.rating * 5;
      let reason = `Highly rated in ${product.occasion}`;

      // Co-occurrence with cart / wishlist / recently viewed items
      let bestPairTitle = '';
      let bestPairScore = 0;
      for (const anchorId of anchorIds) {
        const co = coMap.get(anchorId)?.get(product.id) ?? 0;
        if (co > bestPairScore) {
          bestPairScore = co;
          bestPairTitle = productById.get(anchorId)?.title ?? '';
        }
      }
      if (bestPairScore > 0) {
        score += Math.min(30, bestPairScore * 6);
        reason = bestPairTitle ? `Pairs with ${bestPairTitle.split(' ').slice(0, 3).join(' ')}` : 'Completes your saved picks';
      }

      const bAff = brandScore.get(product.brand) ?? 0;
      if (bAff > 0) {
        score += Math.min(20, bAff * 4);
        if (bestPairScore === 0) reason = `Because you like ${product.brand}`;
      }

      const oAff = occasionScore.get(product.occasion) ?? 0;
      if (oAff > 0) {
        score += Math.min(24, oAff * 4.5);
        if (bestPairScore === 0 && bAff === 0) {
          reason = `Matches your ${product.occasion} edit`;
        }
      }

      // Boost complementary missing categories if cart isn't empty
      if (cartCategories.size > 0 && !cartCategories.has(product.category)) {
        score += 14;
        if (bestPairScore === 0) reason = `Complete your bag (${product.category})`;
      }

      // Price comfort affinity
      const priceDiffRatio = Math.abs(product.price - avgPrice) / Math.max(avgPrice, 1);
      if (priceDiffRatio <= 0.35) score += 10;

      // Fit confidence reliability bonus
      const fitInfo = fitMap.get(product.id);
      if (fitInfo && fitInfo.total >= 1 && fitInfo.pct >= 75) {
        score += 8;
        if (bestPairScore === 0 && bAff === 0 && oAff === 0) {
          reason = `High fit accuracy (${fitInfo.pct}%)`;
        }
      }

      // Light diversity penalty for items already viewed/wishlisted so feed stays fresh
      if (wishlistSet.has(product.id)) score -= 4;
      if (viewedSet.has(product.id)) score -= 2;

      return { product, score: Math.round(score), reason };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function getCartUpsells(
  cartItems: PopulatedCartItem[],
  freeShippingThreshold: number,
  state: DatabaseState,
  limit = 3
): RecommendedProduct[] {
  const inCartIds = new Set(cartItems.map((i) => i.productId));
  const cartCategories = new Set(cartItems.map((i) => i.product.category));
  const cartOccasions = new Set(cartItems.map((i) => i.product.occasion));
  const subtotal = cartItems.reduce((s, i) => s + i.lineTotal, 0);
  const gap = Math.max(0, freeShippingThreshold - subtotal);
  const coMap = buildCoOccurrenceMap(state);

  return state.products
    .filter((p) => !inCartIds.has(p.id) && hasAnyStock(p))
    .map((product) => {
      let score = product.rating * 3;
      let reason = `Popular ${product.category.toLowerCase()}`;

      // Missing category boost
      if (!cartCategories.has(product.category)) {
        score += 22;
        reason = `Complete your look`;
      }
      // Occasion match
      if (cartOccasions.has(product.occasion)) {
        score += 18;
      }
      // Co-occurrence boost
      let maxCo = 0;
      for (const item of cartItems) {
        const co = coMap.get(item.productId)?.get(product.id) ?? 0;
        if (co > maxCo) maxCo = co;
      }
      if (maxCo > 0) {
        score += Math.min(28, maxCo * 8);
        reason = 'Frequently paired together';
      }
      // Free shipping gap filler boost
      if (gap > 0 && product.price >= gap && product.price <= gap + 1200) {
        score += 24;
        reason = 'Unlocks free express delivery';
      } else if (gap > 0 && product.price < 1500) {
        score += 10;
        reason = 'Easy add-on under ₹1,500';
      }

      return { product, score: Math.round(score), reason };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function getSearchSuggestions(rawQuery: string, state: DatabaseState): SearchSuggestions {
  const query = rawQuery.trim().toLowerCase();
  const trendingSearches = [
    'Linen overshirt',
    'Ethnic kurta',
    'Office trousers',
    'Leather loafers',
    'Party blazer',
    'T-shirt',
  ];

  const uniqueBrands = [...new Set(state.products.map((p) => p.brand))];
  const uniqueFabrics = [...new Set(state.products.map((p) => p.fabric))];
  const allCategories: Category[] = ['Top', 'Bottom', 'Footwear', 'Accessory'];
  const allOccasions: Occasion[] = ['Casual', 'Ethnic', 'Party', 'Office'];

  if (!query) {
    return {
      query: '',
      trendingSearches,
      brands: uniqueBrands.slice(0, 5),
      categories: allCategories,
      occasions: allOccasions,
      fabrics: [],
      products: getTrendingProducts(state, 4).map((r) => ({
        id: r.product.id,
        title: r.product.title,
        brand: r.product.brand,
        category: r.product.category,
        price: r.product.price,
        imageUrl: r.product.imageUrl,
        colorHex: r.product.colorHex,
        garmentKind: r.product.garmentKind,
      })),
    };
  }

  const brands = uniqueBrands.filter((b) => b.toLowerCase().includes(query)).slice(0, 4);
  const categories = allCategories.filter((c) => c.toLowerCase().includes(query));
  const occasions = allOccasions.filter((o) => o.toLowerCase().includes(query));
  const fabrics = uniqueFabrics.filter((f) => f.toLowerCase().includes(query)).slice(0, 3);

  const products = state.products
    .filter(
      (p) =>
        p.title.toLowerCase().includes(query) ||
        p.brand.toLowerCase().includes(query) ||
        p.category.toLowerCase().includes(query) ||
        p.occasion.toLowerCase().includes(query) ||
        p.fabric.toLowerCase().includes(query) ||
        p.colorName.toLowerCase().includes(query)
    )
    .sort((a, b) => {
      const aStarts = a.title.toLowerCase().startsWith(query) ? 1 : 0;
      const bStarts = b.title.toLowerCase().startsWith(query) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;
      return b.rating - a.rating;
    })
    .slice(0, 5)
    .map((p) => ({
      id: p.id,
      title: p.title,
      brand: p.brand,
      category: p.category,
      price: p.price,
      imageUrl: p.imageUrl,
      colorHex: p.colorHex,
      garmentKind: p.garmentKind,
    }));

  return {
    query: rawQuery.trim(),
    trendingSearches: trendingSearches.filter((t) => t.toLowerCase().includes(query)),
    brands,
    categories,
    occasions,
    fabrics,
    products,
  };
}

export function evaluateCoupon(
  coupon: Coupon,
  cartItems: PopulatedCartItem[],
  subtotal: number,
  shippingFee: number
): Omit<EvaluatedCoupon, 'isBest'> {
  if (!coupon.active) {
    return {
      ...coupon,
      eligible: false,
      estimatedSavings: 0,
      reason: 'Offer has expired',
    };
  }
  if (cartItems.length === 0) {
    return {
      ...coupon,
      eligible: false,
      estimatedSavings: 0,
      reason: 'Add items to your bag to unlock',
    };
  }

  let scopedSubtotal = subtotal;
  if (coupon.occasionScope) {
    scopedSubtotal = cartItems
      .filter((i) => i.product.occasion === coupon.occasionScope)
      .reduce((s, i) => s + i.lineTotal, 0);
    if (scopedSubtotal === 0) {
      return {
        ...coupon,
        eligible: false,
        estimatedSavings: 0,
        reason: `Add ${coupon.occasionScope} items to apply`,
      };
    }
  }
  if (coupon.categoryScope) {
    scopedSubtotal = cartItems
      .filter((i) => i.product.category === coupon.categoryScope)
      .reduce((s, i) => s + i.lineTotal, 0);
    if (scopedSubtotal === 0) {
      return {
        ...coupon,
        eligible: false,
        estimatedSavings: 0,
        reason: `Add ${coupon.categoryScope} items to apply`,
      };
    }
  }

  if (scopedSubtotal < coupon.minSubtotal) {
    const missing = coupon.minSubtotal - scopedSubtotal;
    return {
      ...coupon,
      eligible: false,
      estimatedSavings: 0,
      reason: `Add ₹${missing.toLocaleString('en-IN')} more${coupon.occasionScope ? ` in ${coupon.occasionScope}` : ''} to unlock`,
    };
  }

  if (coupon.discountType === 'freeship') {
    if (shippingFee <= 0) {
      return {
        ...coupon,
        eligible: false,
        estimatedSavings: 0,
        reason: 'Free shipping already unlocked',
      };
    }
    return {
      ...coupon,
      eligible: true,
      estimatedSavings: shippingFee,
      reason: `Saves ₹${shippingFee} on shipping`,
    };
  }

  const rawSavings =
    coupon.discountType === 'flat'
      ? coupon.value
      : Math.round((scopedSubtotal * coupon.value) / 100);
  const estimatedSavings = Math.min(rawSavings, coupon.maxDiscount, subtotal);

  return {
    ...coupon,
    eligible: estimatedSavings > 0,
    estimatedSavings,
    reason: `Save ₹${estimatedSavings.toLocaleString('en-IN')} on this bag`,
  };
}

export function evaluateAllCoupons(
  cartItems: PopulatedCartItem[],
  subtotal: number,
  baseShippingFee: number
): EvaluatedCoupon[] {
  const evaluated = STORE_COUPONS.map((c) => ({
    ...evaluateCoupon(c, cartItems, subtotal, baseShippingFee),
    isBest: false,
  }));

  let bestIdx = -1;
  let bestSavings = 0;
  evaluated.forEach((c, idx) => {
    if (c.eligible && c.estimatedSavings > bestSavings) {
      bestSavings = c.estimatedSavings;
      bestIdx = idx;
    }
  });
  if (bestIdx >= 0) {
    evaluated[bestIdx].isBest = true;
  }

  return evaluated.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    return b.estimatedSavings - a.estimatedSavings;
  });
}

const PINCODE_PREFIX_DB: Record<
  string,
  { city: string; state: string; zone: string; days: number; cod: boolean; express: boolean }
> = {
  '560': { city: 'Bengaluru', state: 'Karnataka', zone: 'South Metro', days: 2, cod: true, express: true },
  '400': { city: 'Mumbai', state: 'Maharashtra', zone: 'West Metro', days: 2, cod: true, express: true },
  '411': { city: 'Pune', state: 'Maharashtra', zone: 'West Hub', days: 3, cod: true, express: true },
  '110': { city: 'New Delhi', state: 'Delhi NCR', zone: 'North Metro', days: 2, cod: true, express: true },
  '122': { city: 'Gurugram', state: 'Haryana', zone: 'North Metro', days: 2, cod: true, express: true },
  '201': { city: 'Noida', state: 'Uttar Pradesh', zone: 'North Metro', days: 2, cod: true, express: true },
  '500': { city: 'Hyderabad', state: 'Telangana', zone: 'South Metro', days: 2, cod: true, express: true },
  '600': { city: 'Chennai', state: 'Tamil Nadu', zone: 'South Metro', days: 3, cod: true, express: true },
  '700': { city: 'Kolkata', state: 'West Bengal', zone: 'East Metro', days: 3, cod: true, express: false },
  '380': { city: 'Ahmedabad', state: 'Gujarat', zone: 'West Hub', days: 3, cod: true, express: false },
  '302': { city: 'Jaipur', state: 'Rajasthan', zone: 'North Hub', days: 3, cod: true, express: false },
  '682': { city: 'Kochi', state: 'Kerala', zone: 'South Hub', days: 4, cod: true, express: false },
  '160': { city: 'Chandigarh', state: 'Chandigarh', zone: 'North Hub', days: 3, cod: true, express: false },
  '462': { city: 'Bhopal', state: 'Madhya Pradesh', zone: 'Central Hub', days: 4, cod: true, express: false },
  '781': { city: 'Guwahati', state: 'Assam', zone: 'North-East', days: 5, cod: true, express: false },
};

const REGION_DIGIT_MAP: Record<string, { state: string; zone: string; days: number }> = {
  '1': { state: 'North India', zone: 'North Zone', days: 4 },
  '2': { state: 'Uttar Pradesh / Uttarakhand', zone: 'North Zone', days: 4 },
  '3': { state: 'Rajasthan / Gujarat', zone: 'West Zone', days: 4 },
  '4': { state: 'Maharashtra / Goa / MP', zone: 'West Zone', days: 4 },
  '5': { state: 'Andhra / Telangana / Karnataka', zone: 'South Zone', days: 4 },
  '6': { state: 'Tamil Nadu / Kerala', zone: 'South Zone', days: 4 },
  '7': { state: 'West Bengal / Odisha / East', zone: 'East Zone', days: 5 },
  '8': { state: 'Bihar / Jharkhand', zone: 'East Zone', days: 5 },
  '9': { state: 'Army Postal Service', zone: 'Special Zone', days: 7 },
};

export function checkPincodeServiceability(rawCode: string): PincodeCheck {
  const pincode = rawCode.trim();
  if (!/^[1-9][0-9]{5}$/.test(pincode)) {
    return {
      pincode,
      serviceable: false,
      city: '',
      state: '',
      zone: '',
      estimatedDays: 0,
      deliveryDateLabel: '',
      codAvailable: false,
      expressAvailable: false,
      easyExchangeDays: 14,
      message: 'Please enter a valid 6-digit Indian pincode.',
    };
  }

  const prefix = pincode.slice(0, 3);
  const match = PINCODE_PREFIX_DB[prefix];
  const region = REGION_DIGIT_MAP[pincode[0]];

  const estimatedDays = match ? match.days : region?.days ?? 5;
  const city = match ? match.city : 'Serviceable City';
  const state = match ? match.state : region?.state ?? 'India';
  const zone = match ? match.zone : region?.zone ?? 'Standard';
  const codAvailable = match ? match.cod : pincode[0] !== '9';
  const expressAvailable = match ? match.express : false;

  const eta = new Date();
  eta.setDate(eta.getDate() + estimatedDays);
  const deliveryDateLabel = eta.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  return {
    pincode,
    serviceable: true,
    city,
    state,
    zone,
    estimatedDays,
    deliveryDateLabel,
    codAvailable,
    expressAvailable,
    easyExchangeDays: 14,
    message: `Delivery to ${city} by ${deliveryDateLabel}`,
  };
}
