import { Check, Heart, Layers, Search, SlidersHorizontal, Sparkles, TrendingUp, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api.ts';
import { formatINR } from '../format.ts';
import type {
  Category,
  Occasion,
  Product,
  RecommendedProduct,
  SearchSuggestions,
  SizeCode,
} from '../types.ts';
import { GarmentVisual } from './GarmentVisual.tsx';

export interface CatalogFilters {
  category: 'All' | Category;
  occasion: 'All' | Occasion;
  size: '' | SizeCode;
  maxPrice: number;
  q: string;
  sort: 'featured' | 'price-asc' | 'price-desc' | 'rating';
}

interface CatalogSectionProps {
  products: Product[];
  loading: boolean;
  filters: CatalogFilters;
  onChangeFilters: (next: CatalogFilters) => void;
  onSelectProduct: (product: Product) => void;
  onAddToOutfit: (product: Product) => void;
  outfitIds: Set<string>;
  wishlistIds: Set<string>;
  onToggleWishlist: (product: Product) => void;
  forYou: RecommendedProduct[];
  trending: RecommendedProduct[];
  recentlyViewed: Product[];
}

const CATEGORIES: Array<'All' | Category> = ['All', 'Top', 'Bottom', 'Footwear', 'Accessory'];
const OCCASIONS: Array<'All' | Occasion> = ['All', 'Casual', 'Ethnic', 'Party', 'Office'];
const SIZES: SizeCode[] = ['S', 'M', 'L', 'XL'];

export function CatalogSection({
  products,
  loading,
  filters,
  onChangeFilters,
  onSelectProduct,
  onAddToOutfit,
  outfitIds,
  wishlistIds,
  onToggleWishlist,
  forYou,
  trending,
  recentlyViewed,
}: CatalogSectionProps) {
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestions | null>(null);
  const [recTab, setRecTab] = useState<'for-you' | 'trending'>('for-you');
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!suggestOpen) return;
    let active = true;
    const timer = window.setTimeout(() => {
      api
        .getSearchSuggestions(filters.q)
        .then((res) => {
          if (active) setSuggestions(res);
        })
        .catch(() => {});
    }, 100);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [filters.q, suggestOpen]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const hasActiveFilters =
    filters.category !== 'All' ||
    filters.occasion !== 'All' ||
    filters.size !== '' ||
    filters.maxPrice < 7000 ||
    filters.q.trim() !== '';

  const resetFilters = () => {
    onChangeFilters({
      category: 'All',
      occasion: 'All',
      size: '',
      maxPrice: 7000,
      q: '',
      sort: 'featured',
    });
  };

  const activeRecs = recTab === 'for-you' ? forYou : trending;

  return (
    <section id="catalog-grid" className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      {/* Section Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-6 lg:flex-row lg:items-end">
        <div>
          <h2 className="font-editorial text-[clamp(1.75rem,3vw,2.4rem)] font-bold tracking-[-0.025em] text-[#111113]">
            Curated Catalog
          </h2>
          <p className="mt-1 text-sm text-[#5C5C66]">
            Filter by category, occasion, budget, or available size. Click any item to check your size confidence.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
          <div ref={searchBoxRef} className="relative w-full sm:w-64 lg:w-80">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5C5C66]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filters.q}
              onFocus={() => setSuggestOpen(true)}
              onChange={(e) => {
                setSuggestOpen(true);
                onChangeFilters({ ...filters, q: e.target.value });
              }}
              placeholder="Search brand, fabric, piece…"
              aria-label="Search products"
              className="h-11 w-full border border-[#E4E4E7] bg-white pr-3 pl-9 text-sm text-[#111113] placeholder:text-[#8E8E98] focus:border-[#111113] focus:outline-none sm:h-10"
            />

            {/* Live Autocomplete Dropdown */}
            {suggestOpen && suggestions && (
              <div className="absolute top-full right-0 left-0 z-30 mt-1 border border-[#111113] bg-white shadow-xl">
                {suggestions.products.length > 0 && (
                  <div className="border-b border-[#E4E4E7] p-2">
                    <div className="px-2 pb-1.5 font-mono text-[10px] tracking-wide text-[#8E8E98] uppercase">
                      {filters.q.trim() ? 'Matching pieces' : 'Trending now'}
                    </div>
                    {suggestions.products.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSuggestOpen(false);
                          const full =
                            products.find((p) => p.id === item.id) ??
                            forYou.find((r) => r.product.id === item.id)?.product ??
                            trending.find((r) => r.product.id === item.id)?.product;
                          if (full) {
                            onSelectProduct(full);
                          } else {
                            onChangeFilters({ ...filters, q: item.title });
                          }
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-1.5 text-left hover:bg-[#F3F3F5]"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-[#111113]">
                            {item.title}
                          </div>
                          <div className="text-[10.5px] text-[#5C5C66]">
                            {item.brand} · {item.category}
                          </div>
                        </div>
                        <span className="font-mono text-xs text-[#111113] tabular-nums shrink-0">
                          {formatINR(item.price)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {(suggestions.brands.length > 0 ||
                  suggestions.occasions.length > 0 ||
                  suggestions.trendingSearches.length > 0) && (
                  <div className="space-y-2 p-3">
                    {suggestions.brands.length > 0 && (
                      <div>
                        <div className="font-mono text-[10px] tracking-wide text-[#8E8E98] uppercase">
                          Brands
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                          {suggestions.brands.map((brand) => (
                            <button
                              key={brand}
                              type="button"
                              onClick={() => {
                                onChangeFilters({ ...filters, q: brand });
                                setSuggestOpen(false);
                              }}
                              className="cursor-pointer text-xs font-medium text-[#111113] hover:text-[#C81E51]"
                            >
                              {brand}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {suggestions.occasions.length > 0 && (
                      <div>
                        <div className="font-mono text-[10px] tracking-wide text-[#8E8E98] uppercase">
                          Occasions
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                          {suggestions.occasions.map((occ) => (
                            <button
                              key={occ}
                              type="button"
                              onClick={() => {
                                onChangeFilters({ ...filters, occasion: occ, q: '' });
                                setSuggestOpen(false);
                              }}
                              className="cursor-pointer text-xs font-medium text-[#C81E51] hover:underline"
                            >
                              {occ}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {suggestions.trendingSearches.length > 0 && (
                      <div>
                        <div className="font-mono text-[10px] tracking-wide text-[#8E8E98] uppercase">
                          Popular searches
                        </div>
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                          {suggestions.trendingSearches.map((term) => (
                            <button
                              key={term}
                              type="button"
                              onClick={() => {
                                onChangeFilters({ ...filters, q: term });
                                setSuggestOpen(false);
                              }}
                              className="cursor-pointer text-xs text-[#5C5C66] hover:text-[#111113]"
                            >
                              {term}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <select
            value={filters.sort}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                sort: e.target.value as CatalogFilters['sort'],
              })
            }
            aria-label="Sort products"
            className="h-11 w-full cursor-pointer border border-[#E4E4E7] bg-white px-3 text-sm text-[#111113] focus:border-[#111113] focus:outline-none sm:h-10 sm:w-auto"
          >
            <option value="featured">Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="rating">Top Rated</option>
          </select>
        </div>
      </div>

      {/* Responsive Filter Toolbar */}
      <div className="flex flex-col gap-4 border-b border-[#E4E4E7] py-4 sm:py-5 xl:flex-row xl:items-center xl:justify-between">
        {/* Category Segmented Bar (single-line scrollable on mobile) */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <span className="text-xs font-medium text-[#5C5C66] shrink-0">Category</span>
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto bg-[#F3F3F5] p-1">
            {CATEGORIES.map((cat) => {
              const active = filters.category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, category: cat })}
                  className={`min-h-[34px] cursor-pointer px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#111113] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[#5C5C66] hover:text-[#111113]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Occasion, Size & Budget */}
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-3">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
            <span className="text-xs font-medium text-[#5C5C66] shrink-0">Occasion</span>
            {OCCASIONS.map((occ) => {
              const active = filters.occasion === occ;
              return (
                <button
                  key={occ}
                  type="button"
                  onClick={() => onChangeFilters({ ...filters, occasion: occ })}
                  className={`min-h-[34px] cursor-pointer border-b-[2px] px-1.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#C81E51] text-[#C81E51]'
                      : 'border-transparent text-[#5C5C66] hover:text-[#111113]'
                  }`}
                >
                  {occ}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
            <div className="flex items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-[#5C5C66]">Size</span>
              {SIZES.map((sz) => {
                const active = filters.size === sz;
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() =>
                      onChangeFilters({ ...filters, size: active ? '' : sz })
                    }
                    className={`h-9 w-9 cursor-pointer border font-mono text-xs font-medium transition-colors sm:h-8 sm:w-8 ${
                      active
                        ? 'border-[#111113] bg-[#111113] text-white'
                        : 'border-[#E4E4E7] bg-white text-[#111113] hover:border-[#111113]'
                    }`}
                    aria-pressed={active}
                  >
                    {sz}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <label
                htmlFor="budget-slider"
                className="flex items-center gap-1.5 text-xs font-medium text-[#5C5C66] whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Max</span>
                <span className="font-mono text-[#111113] tabular-nums">
                  {formatINR(filters.maxPrice)}
                </span>
              </label>
              <input
                id="budget-slider"
                type="range"
                min={1000}
                max={7000}
                step={250}
                value={filters.maxPrice}
                onChange={(e) =>
                  onChangeFilters({ ...filters, maxPrice: Number(e.target.value) })
                }
                className="atelier-range w-full flex-1 sm:w-32 sm:flex-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Results Bar */}
      <div className="flex items-center justify-between py-4 text-xs text-[#5C5C66]">
        <span className="font-mono tabular-nums">
          {loading ? 'Updating catalog…' : `${products.length} pieces shown`}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#C81E51] hover:underline"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset filters</span>
          </button>
        )}
      </div>

      {/* Product Grid */}
      {loading && products.length === 0 ? (
        <div className="grid grid-cols-1 gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-10 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-[3/4] w-full bg-[#EFEFF2]" />
              <div className="mt-3 h-3 w-1/3 bg-[#EFEFF2]" />
              <div className="mt-2 h-4 w-3/4 bg-[#EFEFF2]" />
              <div className="mt-2 h-4 w-1/4 bg-[#EFEFF2]" />
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="border border-[#E4E4E7] bg-white px-6 py-16 text-center">
          <p className="font-editorial text-xl font-semibold text-[#111113]">
            No pieces match those filters
          </p>
          <p className="mt-2 text-sm text-[#5C5C66]">
            Try raising your budget ceiling or clearing the occasion and size selections.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 min-h-[42px] cursor-pointer bg-[#111113] px-5 py-2.5 text-xs font-medium text-white hover:bg-[#C81E51]"
          >
            Show All Pieces
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-10 xl:grid-cols-4">
          {products.map((product) => {
            const inOutfit = outfitIds.has(product.id);
            const wishlisted = wishlistIds.has(product.id);
            const discountPct = Math.round(((product.mrp - product.price) / product.mrp) * 100);
            const availableSizes = SIZES.filter((s) => product.stock[s] > 0);

            return (
              <article
                key={product.id}
                className="group flex flex-col justify-between transition-transform duration-200 ease-out hover:-translate-y-0.5"
              >
                <div>
                  <div className="relative overflow-hidden border border-[#E4E4E7]/80 bg-[#F3F3F5]">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="block w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C81E51]"
                    >
                      <GarmentVisual product={product} className="aspect-[3/4] w-full" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(product)}
                      aria-label={
                        wishlisted
                          ? `Remove ${product.title} from wishlist`
                          : `Save ${product.title} to wishlist`
                      }
                      aria-pressed={wishlisted}
                      className="absolute top-2.5 right-2.5 flex h-9 w-9 cursor-pointer items-center justify-center border border-[#E4E4E7]/90 bg-white/95 text-[#111113] transition-colors hover:border-[#111113]"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          wishlisted ? 'fill-[#C81E51] text-[#C81E51]' : 'text-[#111113]'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#5C5C66]">
                    <span className="font-medium text-[#111113]">{product.brand}</span>
                    <span aria-hidden="true">·</span>
                    <span>{product.occasion}</span>
                    <span aria-hidden="true">·</span>
                    <span>{product.fitType}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="mt-1 block cursor-pointer text-left text-[15.5px] font-semibold leading-snug text-[#111113] transition-colors group-hover:text-[#C81E51]"
                  >
                    {product.title}
                  </button>

                  <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                    <span className="font-mono text-[15px] font-medium text-[#111113] tabular-nums">
                      {formatINR(product.price)}
                    </span>
                    {discountPct > 0 && (
                      <>
                        <span className="font-mono text-xs text-[#8E8E98] line-through tabular-nums">
                          {formatINR(product.mrp)}
                        </span>
                        <span className="font-mono text-xs text-[#C81E51] tabular-nums">
                          {discountPct}% off
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3">
                  <span className="font-mono text-[11px] text-[#5C5C66]">
                    {availableSizes.length > 0 ? availableSizes.join(' · ') : 'Sold out'}
                  </span>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onAddToOutfit(product)}
                      className={`inline-flex min-h-[32px] cursor-pointer items-center gap-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        inOutfit
                          ? 'text-[#15803D]'
                          : 'text-[#5C5C66] hover:text-[#111113]'
                      }`}
                      title={inOutfit ? 'Selected in Outfit Builder' : 'Add to Outfit Builder'}
                    >
                      {inOutfit ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>In Look</span>
                        </>
                      ) : (
                        <>
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pair</span>
                        </>
                      )}
                    </button>

                    <span className="text-[#D4D4D8]" aria-hidden="true">|</span>

                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="min-h-[32px] cursor-pointer text-xs font-semibold text-[#C81E51] hover:underline whitespace-nowrap"
                    >
                      Size &amp; Buy
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Backend Recommendations Strip: Picked For You & Trending Now */}
      {activeRecs.length > 0 && (
        <div className="mt-14 border-t border-[#E4E4E7] pt-10">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h3 className="font-editorial text-2xl font-bold tracking-[-0.025em] text-[#111113]">
                Recommended For You
              </h3>
              <p className="mt-1 text-xs text-[#5C5C66]">
                Ranked from your saved wishlist, recent views, order pairings, and fit accuracy signals.
              </p>
            </div>
            <div className="inline-flex bg-[#F3F3F5] p-1 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setRecTab('for-you')}
                className={`inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
                  recTab === 'for-you'
                    ? 'bg-white text-[#111113] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[#5C5C66] hover:text-[#111113]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Picked for You</span>
              </button>
              <button
                type="button"
                onClick={() => setRecTab('trending')}
                className={`inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
                  recTab === 'trending'
                    ? 'bg-white text-[#111113] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[#5C5C66] hover:text-[#111113]'
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Trending</span>
              </button>
            </div>
          </div>

          <div className="no-scrollbar mt-6 flex gap-4 overflow-x-auto pb-2 lg:grid lg:grid-cols-6 lg:overflow-visible">
            {activeRecs.slice(0, 6).map(({ product, reason }) => (
              <button
                key={product.id}
                type="button"
                onClick={() => onSelectProduct(product)}
                className="group w-44 shrink-0 cursor-pointer text-left lg:w-auto"
              >
                <div className="overflow-hidden border border-[#E4E4E7]/80 bg-[#F3F3F5]">
                  <GarmentVisual product={product} className="aspect-[3/4] w-full" />
                </div>
                <div className="mt-2 truncate text-[10.5px] font-medium text-[#C81E51]">
                  {reason}
                </div>
                <div className="mt-0.5 truncate text-xs font-semibold text-[#111113] group-hover:text-[#C81E51]">
                  {product.title}
                </div>
                <div className="mt-0.5 font-mono text-xs text-[#5C5C66] tabular-nums">
                  {formatINR(product.price)}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Recently Viewed Strip */}
      {recentlyViewed.length > 0 && (
        <div className="mt-10 border-t border-[#E4E4E7] pt-8">
          <div className="flex items-baseline justify-between">
            <h3 className="font-editorial text-xl font-bold tracking-[-0.02em] text-[#111113]">
              Recently Viewed
            </h3>
            <span className="font-mono text-[11px] text-[#5C5C66] tabular-nums">
              {recentlyViewed.length} items
            </span>
          </div>
          <div className="no-scrollbar mt-4 flex gap-3.5 overflow-x-auto pb-2">
            {recentlyViewed.slice(0, 8).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectProduct(item)}
                className="group w-36 shrink-0 cursor-pointer text-left"
              >
                <div className="overflow-hidden border border-[#E4E4E7]/80 bg-[#F3F3F5]">
                  <GarmentVisual product={item} className="aspect-[3/4] w-full" />
                </div>
                <div className="mt-1.5 truncate text-xs font-medium text-[#111113] group-hover:text-[#C81E51]">
                  {item.title}
                </div>
                <div className="font-mono text-[11px] text-[#5C5C66] tabular-nums">
                  {formatINR(item.price)}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
