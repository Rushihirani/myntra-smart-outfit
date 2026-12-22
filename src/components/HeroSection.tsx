import { ArrowRight } from 'lucide-react';
import type { PreferredFit, SizeCode, StoreInsights } from '../types.ts';

interface HeroSectionProps {
  profileFit: PreferredFit;
  profileHeight: number;
  profileWeight: number;
  quickRecommendedSize: SizeCode | null;
  quickConfidencePct: number | null;
  insights: StoreInsights | null;
  onStartLookbook: () => void;
  onOpenSizeStudio: () => void;
  onBrowseCatalog: () => void;
}

const HERO_IMAGE = '/src/assets/images/hero_editorial_lookbook_1797920228098.jpg';

export function HeroSection({
  profileFit,
  profileHeight,
  profileWeight,
  quickRecommendedSize,
  quickConfidencePct,
  insights,
  onStartLookbook,
  onOpenSizeStudio,
  onBrowseCatalog,
}: HeroSectionProps) {
  return (
    <section className="border-b border-[#E4E4E7] bg-[#FFFFFF]">
      {/* Main Split Campaign Hero */}
      <div className="mx-auto grid max-w-[1320px] grid-cols-1 items-stretch lg:grid-cols-12">
        <div className="flex flex-col justify-between px-4 py-8 sm:px-6 sm:py-12 lg:col-span-5 lg:px-8 lg:py-14">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#5C5C66]">
              Autumn / Festive Capsule · Fit-Verified Sizing
            </p>
            <h1 className="font-editorial mt-3.5 max-w-[13ch] text-[clamp(2.1rem,4.6vw,3.6rem)] leading-[1.04] font-bold tracking-[-0.03em] text-[#111113] [text-wrap:balance] sm:mt-4">
              Dress together. Fit with certainty.
            </h1>
            <p className="mt-4 max-w-[44ch] text-[15px] leading-[1.6] text-[#5C5C66] sm:mt-5">
              Pair tops, trousers, footwear, and accessories into complete outfits—backed by rule-based size confidence calculated from real garment measurements before you add to bag.
            </p>
          </div>

          <div className="mt-7 flex flex-col gap-3 sm:mt-9 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5">
            <button
              type="button"
              onClick={onStartLookbook}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 bg-[#C81E51] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#A91642] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C81E51] focus-visible:ring-offset-2 sm:w-auto"
            >
              <span>Open Outfit Builder</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="min-h-[40px] w-full cursor-pointer border-b border-[#111113] py-2 text-center text-sm font-medium text-[#111113] transition-colors hover:border-[#C81E51] hover:text-[#C81E51] whitespace-nowrap shrink-0 sm:w-auto sm:text-left"
            >
              Browse Catalog
            </button>
          </div>
        </div>

        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E9E9EC] sm:aspect-[16/10] lg:col-span-7 lg:aspect-auto lg:min-h-[500px]">
          <img
            src={HERO_IMAGE}
            alt="Two fashion models wearing contemporary ivory linen overshirt with charcoal pleated trousers and a tailored midnight navy bandhgala blazer"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-top"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 via-black/30 to-transparent"
            aria-hidden="true"
          />
          <div className="absolute right-4 bottom-3.5 left-4 flex flex-wrap items-end justify-between gap-2 text-white sm:right-6 sm:bottom-4 sm:left-6">
            <span className="text-xs font-medium tracking-wide">
              Featured Pairing · Editorial Office &amp; Festive Navy
            </span>
            <span className="font-mono text-xs opacity-90">
              16 Curated Pieces
            </span>
          </div>
        </div>
      </div>

      {/* Full-Width 4-Column Quiet Studio Readout Row */}
      <div className="border-t border-[#E4E4E7] bg-[#FBFBFB]">
        <div className="mx-auto grid max-w-[1320px] grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={onOpenSizeStudio}
            className="min-h-[68px] cursor-pointer border-b border-[#E4E4E7] px-4 py-4 text-left transition-colors hover:bg-[#F3F3F5] sm:border-r sm:px-6 lg:border-b-0 lg:px-8"
          >
            <div className="text-xs text-[#5C5C66]">Your Size Baseline</div>
            <div className="mt-1 font-mono text-[15px] font-medium text-[#111113] tabular-nums">
              {quickRecommendedSize
                ? `${quickRecommendedSize} · ${quickConfidencePct}% Match`
                : 'Calculate Size'}
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenSizeStudio}
            className="min-h-[68px] cursor-pointer border-b border-[#E4E4E7] px-4 py-4 text-left transition-colors hover:bg-[#F3F3F5] sm:px-6 lg:border-r lg:border-b-0 lg:px-8"
          >
            <div className="text-xs text-[#5C5C66]">Saved Profile</div>
            <div className="mt-1 font-mono text-[15px] font-medium text-[#111113] tabular-nums">
              {profileHeight} cm · {profileWeight} kg · {profileFit}
            </div>
          </button>

          <div className="border-b border-[#E4E4E7] px-4 py-4 sm:border-r sm:border-b-0 sm:px-6 lg:px-8">
            <div className="text-xs text-[#5C5C66]">Community Just-Right Fit</div>
            <div className="mt-1 font-mono text-[15px] font-medium text-[#111113] tabular-nums">
              {insights ? `${insights.summary.justRightRatePct}% Verified` : '—'}
            </div>
          </div>

          <div className="px-4 py-4 sm:px-6 lg:px-8">
            <div className="text-xs text-[#5C5C66]">Saved Lookbook Combos</div>
            <div className="mt-1 font-mono text-[15px] font-medium text-[#111113] tabular-nums">
              {insights ? `${insights.summary.totalOutfitSaves} Saves` : '—'}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
