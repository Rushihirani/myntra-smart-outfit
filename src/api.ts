import type {
  AdminStatus,
  AvatarGender,
  CartResponse,
  Category,
  EvaluatedCoupon,
  FitRating,
  FitType,
  GarmentKind,
  Occasion,
  Order,
  PincodeCheck,
  PopulatedOutfit,
  PreferredFit,
  Product,
  ProductRecommendations,
  ProductReview,
  ProductReviewSummary,
  RecommendedProduct,
  SearchSuggestions,
  SizeCode,
  SizeRecommendation,
  StoreInsights,
  UserProfile,
} from './types.ts';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const { headers, ...rest } = options ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(headers ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getProducts(params: {
    category?: string;
    occasion?: string;
    size?: string;
    minPrice?: number;
    maxPrice?: number;
    q?: string;
    sort?: string;
  }): Promise<{ products: Product[]; total: number }> {
    const qs = new URLSearchParams();
    if (params.category && params.category !== 'All') qs.set('category', params.category);
    if (params.occasion && params.occasion !== 'All') qs.set('occasion', params.occasion);
    if (params.size) qs.set('size', params.size);
    if (params.minPrice && params.minPrice > 0) qs.set('minPrice', String(params.minPrice));
    if (params.maxPrice && params.maxPrice > 0) qs.set('maxPrice', String(params.maxPrice));
    if (params.q?.trim()) qs.set('q', params.q.trim());
    if (params.sort) qs.set('sort', params.sort);
    const query = qs.toString();
    return request(`/api/products${query ? `?${query}` : ''}`);
  },

  refreshCatalog(): Promise<{ synced: boolean; productsCount: number }> {
    return request('/api/catalog/refresh', {
      method: 'POST',
    });
  },

  getProfile(): Promise<{ profile: UserProfile }> {
    return request('/api/profile');
  },

  updateProfile(payload: {
    name?: string;
    heightCm: number;
    weightKg: number;
    preferredFit: PreferredFit;
    avatarGender?: AvatarGender;
    avatarSkinTone?: string;
  }): Promise<{ profile: UserProfile }> {
    return request('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  getSizeRecommendation(payload: {
    heightCm: number;
    weightKg: number;
    preferredFit: PreferredFit;
    productId?: string;
  }): Promise<{ recommendation: SizeRecommendation }> {
    return request('/api/size-recommend', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getOutfits(): Promise<{ outfits: PopulatedOutfit[] }> {
    return request('/api/outfits');
  },

  getOutfitBySlug(slug: string): Promise<{ outfit: PopulatedOutfit }> {
    return request(`/api/outfits/${encodeURIComponent(slug)}`);
  },

  createOutfit(payload: {
    name: string;
    occasion: Occasion;
    topId: string | null;
    bottomId: string | null;
    footwearId: string | null;
    accessoryId: string | null;
  }): Promise<{ outfit: PopulatedOutfit }> {
    return request('/api/outfits', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  saveOutfitCount(slug: string): Promise<{ outfit: PopulatedOutfit }> {
    return request(`/api/outfits/${encodeURIComponent(slug)}/save`, {
      method: 'POST',
    });
  },

  deleteOutfit(id: string): Promise<{ ok: boolean }> {
    return request(`/api/outfits/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getCart(): Promise<CartResponse> {
    return request('/api/cart');
  },

  addToCart(payload: {
    productId: string;
    selectedSize: SizeCode;
    recommendedSize?: SizeCode | null;
    fitConfidencePct?: number | null;
    quantity?: number;
  }): Promise<CartResponse> {
    return request('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateCartQty(id: string, quantity: number): Promise<CartResponse> {
    return request(`/api/cart/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    });
  },

  removeCartItem(id: string): Promise<CartResponse> {
    return request(`/api/cart/items/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getOrders(): Promise<{ orders: Order[] }> {
    return request('/api/orders');
  },

  placeOrder(payload: {
    customerName: string;
    phone: string;
    address: string;
    postalCode: string;
    paymentMethod: 'COD' | 'UPI' | 'Card';
  }): Promise<{ order: Order; cart: CartResponse }> {
    return request('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  submitFeedback(
    orderId: string,
    payload: {
      productId: string;
      fitRating: FitRating;
      returnReason: string;
      note: string;
    }
  ): Promise<{ order: Order; insights: StoreInsights }> {
    return request(`/api/orders/${encodeURIComponent(orderId)}/feedback`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getInsights(): Promise<{ insights: StoreInsights }> {
    return request('/api/insights');
  },

  getSearchSuggestions(q: string): Promise<SearchSuggestions> {
    const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    return request(`/api/search/suggest${qs}`);
  },

  getForYouRecommendations(limit = 6): Promise<{ items: RecommendedProduct[] }> {
    return request(`/api/recommendations/for-you?limit=${limit}`);
  },

  getTrendingRecommendations(limit = 6): Promise<{ items: RecommendedProduct[] }> {
    return request(`/api/recommendations/trending?limit=${limit}`);
  },

  getProductRecommendations(productId: string): Promise<ProductRecommendations> {
    return request(`/api/products/${encodeURIComponent(productId)}/recommendations`);
  },

  getWishlist(): Promise<{ ids: string[]; products: Product[] }> {
    return request('/api/wishlist');
  },

  toggleWishlist(
    productId: string
  ): Promise<{ saved: boolean; ids: string[]; products: Product[] }> {
    return request('/api/wishlist/toggle', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    });
  },

  getRecentlyViewed(): Promise<{ products: Product[] }> {
    return request('/api/recently-viewed');
  },

  trackRecentlyViewed(productId: string): Promise<{ products: Product[] }> {
    return request('/api/recently-viewed', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    });
  },

  checkPincode(code: string): Promise<PincodeCheck> {
    return request(`/api/pincode/${encodeURIComponent(code.trim())}`);
  },

  getProductReviews(productId: string): Promise<ProductReviewSummary> {
    return request(`/api/products/${encodeURIComponent(productId)}/reviews`);
  },

  submitProductReview(
    productId: string,
    payload: {
      authorName: string;
      rating: number;
      fitRating: FitRating;
      title: string;
      comment: string;
    }
  ): Promise<{ review: ProductReview; product: Product }> {
    return request(`/api/products/${encodeURIComponent(productId)}/reviews`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getCoupons(): Promise<{
    coupons: EvaluatedCoupon[];
    appliedCoupon: string | null;
    bestCouponCode: string | null;
  }> {
    return request('/api/coupons');
  },

  applyCoupon(code: string): Promise<{ cart: CartResponse; message: string }> {
    return request('/api/cart/coupon', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  removeCoupon(): Promise<{ cart: CartResponse }> {
    return request('/api/cart/coupon', {
      method: 'DELETE',
    });
  },

  getCartSuggestions(): Promise<{ items: RecommendedProduct[] }> {
    return request('/api/cart/suggestions');
  },

  cancelOrder(orderId: string): Promise<{ order: Order; insights: StoreInsights }> {
    return request(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
    });
  },

  getAdminStatus(token?: string | null): Promise<AdminStatus> {
    return request('/api/admin/status', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  },

  claimAdmin(passcode: string): Promise<{ token: string; status: AdminStatus }> {
    return request('/api/admin/claim', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    });
  },

  loginAdmin(passcode: string): Promise<{ token: string; status: AdminStatus }> {
    return request('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    });
  },

  logoutAdmin(token: string): Promise<{ ok: boolean }> {
    return request('/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  uploadAdminImage(token: string, dataUrl: string): Promise<{ imageUrl: string }> {
    return request('/api/admin/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ dataUrl }),
    });
  },

  createCustomProduct(
    token: string,
    payload: {
      sku?: string;
      title: string;
      brand: string;
      category: Category;
      occasion: Occasion;
      fitType: FitType;
      price: number;
      mrp: number;
      fabric: string;
      colorName: string;
      colorHex: string;
      accentHex: string;
      garmentKind?: GarmentKind;
      imageUrl?: string;
      stock: Record<SizeCode, number>;
      rating?: number;
      reviewCount?: number;
      description: string;
      careNote: string;
    }
  ): Promise<{ product: Product }> {
    return request('/api/admin/products', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  },

  updateAdminProduct(
    token: string,
    id: string,
    payload: {
      sku?: string;
      title: string;
      brand: string;
      category: Category;
      occasion: Occasion;
      fitType: FitType;
      price: number;
      mrp: number;
      fabric: string;
      colorName: string;
      colorHex: string;
      accentHex: string;
      garmentKind?: GarmentKind;
      imageUrl?: string;
      stock: Record<SizeCode, number>;
      rating?: number;
      reviewCount?: number;
      description: string;
      careNote: string;
    }
  ): Promise<{ product: Product }> {
    return request(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  },

  deleteCustomProduct(token: string, id: string): Promise<{ ok: boolean }> {
    return request(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  },
};
