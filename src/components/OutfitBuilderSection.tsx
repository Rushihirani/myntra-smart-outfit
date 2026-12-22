import { BookmarkCheck, Check, Copy, ShoppingBag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatINR } from '../format.ts';
import type { Category, Occasion, PopulatedOutfit, Product } from '../types.ts';
import { GarmentVisual } from './GarmentVisual.tsx';

export interface OutfitDraft {
  top: Product | null;
  bottom: Product | null;
  footwear: Product | null;
  accessory: Product | null;
}

interface OutfitBuilderSectionProps {
  products: Product[];
  draft: OutfitDraft;
  savedOutfits: PopulatedOutfit[];
  activeShareBanner: string | null;
  onDismissShareBanner: () => void;
  onSelectSlotItem: (category: Category, product: Product | null) => void;
  onSaveOutfit: (name: string, occasion: Occasion) => Promise<PopulatedOutfit | null>;
  onLoadOutfit: (outfit: PopulatedOutfit) => void;
  onIncrementSave: (slug: string) => Promise<void>;
  onDeleteOutfit: (id: string) => Promise<void>;
  onAddEntireLookToBag: (items: Product[]) => Promise<void>;
  onInspectProduct: (product: Product) => void;
}

const SLOTS: Array<{ key: keyof OutfitDraft; category: Category; label: string }> = [
  { key: 'top', category: 'Top', label: '01. Top Layer' },
  { key: 'bottom', category: 'Bottom', label: '02. Bottom' },
  { key: 'footwear', category: 'Footwear', label: '03. Footwear' },
  { key: 'accessory', category: 'Accessory', label: '04. Accessory' },
];

const OCCASIONS: Occasion[] = ['Casual', 'Ethnic', 'Party', 'Office'];

