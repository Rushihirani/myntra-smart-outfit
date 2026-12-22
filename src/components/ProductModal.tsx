import { Check, Layers, Ruler, ShoppingBag, Star, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { formatINR } from '../format.ts';
import type {
  PreferredFit,
  Product,
  SizeCode,
  SizeRecommendation,
  UserProfile,
} from '../types.ts';
import { GarmentVisual } from './GarmentVisual.tsx';

interface ProductModalProps {
  product: Product | null;
  profile: UserProfile;
  inOutfit: boolean;
  onClose: () => void;
  onAddToBag: (payload: {
    productId: string;
    selectedSize: SizeCode;
    recommendedSize: SizeCode | null;
    fitConfidencePct: number | null;
  }) => Promise<void>;
  onAddToOutfit: (product: Product) => void;
  onProfileUpdated: (profile: UserProfile) => void;
}

const SIZES: SizeCode[] = ['S', 'M', 'L', 'XL'];
const FITS: PreferredFit[] = ['Slim', 'Regular', 'Relaxed'];

export function ProductModal({
  product,
  profile,
  inOutfit,
  onClose,
  onAddToBag,
  onAddToOutfit,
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

  useEffect(() => {
    setHeightCm(profile.heightCm);
    setWeightKg(profile.weightKg);
    setPreferredFit(profile.preferredFit);
  }, [profile.heightCm, profile.weightKg, profile.preferredFit, product?.id]);

  useEffect(() => {
    if (!product) return;
    setAddedFeedback(false);
    setError(null);
    let active = true;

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
        className="relative grid max-h-[94dvh] w-full max-w-[960px] grid-cols-1 overflow-y-auto bg-white shadow-2xl sm:max-h-[90vh] md:grid-cols-12"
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

            <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#E4E4E7] pt-4 text-xs text-[#5C5C66] sm:grid-cols-2 sm:gap-4">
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
            <div className="flex flex-col gap-2.5 sm:flex-row">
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
                onClick={() => onAddToOutfit(product)}
                className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 border border-[#111113] px-5 text-sm font-medium text-[#111113] transition-colors hover:bg-[#111113] hover:text-white whitespace-nowrap"
              >
                <Layers className="h-4 w-4" aria-hidden="true" />
                <span>{inOutfit ? 'In Lookbook' : 'Pair in Lookbook'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
