import { Heart, ShoppingBag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { formatINR } from '../format.ts';
import type { Product, SizeCode } from '../types.ts';
import { GarmentVisual } from './GarmentVisual.tsx';

interface WishlistDrawerProps {
  open: boolean;
  products: Product[];
  recommendedSize: SizeCode | null;
  onClose: () => void;
  onRemove: (productId: string) => Promise<void>;
  onMoveToBag: (product: Product, size: SizeCode) => Promise<void>;
  onInspect: (product: Product) => void;
}

const SIZES: SizeCode[] = ['S', 'M', 'L', 'XL'];

export function WishlistDrawer({
  open,
  products,
  recommendedSize,
  onClose,
  onRemove,
  onMoveToBag,
  onInspect,
}: WishlistDrawerProps) {
  const [sizeSelections, setSizeSelections] = useState<Record<string, SizeCode>>({});
  const [movingId, setMovingId] = useState<string | null>(null);

  if (!open) return null;

  const getSelectedSize = (product: Product): SizeCode => {
    const chosen = sizeSelections[product.id];
    if (chosen && product.stock[chosen] > 0) return chosen;
    if (recommendedSize && product.stock[recommendedSize] > 0) return recommendedSize;
    return SIZES.find((s) => product.stock[s] > 0) ?? 'M';
  };

  const handleMove = async (product: Product) => {
    setMovingId(product.id);
    try {
      await onMoveToBag(product, getSelectedSize(product));
    } finally {
      setMovingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="Saved wishlist"
      onClick={onClose}
    >
      <div
        className="flex h-dvh w-full max-w-[440px] flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E4E4E7] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 fill-[#C81E51] text-[#C81E51]" aria-hidden="true" />
            <h2 className="font-editorial text-xl font-bold tracking-[-0.02em] text-[#111113]">
              Wishlist ({products.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 cursor-pointer items-center justify-center border border-[#E4E4E7] text-[#111113] hover:border-[#111113] sm:h-9 sm:w-9"
            aria-label="Close wishlist"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {products.length === 0 ? (
            <div className="py-16 text-center">
              <Heart className="mx-auto h-7 w-7 text-[#D4D4D8]" aria-hidden="true" />
              <p className="font-editorial mt-3 text-xl font-semibold text-[#111113]">
                Nothing saved yet
              </p>
              <p className="mt-2 text-sm text-[#5C5C66]">
                Tap the heart icon on any piece to save it here. Saved items also personalize your recommendations.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E4E7]">
              {products.map((product) => {
                const selectedSize = getSelectedSize(product);
                const discountPct = Math.round(((product.mrp - product.price) / product.mrp) * 100);
                return (
                  <div key={product.id} className="flex gap-3.5 py-4">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onInspect(product);
                      }}
                      className="w-20 shrink-0 cursor-pointer overflow-hidden bg-[#F3F3F5]"
                    >
                      <GarmentVisual product={product} className="aspect-[3/4] w-full" />
                    </button>

                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="truncate text-xs text-[#5C5C66]">{product.brand}</span>
                          <button
                            type="button"
                            onClick={() => onRemove(product.id)}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center text-[#8E8E98] hover:text-[#C81E51]"
                            aria-label={`Remove ${product.title} from wishlist`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onInspect(product);
                          }}
                          className="mt-0.5 block cursor-pointer text-left text-sm font-semibold leading-snug text-[#111113] hover:text-[#C81E51]"
                        >
                          {product.title}
                        </button>

                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="font-mono text-sm font-medium text-[#111113] tabular-nums">
                            {formatINR(product.price)}
                          </span>
                          {discountPct > 0 && (
                            <span className="font-mono text-[11px] text-[#C81E51] tabular-nums">
                              {discountPct}% off
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1">
                          {SIZES.map((sz) => {
                            const inStock = product.stock[sz] > 0;
                            const active = selectedSize === sz;
                            return (
                              <button
                                key={sz}
                                type="button"
                                disabled={!inStock}
                                onClick={() =>
                                  setSizeSelections((prev) => ({ ...prev, [product.id]: sz }))
                                }
                                className={`h-7 w-7 cursor-pointer border font-mono text-[11px] disabled:opacity-30 ${
                                  active
                                    ? 'border-[#111113] bg-[#111113] text-white'
                                    : 'border-[#E4E4E7] text-[#111113] hover:border-[#111113]'
                                }`}
                              >
                                {sz}
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          disabled={movingId === product.id}
                          onClick={() => handleMove(product)}
                          className="inline-flex h-7 flex-1 cursor-pointer items-center justify-center gap-1.5 bg-[#C81E51] px-2.5 text-[11px] font-medium text-white hover:bg-[#A91642] disabled:opacity-50 whitespace-nowrap"
                        >
                          <ShoppingBag className="h-3 w-3" aria-hidden="true" />
                          <span>{movingId === product.id ? 'Moving…' : 'Move to Bag'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