export function OutfitBuilderSection({
  products,
  draft,
  savedOutfits,
  activeShareBanner,
  onDismissShareBanner,
  onSelectSlotItem,
  onSaveOutfit,
  onLoadOutfit,
  onIncrementSave,
  onDeleteOutfit,
  onAddEntireLookToBag,
  onInspectProduct,
}: OutfitBuilderSectionProps) {
  const [activeSlot, setActiveSlot] = useState<Category>('Top');
  const [outfitName, setOutfitName] = useState('');
  const [outfitOccasion, setOutfitOccasion] = useState<Occasion>('Casual');
  const [saving, setSaving] = useState(false);
  const [addingLook, setAddingLook] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [lastSavedSlug, setLastSavedSlug] = useState<string | null>(null);

  const selectedItems = [draft.top, draft.bottom, draft.footwear, draft.accessory].filter(
    (p): p is Product => p !== null
  );
  const combinedPrice = selectedItems.reduce((sum, p) => sum + p.price, 0);
  const combinedMrp = selectedItems.reduce((sum, p) => sum + p.mrp, 0);
  const totalSavings = Math.max(0, combinedMrp - combinedPrice);

  const slotCandidates = products.filter((p) => p.category === activeSlot);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (selectedItems.length === 0) {
      setError('Pick at least one item before saving your look.');
      return;
    }
    const cleanName = outfitName.trim();
    if (!cleanName) {
      setError('Enter a name for this outfit.');
      return;
    }
    setSaving(true);
    try {
      const saved = await onSaveOutfit(cleanName, outfitOccasion);
      if (saved) {
        setLastSavedSlug(saved.shareSlug);
        setOutfitName('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save outfit.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyShareLink = async (slug: string) => {
    const url = `${window.location.origin}${window.location.pathname}?outfit=${encodeURIComponent(slug)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug((curr) => (curr === slug ? null : curr)), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug((curr) => (curr === slug ? null : curr)), 2200);
    }
  };

  const handleAddLook = async () => {
    if (selectedItems.length === 0) return;
    setAddingLook(true);
    try {
      await onAddEntireLookToBag(selectedItems);
    } finally {
      setAddingLook(false);
    }
  };

  return (
    <section className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      {/* Shared Link Arrival Notice */}
      {activeShareBanner && (
        <div className="mb-7 flex flex-wrap items-center justify-between gap-2 border border-[#E4E4E7] bg-white px-4 py-3 text-sm text-[#111113] sm:px-5">
          <span>
            Loaded shared outfit <strong className="font-semibold">{activeShareBanner}</strong> into your studio board.
          </span>
          <button
            type="button"
            onClick={onDismissShareBanner}
            className="cursor-pointer text-xs font-medium text-[#5C5C66] hover:text-[#111113]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Heading */}
      <div className="border-b border-[#E4E4E7] pb-6">
        <h2 className="font-editorial text-[clamp(1.75rem,3vw,2.4rem)] font-bold tracking-[-0.025em] text-[#111113]">
          Mix-and-Match Outfit Builder
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-[#5C5C66]">
          Combine Top, Bottom, Footwear, and Accessory pieces, check your combined price, save to your profile, and copy a shareable lookbook link.
        </p>
      </div>

      {/* Main Split Studio */}
      <div className="mt-7 grid grid-cols-1 gap-8 lg:mt-8 lg:grid-cols-12 lg:gap-10">
        {/* Left: Editorial Lookbook Board */}
        <div className="lg:col-span-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {SLOTS.map((slot) => {
              const item = draft[slot.key];
              const isFocused = activeSlot === slot.category;

              return (
                <div
                  key={slot.key}
                  onClick={() => setActiveSlot(slot.category)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveSlot(slot.category);
                    }
                  }}
                  className={`flex cursor-pointer flex-col border bg-white p-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C81E51] sm:p-3 ${
                    isFocused ? 'border-[#111113]' : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`truncate ${
                        isFocused ? 'font-semibold text-[#C81E51]' : 'font-medium text-[#5C5C66]'
                      }`}
                    >
                      {slot.label}
                    </span>
                    {item && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSlotItem(slot.category, null);
                        }}
                        className="cursor-pointer text-[#5C5C66] hover:text-[#111113] shrink-0"
                        aria-label={`Remove ${item.title}`}
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {item ? (
                    <>
                      <GarmentVisual product={item} className="aspect-[4/5] w-full" />
                      <div className="mt-2.5">
                        <div className="truncate text-xs font-semibold text-[#111113]">
                          {item.title}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px] text-[#5C5C66]">
                          <span className="truncate">{item.brand}</span>
                          <span className="font-mono text-[#111113] tabular-nums shrink-0">
                            {formatINR(item.price)}
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="weave-surface flex aspect-[4/5] w-full flex-col items-center justify-center border border-dashed border-[#D4D4D8] px-3 text-center">
                      <span className="text-xs font-medium text-[#5C5C66]">
                        Choose {slot.category}
                      </span>
                      <span className="mt-1 text-[11px] text-[#8E8E98]">
                        Tap to browse
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Combined Summary & Save Form */}
          <div className="mt-5 border border-[#E4E4E7] bg-white p-4 sm:mt-6 sm:p-5">
            <div className="flex flex-col justify-between gap-4 border-b border-[#E4E4E7] pb-4 sm:flex-row sm:items-end">
              <div>
                <div className="text-xs text-[#5C5C66]">
                  Combined Look ({selectedItems.length} of 4 pieces)
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                  <span className="font-mono text-2xl font-medium text-[#111113] tabular-nums">
                    {formatINR(combinedPrice)}
                  </span>
                  {totalSavings > 0 && (
                    <span className="font-mono text-xs text-[#15803D] tabular-nums">
                      Save {formatINR(totalSavings)}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={selectedItems.length === 0 || addingLook}
                onClick={handleAddLook}
                className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 bg-[#111113] px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#C81E51] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap sm:w-auto"
              >
                <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{addingLook ? 'Adding…' : 'Add Full Look to Bag'}</span>
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:gap-3">
              <input
                type="text"
                value={outfitName}
                onChange={(e) => setOutfitName(e.target.value)}
                placeholder="Name this outfit (e.g. Jaipur Wedding Edit)"
                className="h-11 flex-1 border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm text-[#111113] placeholder:text-[#8E8E98] focus:border-[#111113] focus:outline-none sm:h-10"
                maxLength={64}
              />

              <div className="flex gap-2.5">
                <select
                  value={outfitOccasion}
                  onChange={(e) => setOutfitOccasion(e.target.value as Occasion)}
                  aria-label="Outfit occasion"
                  className="h-11 flex-1 cursor-pointer border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm text-[#111113] focus:border-[#111113] focus:outline-none sm:h-10 sm:flex-none"
                >
                  {OCCASIONS.map((occ) => (
                    <option key={occ} value={occ}>
                      {occ}
                    </option>
                  ))}
                </select>

                <button
                  type="submit"
                  disabled={saving}
                  className="h-11 cursor-pointer bg-[#C81E51] px-5 text-xs font-medium text-white transition-colors hover:bg-[#A91642] disabled:opacity-50 whitespace-nowrap sm:h-10"
                >
                  {saving ? 'Saving…' : 'Save Outfit'}
                </button>
              </div>
            </form>

            {error && <p className="mt-2.5 text-xs text-[#C81E51]">{error}</p>}

            {lastSavedSlug && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3 text-xs">
                <span className="text-[#15803D]">
                  Outfit saved to your profile and ready to share.
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyShareLink(lastSavedSlug)}
                  className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#111113] underline underline-offset-4 hover:text-[#C81E51]"
                >
                  {copiedSlug === lastSavedSlug ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>Link copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy share link</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Slot Piece Picker */}
        <div className="lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] pb-3">
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto bg-[#F3F3F5] p-1">
              {SLOTS.map((slot) => (
                <button
                  key={slot.category}
                  type="button"
                  onClick={() => setActiveSlot(slot.category)}
                  className={`min-h-[34px] cursor-pointer px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeSlot === slot.category
                      ? 'bg-white text-[#111113] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[#5C5C66] hover:text-[#111113]'
                  }`}
                >
                  {slot.category}
                </button>
              ))}
            </div>
            <span className="font-mono text-xs text-[#5C5C66] tabular-nums">
              {slotCandidates.length} options
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4">
            {slotCandidates.map((item) => {
              const isSelected =
                draft[
                  item.category.toLowerCase() as keyof OutfitDraft
                ]?.id === item.id;

              return (
                <div
                  key={item.id}
                  className={`flex gap-3.5 border bg-white p-3 transition-colors ${
                    isSelected ? 'border-[#C81E51]' : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onInspectProduct(item)}
                    className="w-20 shrink-0 cursor-pointer overflow-hidden bg-[#F3F3F5]"
                  >
                    <GarmentVisual product={item} className="aspect-[3/4] w-full" />
                  </button>

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="truncate text-[11px] text-[#5C5C66]">
                        {item.brand} · {item.occasion}
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-[#111113]">
                        {item.title}
                      </div>
                      <div className="mt-1 font-mono text-xs font-medium text-[#111113] tabular-nums">
                        {formatINR(item.price)}
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] text-[#5C5C66]">{item.fitType}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectSlotItem(item.category, isSelected ? null : item)
                        }
                        className={`min-h-[32px] cursor-pointer px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-[#C81E51] text-white'
                            : 'bg-[#111113] text-white hover:bg-[#C81E51]'
                        }`}
                      >
                        {isSelected ? 'Selected' : 'Use Piece'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Saved Outfits Gallery */}
      <div className="mt-12 border-t border-[#E4E4E7] pt-10 sm:mt-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h3 className="font-editorial text-2xl font-bold tracking-[-0.025em] text-[#111113]">
              Saved Lookbooks
            </h3>
            <p className="mt-1 text-sm text-[#5C5C66]">
              Load any saved outfit back onto the board or share its direct link with friends.
            </p>
          </div>
          <span className="font-mono text-xs text-[#5C5C66] tabular-nums">
            {savedOutfits.length} saved looks
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {savedOutfits.map((outfit) => {
            const pieces = [
              outfit.items.top,
              outfit.items.bottom,
              outfit.items.footwear,
              outfit.items.accessory,
            ].filter((p): p is Product => p !== null);

            return (
              <article
                key={outfit.id}
                className="flex flex-col justify-between border border-[#E4E4E7] bg-white p-4"
              >
                <div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {pieces.slice(0, 4).map((p) => (
                      <GarmentVisual key={p.id} product={p} className="aspect-[4/5] w-full" />
                    ))}
                  </div>

                  <div className="mt-3 text-[11px] text-[#5C5C66]">
                    {outfit.occasion} · {outfit.savesCount} saves
                  </div>
                  <h4 className="mt-0.5 text-[15.5px] font-semibold text-[#111113]">
                    {outfit.name}
                  </h4>
                  <div className="mt-1 font-mono text-sm font-medium text-[#111113] tabular-nums">
                    {formatINR(outfit.totalPrice)}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E4E4E7] pt-3">
                  <div className="flex items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => onLoadOutfit(outfit)}
                      className="min-h-[32px] cursor-pointer text-xs font-semibold text-[#C81E51] hover:underline"
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyShareLink(outfit.shareSlug)}
                      className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 text-xs font-medium text-[#111113] hover:text-[#C81E51]"
                    >
                      {copiedSlug === outfit.shareSlug ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Share</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onIncrementSave(outfit.shareSlug)}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center text-[#5C5C66] hover:text-[#C81E51]"
                      title="Save / bookmark this look"
                      aria-label={`Bookmark ${outfit.name}`}
                    >
                      <BookmarkCheck className="h-3.5 w-3.5" />
                    </button>
                    {outfit.createdBy !== 'Myntra Atelier Stylists' && (
                      <button
                        type="button"
                        onClick={() => onDeleteOutfit(outfit.id)}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center text-[#5C5C66] hover:text-[#C81E51]"
                        title="Delete outfit"
                        aria-label={`Delete ${outfit.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
