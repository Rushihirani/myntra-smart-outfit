import type {
  AdminStatus,
  CartResponse,
  Category,
  FitRating,
  FitType,
  GarmentKind,
  Occasion,
  Order,
  PopulatedOutfit,
  PreferredFit,
  Product,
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

  getProfile(): Promise<{ profile: UserProfile }> {
    return request('/api/profile');
  },

  updateProfile(payload: {
    name?: string;
    heightCm: number;
    weightKg: number;
    preferredFit: PreferredFit;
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

  deleteCustomProduct(token: string, id: string): Promise<{ ok: boolean }> {
    return request(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  },
};
