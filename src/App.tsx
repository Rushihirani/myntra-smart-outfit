import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api.ts';
import { AdminSection } from './components/AdminSection.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CatalogSection, type CatalogFilters } from './components/CatalogSection.tsx';
import { Footer } from './components/Footer.tsx';
import { Header, type ActiveTab } from './components/Header.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import { InsightsSection } from './components/InsightsSection.tsx';
import {
  OutfitBuilderSection,
  type OutfitDraft,
} from './components/OutfitBuilderSection.tsx';
import { ProductModal } from './components/ProductModal.tsx';
import { SizeStudioSection } from './components/SizeStudioSection.tsx';
import { WishlistDrawer } from './components/WishlistDrawer.tsx';
import { fetchRemoteCatalogState, mergeCatalogProducts } from './lib/catalogStore.ts';
import type {
  CartResponse,
  Category,
  FitRating,
  Occasion,
  Order,
  PopulatedOutfit,
  Product,
  RecommendedProduct,
  SizeCode,
  StoreInsights,
  UserProfile,
} from './types.ts';

const EMPTY_CART: CartResponse = {
  items: [],
  subtotal: 0,
  discountAmount: 0,
  appliedCoupon: null,
  bestCouponCode: null,
  shippingFee: 0,
  total: 0,
  freeShippingThreshold: 1999,
  itemCount: 0,
};

const DEFAULT_PROFILE: UserProfile = {
  id: 'usr-demo',
  name: 'Rohan Sharma',
  heightCm: 176,
  weightKg: 72,
  preferredFit: 'Regular',
  updatedAt: new Date().toISOString(),
};

