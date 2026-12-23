import { ImageOff } from 'lucide-react';
import { useState } from 'react';
import { safeImageSrc } from '../format.ts';
import type { Product } from '../types.ts';

interface GarmentVisualProps {
  product: Product;
  className?: string;
}

export function GarmentVisual({ product, className = '' }: GarmentVisualProps) {
  const [failed, setFailed] = useState(false);
  const src = safeImageSrc(product.imageUrl);

  if (src && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#F2F2F4] ${className}`}>
        <img
          src={src}
          alt={product.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`weave-surface relative flex flex-col items-center justify-center overflow-hidden border border-[#E4E4E7] bg-[#F2F2F4] p-4 text-center ${className}`}
    >
      <span
        className="mb-3 inline-flex h-12 w-12 items-center justify-center border border-black/10 shadow-sm"
        style={{ backgroundColor: product.colorHex }}
        aria-hidden="true"
      >
        <ImageOff className="h-4 w-4 text-white mix-blend-difference opacity-80" />
      </span>
      <span className="line-clamp-2 max-w-[85%] text-xs font-semibold text-[#111113]">
        {product.title}
      </span>
      <span className="mt-1 font-mono text-[10px] tracking-wide text-[#5C5C66] uppercase">
        {product.colorName} · {product.category}
      </span>
    </div>
  );
}
