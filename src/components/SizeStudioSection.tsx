import { Check, Ruler } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { cmToFeetInches } from '../format.ts';
import type {
  PreferredFit,
  Product,
  SizeCode,
  SizeRecommendation,
  UserProfile,
} from '../types.ts';

interface SizeStudioSectionProps {
  profile: UserProfile;
  products: Product[];
  onProfileSaved: (profile: UserProfile) => void;
  onInspectProduct: (product: Product) => void;
}

const FITS: PreferredFit[] = ['Slim', 'Regular', 'Relaxed'];
const SIZES: SizeCode[] = ['S', 'M', 'L', 'XL'];

export function SizeStudioSection({
  profile,
  products,
  onProfileSaved,
  onInspectProduct,
}: SizeStudioSectionProps) {
  const [heightCm, setHeightCm] = useState(profile.heightCm);
  const [weightKg, setWeightKg] = useState(profile.weightKg);
  const [preferredFit, setPreferredFit] = useState<PreferredFit>(profile.preferredFit);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [useImperial, setUseImperial] = useState(false);
  const [rec, setRec] = useState<SizeRecommendation | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setHeightCm(profile.heightCm);
    setWeightKg(profile.weightKg);
    setPreferredFit(profile.preferredFit);
  }, [profile.heightCm, profile.weightKg, profile.preferredFit]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.getSizeRecommendation({
          heightCm,
          weightKg,
          preferredFit,
          productId: selectedProductId || undefined,
        });
        if (active) {
          setRec(res.recommendation);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to compute size.');
        }
      }
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [heightCm, weightKg, preferredFit, selectedProductId]);

  const handleSaveProfile = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateProfile({
        heightCm,
        weightKg,
        preferredFit,
      });
      onProfileSaved(res.profile);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save sizing profile.');
    } finally {
      setSaving(false);
    }
  };

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  return (
    <section className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <div className="border-b border-[#E4E4E7] pb-6">
        <h2 className="font-editorial text-[clamp(1.75rem,3vw,2.4rem)] font-bold tracking-[-0.025em] text-[#111113]">
          Size &amp; Fit Confidence Studio
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-[#5C5C66]">
          Deterministic rule-based sizing calculated from your height, weight, preferred drape, and each garment’s actual fit tendency—no guesswork, no black-box algorithms.
        </p>
      </div>

      <div className="mt-7 grid grid-cols-1 gap-6 lg:mt-8 lg:grid-cols-12 lg:gap-10">
        {/* Left: Measurement Inputs */}
        <div className="border border-[#E4E4E7] bg-white p-5 sm:p-7 lg:col-span-6 lg:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] pb-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111113]">
              <Ruler className="h-4 w-4 text-[#5C5C66]" aria-hidden="true" />
              <span>Your Body Measurements</span>
            </div>

            <div className="flex items-center gap-1 bg-[#F3F3F5] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setUseImperial(false)}
                className={`min-h-[30px] cursor-pointer px-2.5 py-1 font-medium transition-colors ${
                  !useImperial ? 'bg-white text-[#111113]' : 'text-[#5C5C66]'
                }`}
              >
                cm
              </button>
              <button
                type="button"
                onClick={() => setUseImperial(true)}
                className={`min-h-[30px] cursor-pointer px-2.5 py-1 font-medium transition-colors ${
                  useImperial ? 'bg-white text-[#111113]' : 'text-[#5C5C66]'
                }`}
              >
                ft / in
              </button>
            </div>
          </div>

          <div className="mt-6 space-y-7">
            {/* Height */}
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <label htmlFor="studio-height" className="text-sm font-medium text-[#111113]">
                  Height
                </label>
                <span className="font-mono text-base font-medium text-[#111113] tabular-nums">
                  {useImperial ? `${cmToFeetInches(heightCm)} (${heightCm} cm)` : `${heightCm} cm`}
                </span>
              </div>
              <div className="py-2">
                <input
                  id="studio-height"
                  type="range"
                  min={145}
                  max={205}
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value))}
                  className="atelier-range w-full"
                />
              </div>
              <div className="flex justify-between font-mono text-[11px] text-[#8E8E98]">
                <span>{useImperial ? "4'9\"" : '145 cm'}</span>
                <span>{useImperial ? "6'9\"" : '205 cm'}</span>
              </div>
            </div>

            {/* Weight */}
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <label htmlFor="studio-weight" className="text-sm font-medium text-[#111113]">
                  Weight
                </label>
                <span className="font-mono text-base font-medium text-[#111113] tabular-nums">
                  {weightKg} kg
                </span>
              </div>
              <div className="py-2">
                <input
                  id="studio-weight"
                  type="range"
                  min={42}
                  max={120}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                  className="atelier-range w-full"
                />
              </div>
              <div className="flex justify-between font-mono text-[11px] text-[#8E8E98]">
                <span>42 kg</span>
                <span>120 kg</span>
              </div>
            </div>

            {/* Preferred Fit */}
            <div>
              <span className="block text-sm font-medium text-[#111113]">
                Preferred Fit &amp; Ease
              </span>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {FITS.map((fit) => {
                  const active = preferredFit === fit;
                  const hint =
                    fit === 'Slim'
                      ? 'Close cut'
                      : fit === 'Regular'
                      ? 'Balanced'
                      : 'Extra room';
                  return (
                    <button
                      key={fit}
                      type="button"
                      onClick={() => setPreferredFit(fit)}
                      className={`min-h-[60px] cursor-pointer border px-2.5 py-2.5 text-left transition-colors sm:px-3 sm:py-3 ${
                        active
                          ? 'border-[#111113] bg-[#111113] text-white'
                          : 'border-[#E4E4E7] bg-[#FBFBFB] text-[#111113] hover:border-[#111113]'
                      }`}
                    >
                      <div className="text-xs font-semibold sm:text-sm">{fit}</div>
                      <div
                        className={`mt-0.5 text-[10.5px] sm:text-[11px] ${
                          active ? 'text-[#D4D4D8]' : 'text-[#5C5C66]'
                        }`}
                      >
                        {hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Garment Fit Tendency Preview */}
            <div>
              <label
                htmlFor="studio-product"
                className="block text-sm font-medium text-[#111113]"
              >
                Test Against a Specific Garment
              </label>
              <select
                id="studio-product"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="mt-2 h-11 w-full cursor-pointer border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm text-[#111113] focus:border-[#111113] focus:outline-none sm:h-10"
              >
                <option value="">General Store Baseline (True to Size)</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} — {p.brand} ({p.fitType})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-7 flex flex-col items-stretch justify-between gap-3 border-t border-[#E4E4E7] pt-5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={handleSaveProfile}
              disabled={saving}
              className="min-h-[44px] cursor-pointer bg-[#C81E51] px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#A91642] disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save Profile Measurements'}
            </button>

            {savedNotice && (
              <span className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#15803D] sm:justify-start">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Saved across storefront</span>
              </span>
            )}
          </div>

          {error && <p className="mt-3 text-xs text-[#C81E51]">{error}</p>}
        </div>

        {/* Right: Recommendation Readout */}
        <div className="flex flex-col justify-between border border-[#E4E4E7] bg-white p-5 sm:p-7 lg:col-span-6 lg:p-8">
          {rec ? (
            <>
              <div>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4E7] pb-6">
                  <div>
                    <div className="text-xs font-medium text-[#5C5C66]">
                      Recommended Size · {rec.productFitType}
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-4">
                      <span className="font-editorial text-5xl font-bold tracking-[-0.03em] text-[#111113] sm:text-6xl">
                        {rec.recommendedSize}
                      </span>
                      <div>
                        <div className="font-mono text-2xl font-medium text-[#C81E51] tabular-nums">
                          {rec.confidencePct}%
                        </div>
                        <div className="text-xs text-[#5C5C66]">Fit Confidence</div>
                      </div>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <div className="text-xs text-[#5C5C66]">Alternate Option</div>
                    <div className="mt-1 font-mono text-lg font-medium text-[#111113] tabular-nums">
                      {rec.altSize} ({rec.altConfidencePct}%)
                    </div>
                  </div>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-[#5C5C66]">
                  {rec.fitNote}
                </p>

                {/* Confidence Distribution Bars */}
                <div className="mt-7 space-y-3.5">
                  <div className="text-xs font-medium text-[#111113]">
                    Size Confidence Breakdown
                  </div>
                  {SIZES.map((sz) => {
                    const pct = rec.breakdown[sz] ?? 0;
                    const isBest = sz === rec.recommendedSize;
                    return (
                      <div key={sz} className="grid grid-cols-[2.25rem_1fr_3.5rem] items-center gap-3">
                        <span
                          className={`font-mono text-sm font-medium ${
                            isBest ? 'text-[#C81E51]' : 'text-[#111113]'
                          }`}
                        >
                          {sz}
                        </span>
                        <div className="h-2.5 w-full bg-[#F3F3F5]">
                          <div
                            className={`h-full transition-[width] duration-200 ease-out ${
                              isBest ? 'bg-[#C81E51]' : 'bg-[#111113]/35'
                            }`}
                            style={{ width: `${Math.max(2, pct)}%` }}
                          />
                        </div>
                        <span className="text-right font-mono text-xs text-[#5C5C66] tabular-nums">
                          {pct}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Estimated Body Metrics */}
              <div className="mt-8 border-t border-[#E4E4E7] pt-5">
                <div className="grid grid-cols-3 gap-2 sm:gap-4">
                  <div>
                    <div className="text-[11px] text-[#5C5C66] sm:text-xs">Est. Chest</div>
                    <div className="mt-0.5 font-mono text-sm font-medium text-[#111113] tabular-nums sm:text-base">
                      {rec.bodyIndex.estimatedChestCm} cm
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#5C5C66] sm:text-xs">Est. Waist</div>
                    <div className="mt-0.5 font-mono text-sm font-medium text-[#111113] tabular-nums sm:text-base">
                      {rec.bodyIndex.estimatedWaistCm} cm
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#5C5C66] sm:text-xs">Body Ratio</div>
                    <div className="mt-0.5 font-mono text-sm font-medium text-[#111113] tabular-nums sm:text-base">
                      {rec.bodyIndex.bmi}
                    </div>
                  </div>
                </div>

                {selectedProduct && (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E7] pt-4">
                    <span className="truncate text-xs text-[#5C5C66]">
                      Previewing <strong className="text-[#111113]">{selectedProduct.title}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectProduct(selectedProduct)}
                      className="cursor-pointer text-xs font-semibold text-[#C81E51] hover:underline whitespace-nowrap"
                    >
                      Open Piece &amp; Buy
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-sm text-[#5C5C66]">
              Calculating fit confidence…
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