const DEFAULT_FILTERS: CatalogFilters = {
  category: 'All',
  occasion: 'All',
  size: '',
  maxPrice: 7000,
  q: '',
  sort: 'featured',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('catalog');
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [filters, setFilters] = useState<CatalogFilters>(DEFAULT_FILTERS);

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [quickRec, setQuickRec] = useState<{ size: SizeCode; pct: number } | null>(null);
  const [savedOutfits, setSavedOutfits] = useState<PopulatedOutfit[]>([]);
  const [cart, setCart] = useState<CartResponse>(EMPTY_CART);
  const [orders, setOrders] = useState<Order[]>([]);
  const [insights, setInsights] = useState<StoreInsights | null>(null);

  const [draft, setDraft] = useState<OutfitDraft>({
    top: null,
    bottom: null,
    footwear: null,
    accessory: null,
  });

  const [inspectedProduct, setInspectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [wishlistProducts, setWishlistProducts] = useState<Product[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<Product[]>([]);
  const [forYou, setForYou] = useState<RecommendedProduct[]>([]);
  const [trending, setTrending] = useState<RecommendedProduct[]>([]);
  const [shareBanner, setShareBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [remoteImages, setRemoteImages] = useState<Record<string, string>>({});
  const [deletedRemoteIds, setDeletedRemoteIds] = useState<Set<string>>(() => new Set());
  const [remoteProducts, setRemoteProducts] = useState<Product[]>([]);

  const wishlistIds = useMemo(
    () => new Set(wishlistProducts.map((p) => p.id)),
    [wishlistProducts]
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2600);
  }, []);

  const refreshRecommendations = useCallback(
    async (imgOverride?: Record<string, string>) => {
      const map = imgOverride ?? remoteImages;
      const attach = (p: Product): Product => (map[p.id] ? { ...p, imageUrl: map[p.id] } : p);
      try {
        const [fyRes, trRes] = await Promise.all([
          api.getForYouRecommendations(6),
          api.getTrendingRecommendations(6),
        ]);
        setForYou(fyRes.items.map((r) => ({ ...r, product: attach(r.product) })));
        setTrending(trRes.items.map((r) => ({ ...r, product: attach(r.product) })));
      } catch {
        // Ignore secondary refresh failure
      }
    },
    [remoteImages]
  );

  // Initial data load
  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const [
          prodRes,
          remoteState,
          profRes,
          outRes,
          cartRes,
          ordRes,
          insRes,
          wishRes,
          rvRes,
          fyRes,
          trRes,
        ] = await Promise.all([
          api.getProducts({}),
          fetchRemoteCatalogState().catch(() => ({ products: [] as Product[], deletedIds: new Set<string>() })),
          api.getProfile(),
          api.getOutfits(),
          api.getCart(),
          api.getOrders(),
          api.getInsights(),
          api.getWishlist(),
          api.getRecentlyViewed(),
          api.getForYouRecommendations(6),
          api.getTrendingRecommendations(6),
        ]);

        if (!active) return;

        const imgMap: Record<string, string> = {};
        for (const rp of remoteState.products) {
          if (rp.imageUrl) imgMap[rp.id] = rp.imageUrl;
        }
        setRemoteImages(imgMap);
        setDeletedRemoteIds(remoteState.deletedIds);
        setRemoteProducts(remoteState.products);

        const merged = mergeCatalogProducts(
          prodRes.products,
          remoteState.products,
          remoteState.deletedIds
        );

        const attachImg = (p: Product): Product =>
          imgMap[p.id] ? { ...p, imageUrl: imgMap[p.id] } : p;

        setAllProducts(merged);
        setCatalogProducts(merged);
        setProfile(profRes.profile);
        setSavedOutfits(
          outRes.outfits.map((o) => ({
            ...o,
            items: {
              top: o.items.top ? attachImg(o.items.top) : null,
              bottom: o.items.bottom ? attachImg(o.items.bottom) : null,
              footwear: o.items.footwear ? attachImg(o.items.footwear) : null,
              accessory: o.items.accessory ? attachImg(o.items.accessory) : null,
            },
          }))
        );
        setCart({
          ...cartRes,
          items: cartRes.items.map((item) => ({
            ...item,
            product: attachImg(item.product),
          })),
        });
        setOrders(ordRes.orders);
        setInsights(insRes.insights);
        setWishlistProducts(wishRes.products.map(attachImg));
        setRecentlyViewed(rvRes.products.map(attachImg));
        setForYou(fyRes.items.map((r) => ({ ...r, product: attachImg(r.product) })));
        setTrending(trRes.items.map((r) => ({ ...r, product: attachImg(r.product) })));

        // Pre-populate a tasteful starter look in the Outfit Builder
        const firstOutfit = outRes.outfits[0];
        if (firstOutfit) {
          setDraft({
            top: firstOutfit.items.top,
            bottom: firstOutfit.items.bottom,
            footwear: firstOutfit.items.footwear,
            accessory: firstOutfit.items.accessory,
          });
        }

        // Check URL for shared outfit slug (?outfit=...)
        const urlParams = new URLSearchParams(window.location.search);
        const sharedSlug = urlParams.get('outfit');
        if (sharedSlug) {
          try {
            const shared = await api.getOutfitBySlug(sharedSlug);
            if (active && shared.outfit) {
              setDraft({
                top: shared.outfit.items.top,
                bottom: shared.outfit.items.bottom,
                footwear: shared.outfit.items.footwear,
                accessory: shared.outfit.items.accessory,
              });
              setShareBanner(shared.outfit.name);
              setActiveTab('lookbook');
            }
          } catch {
            // Invalid slug; ignore silently
          }
        }
      } catch {
        showToast('Could not reach the store server. Please refresh.');
      } finally {
        if (active) setCatalogLoading(false);
      }
    }
    boot();
    return () => {
      active = false;
    };
  }, [showToast]);

  // Quick baseline size recommendation for hero strip
  useEffect(() => {
    let active = true;
    api
      .getSizeRecommendation({
        heightCm: profile.heightCm,
        weightKg: profile.weightKg,
        preferredFit: profile.preferredFit,
      })
      .then((res) => {
        if (active) {
          setQuickRec({
            size: res.recommendation.recommendedSize,
            pct: res.recommendation.confidencePct,
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile.heightCm, profile.weightKg, profile.preferredFit]);

  // Filtered catalog fetch
  useEffect(() => {
    let active = true;
    setCatalogLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.getProducts({
          category: filters.category,
          occasion: filters.occasion,
          size: filters.size,
          maxPrice: filters.maxPrice < 7000 ? filters.maxPrice : undefined,
          q: filters.q,
          sort: filters.sort,
        });
        if (active) {
          const isUnfiltered =
            filters.category === 'All' &&
            filters.occasion === 'All' &&
            !filters.size &&
            filters.maxPrice >= 7000 &&
            !filters.q.trim() &&
            filters.sort === 'featured';
          const list = isUnfiltered
            ? mergeCatalogProducts(res.products, remoteProducts, deletedRemoteIds)
            : res.products
                .filter((p) => !deletedRemoteIds.has(p.id))
                .map((p) => (remoteImages[p.id] ? { ...p, imageUrl: remoteImages[p.id] } : p));
          setCatalogProducts(list);
        }
      } catch {
        // Leave existing list displayed
      } finally {
        if (active) setCatalogLoading(false);
      }
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [filters, deletedRemoteIds, remoteImages, remoteProducts]);

  const outfitIds = useMemo(() => {
    const set = new Set<string>();
    if (draft.top) set.add(draft.top.id);
    if (draft.bottom) set.add(draft.bottom.id);
    if (draft.footwear) set.add(draft.footwear.id);
    if (draft.accessory) set.add(draft.accessory.id);
    return set;
  }, [draft]);

  const handleSelectSlotItem = useCallback((category: Category, product: Product | null) => {
    const key = category.toLowerCase() as keyof OutfitDraft;
    setDraft((prev) => ({ ...prev, [key]: product }));
  }, []);

  const handleAddToOutfitFromCatalog = useCallback(
    (product: Product) => {
      handleSelectSlotItem(product.category, product);
      showToast(`Paired ${product.title} in your Lookbook.`);
    },
    [handleSelectSlotItem, showToast]
  );

  const handleSaveOutfit = useCallback(
    async (name: string, occasion: Occasion): Promise<PopulatedOutfit | null> => {
      const res = await api.createOutfit({
        name,
        occasion,
        topId: draft.top?.id ?? null,
        bottomId: draft.bottom?.id ?? null,
        footwearId: draft.footwear?.id ?? null,
        accessoryId: draft.accessory?.id ?? null,
      });
      setSavedOutfits((prev) => [res.outfit, ...prev]);
      const ins = await api.getInsights();
      setInsights(ins.insights);
      showToast(`Saved "${res.outfit.name}" to your lookbooks.`);
      return res.outfit;
    },
    [draft, showToast]
  );

  const handleLoadOutfit = useCallback(
    (outfit: PopulatedOutfit) => {
      setDraft({
        top: outfit.items.top,
        bottom: outfit.items.bottom,
        footwear: outfit.items.footwear,
        accessory: outfit.items.accessory,
      });
      setActiveTab('lookbook');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(`Loaded "${outfit.name}" onto your board.`);
    },
    [showToast]
  );

  const handleOpenOutfitBySlug = useCallback(
    async (slug: string) => {
      try {
        const res = await api.getOutfitBySlug(slug);
        handleLoadOutfit(res.outfit);
      } catch {
        showToast('Could not load that look.');
      }
    },
    [handleLoadOutfit, showToast]
  );

  const handleIncrementSave = useCallback(
    async (slug: string) => {
      const res = await api.saveOutfitCount(slug);
      setSavedOutfits((prev) =>
        prev.map((o) => (o.shareSlug === slug ? res.outfit : o))
      );
      const ins = await api.getInsights();
      setInsights(ins.insights);
      showToast(`Bookmarked "${res.outfit.name}".`);
    },
    [showToast]
  );

  const handleDeleteOutfit = useCallback(
    async (id: string) => {
      await api.deleteOutfit(id);
      setSavedOutfits((prev) => prev.filter((o) => o.id !== id));
      const ins = await api.getInsights();
      setInsights(ins.insights);
      showToast('Outfit removed.');
    },
    [showToast]
  );

  const handleSelectProduct = useCallback(
    (product: Product) => {
      setInspectedProduct(product);
      api
        .trackRecentlyViewed(product.id)
        .then((res) => {
          setRecentlyViewed(res.products);
          refreshRecommendations();
        })
        .catch(() => {});
    },
    [refreshRecommendations]
  );

  const attachCartImages = useCallback(
    (c: CartResponse): CartResponse => ({
      ...c,
      items: c.items.map((item) => ({
        ...item,
        product: remoteImages[item.product.id]
          ? { ...item.product, imageUrl: remoteImages[item.product.id] }
          : item.product,
      })),
    }),
    [remoteImages]
  );

  const handleToggleWishlist = useCallback(
    async (product: Product) => {
      try {
        const res = await api.toggleWishlist(product.id);
        setWishlistProducts(
          res.products.map((p) =>
            remoteImages[p.id] ? { ...p, imageUrl: remoteImages[p.id] } : p
          )
        );
        showToast(
          res.saved
            ? `Saved ${product.title} to your wishlist.`
            : `Removed ${product.title} from wishlist.`
        );
        refreshRecommendations();
      } catch {
        showToast('Could not update wishlist.');
      }
    },
    [refreshRecommendations, remoteImages, showToast]
  );

  const handleAddToBag = useCallback(
    async (payload: {
      productId: string;
      selectedSize: SizeCode;
      recommendedSize: SizeCode | null;
      fitConfidencePct: number | null;
    }) => {
      const updated = await api.addToCart(payload);
      setCart(attachCartImages(updated));
      showToast('Added item to your bag.');
      refreshRecommendations();
    },
    [attachCartImages, refreshRecommendations, showToast]
  );

  const handleAddEntireLookToBag = useCallback(
    async (items: Product[]) => {
      const fallbackSize: SizeCode = quickRec?.size ?? 'M';
      let latestCart = cart;
      for (const item of items) {
        const recRes = await api.getSizeRecommendation({
          heightCm: profile.heightCm,
          weightKg: profile.weightKg,
          preferredFit: profile.preferredFit,
          productId: item.id,
        });
        const rec = recRes.recommendation;
        const chosen: SizeCode =
          item.stock[rec.recommendedSize] > 0 ? rec.recommendedSize : fallbackSize;
        latestCart = await api.addToCart({
          productId: item.id,
          selectedSize: chosen,
          recommendedSize: rec.recommendedSize,
          fitConfidencePct: rec.confidencePct,
        });
      }
      setCart(attachCartImages(latestCart));
      setCartOpen(true);
      showToast(`Added ${items.length} pieces using your recommended sizes.`);
    },
    [
      attachCartImages,
      cart,
      profile.heightCm,
      profile.preferredFit,
      profile.weightKg,
      quickRec,
      showToast,
    ]
  );

  const handleUpdateQty = useCallback(
    async (id: string, quantity: number) => {
      const updated = await api.updateCartQty(id, quantity);
      setCart(attachCartImages(updated));
    },
    [attachCartImages]
  );

  const handleRemoveCartItem = useCallback(
    async (id: string) => {
      const updated = await api.removeCartItem(id);
      setCart(attachCartImages(updated));
    },
    [attachCartImages]
  );

  const handlePlaceOrder = useCallback(
    async (payload: {
      customerName: string;
      phone: string;
      address: string;
      postalCode: string;
      paymentMethod: 'COD' | 'UPI' | 'Card';
    }): Promise<Order> => {
      const res = await api.placeOrder(payload);
      setCart(res.cart);
      setOrders((prev) => [res.order, ...prev]);
      const [ins, prodRes] = await Promise.all([api.getInsights(), api.getProducts({})]);
      setInsights(ins.insights);
      setAllProducts(prodRes.products);
      setCatalogProducts((prev) =>
        prev.map((p) => prodRes.products.find((u) => u.id === p.id) ?? p)
      );
      refreshRecommendations();
      return res.order;
    },
    [refreshRecommendations]
  );

  const handleCancelOrder = useCallback(
    async (orderId: string) => {
      const res = await api.cancelOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setInsights(res.insights);
      const prodRes = await api.getProducts({});
      setAllProducts(prodRes.products);
      setCatalogProducts((prev) =>
        prev.map((p) => prodRes.products.find((u) => u.id === p.id) ?? p)
      );
      refreshRecommendations();
      showToast(`Cancelled order ${res.order.orderNumber} and restored stock.`);
    },
    [refreshRecommendations, showToast]
  );

  const handleSubmitFeedback = useCallback(
    async (
      orderId: string,
      payload: {
        productId: string;
        fitRating: FitRating;
        returnReason: string;
        note: string;
      }
    ) => {
      const res = await api.submitFeedback(orderId, payload);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setInsights(res.insights);
      showToast('Fit feedback saved to store insights.');
    },
    [showToast]
  );

  const handleCustomProductCreated = useCallback(
    (product: Product) => {
      setRemoteProducts((prev) => [product, ...prev.filter((p) => p.id !== product.id)]);
      if (product.imageUrl) {
        setRemoteImages((prev) => ({ ...prev, [product.id]: product.imageUrl! }));
      }
      setDeletedRemoteIds((prev) => {
        if (!prev.has(product.id)) return prev;
        const next = new Set(prev);
        next.delete(product.id);
        return next;
      });
      setAllProducts((prev) => [product, ...prev.filter((p) => p.id !== product.id)]);
      setCatalogProducts((prev) => [product, ...prev.filter((p) => p.id !== product.id)]);
      showToast(`Published "${product.title}" permanently.`);
    },
    [showToast]
  );

  const handleCustomProductDeleted = useCallback(
    async (id: string) => {
      setRemoteProducts((prev) => prev.filter((p) => p.id !== id));
      setRemoteImages((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setDeletedRemoteIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        return next;
      });
      setAllProducts((prev) => prev.filter((p) => p.id !== id));
      setCatalogProducts((prev) => prev.filter((p) => p.id !== id));
      setWishlistProducts((prev) => prev.filter((p) => p.id !== id));
      setRecentlyViewed((prev) => prev.filter((p) => p.id !== id));
      setDraft((prev) => ({
        top: prev.top?.id === id ? null : prev.top,
        bottom: prev.bottom?.id === id ? null : prev.bottom,
        footwear: prev.footwear?.id === id ? null : prev.footwear,
        accessory: prev.accessory?.id === id ? null : prev.accessory,
      }));
      if (inspectedProduct?.id === id) setInspectedProduct(null);
      try {
        const [cartRes, outRes, insRes] = await Promise.all([
          api.getCart(),
          api.getOutfits(),
          api.getInsights(),
        ]);
        setCart(cartRes);
        setSavedOutfits(outRes.outfits);
        setInsights(insRes.insights);
        refreshRecommendations();
      } catch {
        // Ignore secondary sync errors
      }
      showToast('Item permanently removed from catalog.');
    },
    [inspectedProduct?.id, refreshRecommendations, showToast]
  );

  const handleAdminProductUpdated = useCallback(
    async (updated: Product) => {
      setRemoteProducts((prev) => [updated, ...prev.filter((p) => p.id !== updated.id)]);
      if (updated.imageUrl) {
        setRemoteImages((prev) => ({ ...prev, [updated.id]: updated.imageUrl! }));
      } else {
        setRemoteImages((prev) => {
          if (!(updated.id in prev)) return prev;
          const next = { ...prev };
          delete next[updated.id];
          return next;
        });
      }
      setAllProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setCatalogProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setDraft((prev) => ({
        top: prev.top?.id === updated.id ? updated : prev.top,
        bottom: prev.bottom?.id === updated.id ? updated : prev.bottom,
        footwear: prev.footwear?.id === updated.id ? updated : prev.footwear,
        accessory: prev.accessory?.id === updated.id ? updated : prev.accessory,
      }));
      if (inspectedProduct?.id === updated.id) setInspectedProduct(updated);
      try {
        const [cartRes, outRes, insRes] = await Promise.all([
          api.getCart(),
          api.getOutfits(),
          api.getInsights(),
        ]);
        setCart(cartRes);
        setSavedOutfits(outRes.outfits);
        setInsights(insRes.insights);
      } catch {
        // Ignore secondary sync errors
      }
      showToast(`Saved "${updated.title}" permanently.`);
    },
    [inspectedProduct?.id, showToast]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#FBFBFB] text-[#111113]">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        cartCount={cart.itemCount}
        wishlistCount={wishlistProducts.length}
        onOpenCart={() => setCartOpen(true)}
        onOpenWishlist={() => setWishlistOpen(true)}
      />

      <main className="flex-1">
        {activeTab === 'catalog' && (
          <>
            <HeroSection
              profileFit={profile.preferredFit}
              profileHeight={profile.heightCm}
              profileWeight={profile.weightKg}
              quickRecommendedSize={quickRec?.size ?? null}
              quickConfidencePct={quickRec?.pct ?? null}
              insights={insights}
              onStartLookbook={() => {
                setActiveTab('lookbook');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenSizeStudio={() => {
                setActiveTab('sizing');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onBrowseCatalog={() => {
                document
                  .getElementById('catalog-grid')
                  ?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
            <CatalogSection
              products={catalogProducts}
              loading={catalogLoading}
              filters={filters}
              onChangeFilters={setFilters}
              onSelectProduct={handleSelectProduct}
              onAddToOutfit={handleAddToOutfitFromCatalog}
              outfitIds={outfitIds}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              forYou={forYou}
              trending={trending}
              recentlyViewed={recentlyViewed}
            />
          </>
        )}

        {activeTab === 'lookbook' && (
          <OutfitBuilderSection
            products={allProducts}
            draft={draft}
            savedOutfits={savedOutfits}
            activeShareBanner={shareBanner}
            onDismissShareBanner={() => setShareBanner(null)}
            onSelectSlotItem={handleSelectSlotItem}
            onSaveOutfit={handleSaveOutfit}
            onLoadOutfit={handleLoadOutfit}
            onIncrementSave={handleIncrementSave}
            onDeleteOutfit={handleDeleteOutfit}
            onAddEntireLookToBag={handleAddEntireLookToBag}
            onInspectProduct={handleSelectProduct}
          />
        )}

        {activeTab === 'sizing' && (
          <SizeStudioSection
            profile={profile}
            products={allProducts}
            onProfileSaved={(updated) => {
              setProfile(updated);
              showToast('Saved your sizing profile.');
            }}
            onInspectProduct={handleSelectProduct}
          />
        )}

        {activeTab === 'insights' && (
          <InsightsSection
            orders={orders}
            insights={insights}
            onSubmitFeedback={handleSubmitFeedback}
            onOpenOutfitBySlug={handleOpenOutfitBySlug}
            onCancelOrder={handleCancelOrder}
          />
        )}

        {activeTab === 'admin' && (
          <AdminSection
            products={allProducts}
            onProductCreated={handleCustomProductCreated}
            onProductUpdated={handleAdminProductUpdated}
            onProductDeleted={handleCustomProductDeleted}
            onInspectProduct={handleSelectProduct}
            onAddToOutfit={handleAddToOutfitFromCatalog}
          />
        )}
      </main>

      <Footer onSelectTab={setActiveTab} />

      <ProductModal
        product={inspectedProduct}
        profile={profile}
        inOutfit={inspectedProduct ? outfitIds.has(inspectedProduct.id) : false}
        wishlisted={inspectedProduct ? wishlistIds.has(inspectedProduct.id) : false}
        onClose={() => setInspectedProduct(null)}
        onAddToBag={handleAddToBag}
        onAddToOutfit={handleAddToOutfitFromCatalog}
        onToggleWishlist={handleToggleWishlist}
        onSelectProduct={handleSelectProduct}
        onProductUpdated={handleAdminProductUpdated}
        onProfileUpdated={setProfile}
      />

      <WishlistDrawer
        open={wishlistOpen}
        products={wishlistProducts}
        recommendedSize={quickRec?.size ?? null}
        onClose={() => setWishlistOpen(false)}
        onRemove={async (productId) => {
          const prod = wishlistProducts.find((p) => p.id === productId);
          if (prod) await handleToggleWishlist(prod);
        }}
        onMoveToBag={async (product, size) => {
          await handleAddToBag({
            productId: product.id,
            selectedSize: size,
            recommendedSize: quickRec?.size ?? null,
            fitConfidencePct: quickRec?.pct ?? null,
          });
          await handleToggleWishlist(product);
          setWishlistOpen(false);
          setCartOpen(true);
        }}
        onInspect={handleSelectProduct}
      />

      <CartDrawer
        open={cartOpen}
        cart={cart}
        defaultCustomerName={profile.name}
        recommendedSize={quickRec?.size ?? null}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveCartItem}
        onCartUpdated={setCart}
        onQuickAddProduct={async (product, size) => {
          await handleAddToBag({
            productId: product.id,
            selectedSize: size,
            recommendedSize: quickRec?.size ?? null,
            fitConfidencePct: quickRec?.pct ?? null,
          });
        }}
        onPlaceOrder={handlePlaceOrder}
        onGoToFeedback={() => {
          setActiveTab('insights');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Quiet Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 border border-[#111113] bg-[#111113] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
