export type Category = 'Top' | 'Bottom' | 'Footwear' | 'Accessory';
export type Occasion = 'Casual' | 'Ethnic' | 'Party' | 'Office';
export type SizeCode = 'S' | 'M' | 'L' | 'XL';
export type PreferredFit = 'Slim' | 'Regular' | 'Relaxed';
export type FitType = 'Runs Small' | 'True to Size' | 'Runs Large';
export type FitRating = 'Too Tight' | 'Just Right' | 'Too Loose';
export type GarmentKind =
  | 'overshirt'
  | 'kurta'
  | 'blazer'
  | 'shirt'
  | 'knit'
  | 'tshirt'
  | 'trouser'
  | 'denim'
  | 'churidar'
  | 'skirt'
  | 'loafer'
  | 'sneaker'
  | 'jutti'
  | 'watch'
  | 'belt'
  | 'tote';

export interface Product {
  id: string;
  sku: string;
  title: string;
  brand: string;
  category: Category;
  occasion: Occasion;
  price: number;
  mrp: number;
  fabric: string;
  colorName: string;
  colorHex: string;
  accentHex: string;
  fitType: FitType;
  garmentKind: GarmentKind;
  imageUrl?: string;
  hasUploadedImage?: boolean;
  stock: Record<SizeCode, number>;
  rating: number;
  reviewCount: number;
  description: string;
  careNote: string;
  isCustom?: boolean;
  createdAt?: string;
}

export interface AdminStatus {
  configuredByEnv: boolean;
  claimed: boolean;
  needsSetup: boolean;
  authenticated: boolean;
}

export type AvatarGender = 'Men' | 'Women' | 'Neutral';

export interface UserProfile {
  id: string;
  name: string;
  heightCm: number;
  weightKg: number;
  preferredFit: PreferredFit;
  avatarGender?: AvatarGender;
  avatarSkinTone?: string;
  updatedAt: string;
}

export interface Outfit {
  id: string;
  shareSlug: string;
  name: string;
  occasion: Occasion;
  topId: string | null;
  bottomId: string | null;
  footwearId: string | null;
  accessoryId: string | null;
  totalPrice: number;
  savesCount: number;
  createdBy: string;
  createdAt: string;
}

export interface PopulatedOutfit extends Outfit {
  items: {
    top: Product | null;
    bottom: Product | null;
    footwear: Product | null;
    accessory: Product | null;
  };
}

export interface SizeRecommendation {
  recommendedSize: SizeCode;
  confidencePct: number;
  altSize: SizeCode;
  altConfidencePct: number;
  breakdown: Record<SizeCode, number>;
  fitNote: string;
  productFitType: FitType;
  bodyIndex: {
    bmi: number;
    estimatedChestCm: number;
    estimatedWaistCm: number;
  };
}

export interface CartItem {
  id: string;
  productId: string;
  selectedSize: SizeCode;
  recommendedSize: SizeCode | null;
  fitConfidencePct: number | null;
  quantity: number;
  addedAt: string;
}

export interface PopulatedCartItem extends CartItem {
  product: Product;
  lineTotal: number;
}

export interface CartResponse {
  items: PopulatedCartItem[];
  subtotal: number;
  discountAmount: number;
  appliedCoupon: string | null;
  bestCouponCode: string | null;
  shippingFee: number;
  total: number;
  freeShippingThreshold: number;
  itemCount: number;
}

export interface OrderItem {
  productId: string;
  title: string;
  brand: string;
  category: Category;
  selectedSize: SizeCode;
  recommendedSize: SizeCode | null;
  fitConfidencePct: number | null;
  unitPrice: number;
  quantity: number;
}

export interface FitFeedback {
  id: string;
  orderId: string;
  productId: string;
  productTitle: string;
  brand: string;
  category: Category;
  selectedSize: SizeCode;
  recommendedSize: SizeCode | null;
  fitRating: FitRating;
  returnReason: string;
  note: string;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  address: string;
  postalCode: string;
  paymentMethod: 'COD' | 'UPI' | 'Card';
  items: OrderItem[];
  subtotal: number;
  discountAmount?: number;
  couponCode?: string | null;
  shippingFee: number;
  total: number;
  status: 'Confirmed' | 'Preparing Shipment' | 'Cancelled';
  placedAt: string;
  feedbackSubmitted: Record<string, boolean>;
}

export interface Coupon {
  code: string;
  title: string;
  description: string;
  discountType: 'percent' | 'flat' | 'freeship';
  value: number;
  maxDiscount: number;
  minSubtotal: number;
  occasionScope?: Occasion;
  categoryScope?: Category;
  active: boolean;
}

export interface EvaluatedCoupon extends Coupon {
  eligible: boolean;
  estimatedSavings: number;
  reason: string;
  isBest: boolean;
}

export interface PincodeCheck {
  pincode: string;
  serviceable: boolean;
  city: string;
  state: string;
  zone: string;
  estimatedDays: number;
  deliveryDateLabel: string;
  codAvailable: boolean;
  expressAvailable: boolean;
  easyExchangeDays: number;
  message: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  fitRating: FitRating;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface ProductReviewSummary {
  productId: string;
  averageRating: number;
  totalReviews: number;
  starCounts: Record<1 | 2 | 3 | 4 | 5, number>;
  fitBreakdown: {
    tooTightPct: number;
    justRightPct: number;
    tooLoosePct: number;
    totalFitReports: number;
  };
  reviews: ProductReview[];
}

export interface RecommendedProduct {
  product: Product;
  score: number;
  reason: string;
}

export interface ProductRecommendations {
  similar: RecommendedProduct[];
  completeTheLook: RecommendedProduct[];
  boughtTogether: RecommendedProduct[];
}

export interface SearchSuggestions {
  query: string;
  trendingSearches: string[];
  brands: string[];
  categories: Category[];
  occasions: Occasion[];
  fabrics: string[];
  products: Array<{
    id: string;
    title: string;
    brand: string;
    category: Category;
    price: number;
    imageUrl?: string;
    colorHex: string;
    garmentKind: GarmentKind;
  }>;
}

export interface StoreInsights {
  summary: {
    totalOrders: number;
    totalFeedbackCount: number;
    justRightRatePct: number;
    returnIntentRatePct: number;
    totalOutfitSaves: number;
  };
  mostSavedOutfits: Array<{
    id: string;
    shareSlug: string;
    name: string;
    occasion: Occasion;
    totalPrice: number;
    savesCount: number;
    itemCount: number;
  }>;
  topSizingIssues: Array<{
    productId: string;
    title: string;
    brand: string;
    category: Category;
    fitType: FitType;
    tightCount: number;
    looseCount: number;
    justRightCount: number;
    totalReports: number;
    dominantIssue: 'Too Tight' | 'Too Loose' | 'Balanced';
  }>;
  returnReasons: Array<{
    reason: string;
    count: number;
    pct: number;
  }>;
  categoryFitRates: Array<{
    category: Category;
    justRightPct: number;
    reports: number;
  }>;
}
