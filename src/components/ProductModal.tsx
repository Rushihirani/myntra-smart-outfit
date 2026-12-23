import { Check, Heart, Layers, MapPin, Ruler, ShoppingBag, Star, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { formatINR, formatShortDate } from '../format.ts';
import type {
  FitRating,
  PincodeCheck,
  PreferredFit,
  Product,
  ProductRecommendations,
  ProductReviewSummary,
  SizeCode,
  SizeRecommendation,
  UserProfile,
} from '../types.ts';
import { GarmentVisual } from './GarmentVisual.tsx';

interface ProductModalProps {
  product: Product | null;
  profile: UserProfile;
  inOutfit: boolean;
  wishlisted: boolean;
  onClose: () => void;
  onAddToBag: (payload: {
    productId: string;
    selectedSize: SizeCode;
    recommendedSize: SizeCode | null;
    fitConfidencePct: number | null;
  }) => Promise<void>;
  onAddToOutfit: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  onProductUpdated: (product: Product) => void;
  onProfileUpdated: (profile: UserProfile) => void;
}

const SIZES: SizeCode[] = ['S', 'M', 'L', 'XL'];
const FITS: PreferredFit[] = ['Slim', 'Regular', 'Relaxed'];
const FIT_RATINGS: FitRating[] = ['Too Tight', 'Just Right', 'Too Loose'];

export function ProductModal({
  product,
  profile,
  inOutfit,
  wishlisted,
  onClose,
  onAddToBag,
  onAddToOutfit,
  onToggleWishlist,
  onSelectProduct,
  onProductUpdated,
  onProfileUpdated,
}: ProductModalProps) {
  const [heightCm, setHeightCm] = useState(profile.heightCm);
  const [weightKg, setWeightKg] = useState(profile.weightKg);
  const [preferredFit, setPreferredFit] = useState<PreferredFit>(profile.preferredFit);
  const [rec, setRec] = useState<SizeRecommendation | null>(null);
  const [selectedSize, setSelectedSize] = useState<SizeCode>('M');
  const [showAdvisorControls, setShowAdvisorControls] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pincode delivery checker state
  const [pincodeInput, setPincodeInput] = useState('560038');
  const [pincodeResult, setPincodeResult] = useState<PincodeCheck | null>(null);
  const [pincodeError, setPincodeError] = useState<string | null>(null);
  const [checkingPincode, setCheckingPincode] = useState(false);

  // Product recommendations & reviews state
  const [prodRecs, setProdRecs] = useState<ProductRecommendations | null>(null);
  const [reviewSummary, setReviewSummary] = useState<ProductReviewSummary | null>(null);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [revRating, setRevRating] = useState(5);
  const [revFit, setRevFit] = useState<FitRating>('Just Right');
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revError, setRevError] = useState<string | null>(null);

  useEffect(() => {
    setHeightCm(profile.heightCm);
    setWeightKg(profile.weightKg);
    setPreferredFit(profile.preferredFit);
  }, [profile.heightCm, profile.weightKg, profile.preferredFit, product?.id]);

  useEffect(() => {
    if (!product) return;
    setAddedFeedback(false);
    setError(null);
    setShowReviewForm(false);
    setRevError(null);
    let active = true;

    api
      .getProductRecommendations(product.id)
      .then((res) => {
        if (active) setProdRecs(res);
      })
      .catch(() => {
        if (active) setProdRecs(null);
      });

    api
      .getProductReviews(product.id)
      .then((res) => {
        if (active) setReviewSummary(res);
      })
      .catch(() => {
        if (active) setReviewSummary(null);
      });

    const timer = window.setTimeout(async () => {
      try {
        const res = await api.getSizeRecommendation({
          heightCm,
          weightKg,
          preferredFit,
          productId: product.id,
        });
        if (!active) return;
        setRec(res.recommendation);
        const recSize = res.recommendation.recommendedSize;
        if (product.stock[recSize] > 0) {
          setSelectedSize(recSize);
        } else {
          const fallback = SIZES.find((s) => product.stock[s] > 0);
          if (fallback) setSelectedSize(fallback);
        }
      } catch {
        // Keep current selection if request transiently fails
      }
    }, 100);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [product, heightCm, weightKg, preferredFit]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const discountPct = Math.round(((product.mrp - product.price) / product.mrp) * 100);

  const handleSaveAdvisor = async () => {
    try {
      const res = await api.updateProfile({ heightCm, weightKg, preferredFit });
      onProfileUpdated(res.profile);
      setShowAdvisorControls(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save measurements.');
    }
  };

  const handleCheckPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPincodeError(null);
    setCheckingPincode(true);
    try {
      const res = await api.checkPincode(pincodeInput);
      setPincodeResult(res);
    } catch (err) {
      setPincodeResult(null);
      setPincodeError(err instanceof Error ? err.message : 'Invalid pincode.');
    } finally {
      setCheckingPincode(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevError(null);
    setRevSubmitting(true);
    try {
      const res = await api.submitProductReview(product.id, {
        authorName: profile.name,
        rating: revRating,
        fitRating: revFit,
        title: revTitle.trim(),
        comment: revComment.trim(),
      });
      onProductUpdated(res.product);
      const refreshed = await api.getProductReviews(product.id);
      setReviewSummary(refreshed);
      setRevTitle('');
      setRevComment('');
      setRevRating(5);
      setRevFit('Just Right');
      setShowReviewForm(false);
    } catch (err) {
      setRevError(err instanceof Error ? err.message : 'Could not post review.');
    } finally {
      setRevSubmitting(false);
    }
  };

  const handleAdd = async () => {
    setError(null);
    setAdding(true);
    try {
      await onAddToBag({
        productId: product.id,
        selectedSize,
        recommendedSize: rec?.recommendedSize ?? null,
        fitConfidencePct:
          rec && selectedSize === rec.recommendedSize
            ? rec.confidencePct
            : rec
            ? rec.breakdown[selectedSize]
            : null,
      });
      setAddedFeedback(true);
      window.setTimeout(() => setAddedFeedback(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add item to bag.');
    } finally {
      setAdding(false);
    }
  };

  const activeConfidence =
    rec && selectedSize === rec.recommendedSize
      ? rec.confidencePct
      : rec
      ? rec.breakdown[selectedSize]
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[94dvh] w-full max-w-[980px] overflow-y-auto bg-white shadow-2xl sm:max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="fixed top-3 right-3 z-20 flex h-10 w-10 cursor-pointer items-center justify-center border border-[#E4E4E7] bg-white/95 text-[#111113] shadow-sm hover:border-[#111113] sm:absolute sm:top-4 sm:right-4 sm:h-9 sm:w-9"
          aria-label="Close product details"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Main PDP Two-Column Block */}
        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left: Product Gallery */}
          <div className="bg-[#F3F3F5] md:col-span-5">
            <GarmentVisual
              product={product}
              className="aspect-[4/3] w-full sm:aspect-[3/4] md:h-full md:aspect-auto"
            />
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="flex flex-col justify-between p-5 sm:p-7 md:col-span-7 md:p-8">
            <div>
              <div className="flex flex-wrap items-center gap-2 pr-8 text-xs text-[#5C5C66]">
                <span className="font-semibold text-[#111113]">{product.brand}</span>
                <span aria-hidden="true">·</span>
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span>{product.occasion}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono text-[#111113] tabular-nums">
                  <Star className="h-3 w-3 fill-[#111113]" aria-hidden="true" />
                  {product.rating}
                  <span className="text-[#8E8E98]">({product.reviewCount})</span>
                </span>
              </div>

              <h2
                id="pdp-title"
                className="font-editorial mt-2 pr-6 text-2xl font-bold tracking-[-0.025em] text-[#111113] sm:text-3xl"
              >
                {product.title}
              </h2>

              <div className="mt-2.5 flex flex-wrap items-baseline gap-2.5">
                <span className="font-mono text-2xl font-medium text-[#111113] tabular-nums">
                  {formatINR(product.price)}
                </span>
                {discountPct > 0 && (
                  <>
                    <span className="font-mono text-sm text-[#8E8E98] line-through tabular-nums">
                      {formatINR(product.mrp)}
                    </span>
                    <span className="font-mono text-xs font-medium text-[#C81E51] tabular-nums">
                      {discountPct}% off
                    </span>
                  </>
                )}
              </div>

              <p className="mt-3 text-sm leading-relaxed text-[#5C5C66]">
                {product.description}
              </p>

              {/* Size & Fit Confidence Advisor Block */}
              <div className="mt-5 border border-[#E4E4E7] bg-[#FBFBFB] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#111113]">
                    <Ruler className="h-3.5 w-3.5 text-[#C81E51] shrink-0" aria-hidden="true" />
                    <span>
                      {rec
                        ? `Recommended: ${rec.recommendedSize} · ${rec.confidencePct}% Fit Confidence`
                        : 'Checking size confidence…'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAdvisorControls((v) => !v)}
                    className="cursor-pointer text-xs font-medium text-[#C81E51] underline underline-offset-4"
                  >
                    {showAdvisorControls ? 'Hide inputs' : 'Adjust height & weight'}
                  </button>
                </div>

                {rec && (
                  <p className="mt-1.5 text-xs text-[#5C5C66]">
                    {product.fitType} · {rec.fitNote}
                  </p>
                )}

                {showAdvisorControls && (
                  <div className="mt-4 space-y-3 border-t border-[#E4E4E7] pt-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="flex justify-between text-[11px] text-[#5C5C66]">
                          <span>Height</span>
                          <span className="font-mono text-[#111113]">{heightCm} cm</span>
                        </label>
                        <div className="py-1.5">
                          <input
                            type="range"
                            min={145}
                            max={205}
                            value={heightCm}
                            onChange={(e) => setHeightCm(Number(e.target.value))}
                            className="atelier-range w-full"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="flex justify-between text-[11px] text-[#5C5C66]">
                          <span>Weight</span>
                          <span className="font-mono text-[#111113]">{weightKg} kg</span>
                        </label>
                        <div className="py-1.5">
                          <input
                            type="range"
                            min={42}
                            max={120}
                            value={weightKg}
                            onChange={(e) => setWeightKg(Number(e.target.value))}
                            className="atelier-range w-full"
                          />
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1 bg-[#EFEFF2] p-0.5">
                        {FITS.map((fit) => (
                          <button
                            key={fit}
                            type="button"
                            onClick={() => setPreferredFit(fit)}
                            className={`min-h-[30px] cursor-pointer px-2.5 py-1 text-xs font-medium ${
                              preferredFit === fit
                                ? 'bg-white text-[#111113]'
                                : 'text-[#5C5C66]'
                            }`}
                          >
                            {fit}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleSaveAdvisor}
                        className="cursor-pointer text-xs font-semibold text-[#111113] underline underline-offset-4 hover:text-[#C81E51]"
                      >
                        Save to profile
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Size Selector */}
              <div className="mt-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#111113]">Select Size</span>
                  {activeConfidence !== null && (
                    <span className="font-mono text-[#5C5C66] tabular-nums">
                      Size {selectedSize}: {activeConfidence}% match
                    </span>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {SIZES.map((sz) => {
                    const stockCount = product.stock[sz];
                    const active = selectedSize === sz;
                    const isRec = rec?.recommendedSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        disabled={stockCount <= 0}
                        onClick={() => setSelectedSize(sz)}
                        className={`min-h-[54px] cursor-pointer border py-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                          active
                            ? 'border-[#111113] bg-[#111113] text-white'
                            : 'border-[#E4E4E7] bg-white text-[#111113] hover:border-[#111113]'
                        }`}
                      >
                        <div className="font-mono text-sm font-medium">{sz}</div>
                        <div
                          className={`mt-0.5 text-[10px] ${
                            active ? 'text-[#D4D4D8]' : isRec ? 'text-[#C81E51]' : 'text-[#8E8E98]'
                          }`}
                        >
                          {isRec ? 'Best fit' : `${stockCount} left`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pincode Delivery Checker */}
              <form
                onSubmit={handleCheckPincode}
                className="mt-5 border-t border-[#E4E4E7] pt-4"
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#111113]">
                  <MapPin className="h-3.5 w-3.5 text-[#5C5C66]" aria-hidden="true" />
                  <span>Delivery Options</span>
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincodeInput}
                    onChange={(e) => setPincodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit pincode"
                    aria-label="Check delivery pincode"
                    className="h-9 flex-1 border border-[#E4E4E7] bg-[#FBFBFB] px-3 font-mono text-xs text-[#111113] focus:border-[#111113] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={checkingPincode}
                    className="h-9 cursor-pointer border border-[#111113] px-4 text-xs font-medium text-[#111113] hover:bg-[#111113] hover:text-white disabled:opacity-50"
                  >
                    {checkingPincode ? 'Checking…' : 'Check'}
                  </button>
                </div>
                {pincodeError && <p className="mt-1.5 text-xs text-[#C81E51]">{pincodeError}</p>}
                {pincodeResult && (
                  <div className="mt-2 space-y-0.5 text-xs text-[#5C5C66]">
                    <div className="font-medium text-[#15803D]">
                      {pincodeResult.message}
                      {pincodeResult.expressAvailable ? ' · Express available' : ''}
                    </div>
                    <div>
                      {pincodeResult.codAvailable ? 'Pay on delivery available' : 'Prepaid only'} ·{' '}
                      {pincodeResult.easyExchangeDays}-day easy return &amp; exchange
                    </div>
                  </div>
                )}
              </form>

              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E4E4E7] pt-4 text-xs text-[#5C5C66] sm:grid-cols-2 sm:gap-4">
                <div>
                  <div className="font-medium text-[#111113]">Fabric</div>
                  <div className="mt-0.5">{product.fabric}</div>
                </div>
                <div>
                  <div className="font-medium text-[#111113]">Care</div>
                  <div className="mt-0.5">{product.careNote}</div>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2.5 pb-1">
              {error && <p className="text-xs text-[#C81E51]">{error}</p>}
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={adding || product.stock[selectedSize] <= 0}
                  className="inline-flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 bg-[#C81E51] px-5 text-sm font-medium text-white transition-colors hover:bg-[#A91642] disabled:opacity-50"
                >
                  {addedFeedback ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Added to Bag</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                      <span>{adding ? 'Adding…' : `Add Size ${selectedSize} to Bag`}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleWishlist(product)}
                  aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                  className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 border border-[#E4E4E7] px-4 text-xs font-medium text-[#111113] hover:border-[#111113]"
                >
                  <Heart
                    className={`h-4 w-4 ${wishlisted ? 'fill-[#C81E51] text-[#C81E51]' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{wishlisted ? 'Saved' : 'Wishlist'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onAddToOutfit(product)}
                  className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 border border-[#111113] px-4 text-xs font-medium text-[#111113] transition-colors hover:bg-[#111113] hover:text-white whitespace-nowrap"
                >
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  <span>{inOutfit ? 'In Look' : 'Pair'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Lower Section: Complete the Look, Similar Pieces, and Verified Reviews */}
        <div className="space-y-8 border-t border-[#E4E4E7] bg-[#FBFBFB] p-5 sm:p-7 md:p-8">
          {prodRecs && prodRecs.completeTheLook.length > 0 && (
            <div>
              <h3 className="font-editorial text-lg font-bold tracking-[-0.02em] text-[#111113]">
                Complete the Look
              </h3>
              <p className="mt-0.5 text-xs text-[#5C5C66]">
                Auto-paired by color harmony, occasion, and co-occurrence in saved outfits.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {prodRecs.completeTheLook.map(({ product: recItem, reason }) => (
                  <button
                    key={recItem.id}
                    type="button"
                    onClick={() => onSelectProduct(recItem)}
                    className="group flex cursor-pointer items-center gap-3 border border-[#E4E4E7] bg-white p-2 text-left hover:border-[#111113]"
                  >
                    <div className="w-14 shrink-0 overflow-hidden bg-[#F3F3F5]">
                      <GarmentVisual product={recItem} className="aspect-[3/4] w-full" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[10px] font-medium text-[#C81E51]">
                        {reason}
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-xs font-semibold leading-tight text-[#111113] group-hover:text-[#C81E51]">
                        {recItem.title}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[#5C5C66] tabular-nums">
                        {formatINR(recItem.price)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {prodRecs && prodRecs.similar.length > 0 && (
            <div className="border-t border-[#E4E4E7] pt-6">
              <h3 className="font-editorial text-lg font-bold tracking-[-0.02em] text-[#111113]">
                Similar Styles
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {prodRecs.similar.map(({ product: simItem, reason }) => (
                  <button
                    key={simItem.id}
                    type="button"
                    onClick={() => onSelectProduct(simItem)}
                    className="group cursor-pointer text-left"
                  >
                    <div className="overflow-hidden border border-[#E4E4E7] bg-[#F3F3F5]">
                      <GarmentVisual product={simItem} className="aspect-[3/4] w-full" />
                    </div>
                    <div className="mt-1.5 truncate text-[10px] text-[#5C5C66]">{reason}</div>
                    <div className="truncate text-xs font-semibold text-[#111113] group-hover:text-[#C81E51]">
                      {simItem.title}
                    </div>
                    <div className="font-mono text-[11px] text-[#111113] tabular-nums">
                      {formatINR(simItem.price)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Reviews & Fit Breakdown */}
          <div className="border-t border-[#E4E4E7] pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-editorial text-lg font-bold tracking-[-0.02em] text-[#111113]">
                  Ratings &amp; Fit Reviews
                </h3>
                {reviewSummary && (
                  <p className="mt-0.5 text-xs text-[#5C5C66]">
                    {reviewSummary.averageRating}★ average · {reviewSummary.totalReviews} ratings
                    {reviewSummary.fitBreakdown.totalFitReports > 0
                      ? ` · ${reviewSummary.fitBreakdown.justRightPct}% say Just Right`
                      : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowReviewForm((v) => !v)}
                className="cursor-pointer border border-[#111113] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#111113] hover:text-white"
              >
                {showReviewForm ? 'Cancel' : 'Write a Review'}
              </button>
            </div>

            {reviewSummary && reviewSummary.fitBreakdown.totalFitReports > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-3 border border-[#E4E4E7] bg-white p-3 text-xs">
                <div>
                  <div className="flex justify-between text-[#5C5C66]">
                    <span>Too Tight</span>
                    <span className="font-mono tabular-nums">
                      {reviewSummary.fitBreakdown.tooTightPct}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 bg-[#F3F3F5]">
                    <div
                      className="h-full bg-[#C81E51]"
                      style={{ width: `${reviewSummary.fitBreakdown.tooTightPct}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#5C5C66]">
                    <span>Just Right</span>
                    <span className="font-mono tabular-nums">
                      {reviewSummary.fitBreakdown.justRightPct}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 bg-[#F3F3F5]">
                    <div
                      className="h-full bg-[#15803D]"
                      style={{ width: `${reviewSummary.fitBreakdown.justRightPct}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#5C5C66]">
                    <span>Too Loose</span>
                    <span className="font-mono tabular-nums">
                      {reviewSummary.fitBreakdown.tooLoosePct}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 bg-[#F3F3F5]">
                    <div
                      className="h-full bg-[#B45309]"
                      style={{ width: `${reviewSummary.fitBreakdown.tooLoosePct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {showReviewForm && (
              <form
                onSubmit={handleSubmitReview}
                className="mt-4 space-y-3 border border-[#E4E4E7] bg-white p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <span className="block text-xs font-medium text-[#111113]">Star Rating</span>
                    <div className="mt-1.5 flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRevRating(n)}
                          className="cursor-pointer p-1"
                          aria-label={`${n} stars`}
                        >
                          <Star
                            className={`h-5 w-5 ${
                              n <= revRating
                                ? 'fill-[#C81E51] text-[#C81E51]'
                                : 'text-[#D4D4D8]'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="block text-xs font-medium text-[#111113]">How did it fit?</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                      {FIT_RATINGS.map((fr) => (
                        <button
                          key={fr}
                          type="button"
                          onClick={() => setRevFit(fr)}
                          className={`cursor-pointer border py-1.5 text-[11px] font-medium ${
                            revFit === fr
                              ? 'border-[#111113] bg-[#111113] text-white'
                              : 'border-[#E4E4E7] text-[#111113]'
                          }`}
                        >
                          {fr}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={80}
                  value={revTitle}
                  onChange={(e) => setRevTitle(e.target.value)}
                  placeholder="Headline (e.g., Great drape and true to size)"
                  className="h-9 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-xs focus:border-[#111113] focus:outline-none"
                />
                <textarea
                  required
                  minLength={6}
                  maxLength={500}
                  rows={2}
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  placeholder="Share fabric feel, sizing, or styling notes…"
                  className="w-full border border-[#E4E4E7] bg-[#FBFBFB] p-2.5 text-xs focus:border-[#111113] focus:outline-none"
                />
                {revError && <p className="text-xs text-[#C81E51]">{revError}</p>}
                <button
                  type="submit"
                  disabled={revSubmitting}
                  className="h-9 cursor-pointer bg-[#111113] px-4 text-xs font-medium text-white hover:bg-[#C81E51] disabled:opacity-50"
                >
                  {revSubmitting ? 'Posting…' : 'Post Review'}
                </button>
              </form>
            )}

            {reviewSummary && reviewSummary.reviews.length > 0 ? (
              <div className="mt-4 divide-y divide-[#E4E4E7] border border-[#E4E4E7] bg-white">
                {reviewSummary.reviews.map((r) => (
                  <div key={r.id} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-0.5 font-mono font-medium text-[#111113]">
                          <Star className="h-3 w-3 fill-[#111113]" aria-hidden="true" />
                          {r.rating}
                        </span>
                        <span className="font-semibold text-[#111113]">{r.title}</span>
                      </div>
                      <span className="text-[11px] text-[#5C5C66]">
                        {r.fitRating} · {formatShortDate(r.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5C5C66]">{r.comment}</p>
                    <div className="mt-1.5 text-[11px] text-[#8E8E98]">
                      {r.authorName}
                      {r.verifiedPurchase ? ' · Verified buyer' : ''}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-[#5C5C66]">
                No written reviews for this piece yet. Be the first to share how it fits.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
