import { useState } from 'react';
import { safeImageSrc } from '../format.ts';
import type { Product } from '../types.ts';

interface GarmentVisualProps {
  product: Product;
  className?: string;
}

function FlatGarmentSvg({ product }: { product: Product }) {
  const fill = product.colorHex;
  const accent = product.accentHex;
  const lightBase = isLightColor(fill);
  const stitch = lightBase ? 'rgba(17,17,19,0.22)' : 'rgba(255,255,255,0.28)';
  const outline = lightBase ? '#2A2A30' : '#111113';

  switch (product.garmentKind) {
    case 'shirt':
      return (
        <svg viewBox="0 0 220 260" className="h-[78%] w-[78%]" aria-hidden="true">
          <path
            d="M82 42 L56 54 L28 118 L52 132 L68 96 L68 214 L152 214 L152 96 L168 132 L192 118 L164 54 L138 42 Q110 62 82 42 Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M82 42 L110 68 L138 42 L126 30 Q110 38 94 30 Z" fill={fill} stroke={outline} strokeWidth="1.4" />
          <line x1="110" y1="68" x2="110" y2="214" stroke={stitch} strokeWidth="1.5" strokeDasharray="3 3" />
          <circle cx="110" cy="92" r="2.2" fill={accent} />
          <circle cx="110" cy="118" r="2.2" fill={accent} />
          <circle cx="110" cy="144" r="2.2" fill={accent} />
          <circle cx="110" cy="170" r="2.2" fill={accent} />
          <rect x="122" y="96" width="22" height="24" rx="2" fill="none" stroke={stitch} strokeWidth="1.2" />
          <path d="M68 206 L152 206" stroke={stitch} strokeWidth="1" />
        </svg>
      );
    case 'knit':
      return (
        <svg viewBox="0 0 220 260" className="h-[78%] w-[78%]" aria-hidden="true">
          <path
            d="M78 46 L52 56 L26 150 L50 156 L66 104 L66 212 L154 212 L154 104 L170 156 L194 150 L168 56 L142 46 Q110 58 78 46 Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M78 46 Q110 26 142 46 L136 58 Q110 48 84 58 Z" fill={accent} stroke={outline} strokeWidth="1.2" />
          <line x1="110" y1="54" x2="110" y2="108" stroke="#E4E4E7" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="106" y="72" width="8" height="12" rx="1.5" fill="#D4D4D8" />
          <rect x="66" y="198" width="88" height="14" fill={accent} opacity="0.55" />
          <path d="M31 140 L52 146 M168 146 L189 140" stroke={stitch} strokeWidth="4" />
        </svg>
      );
    case 'tshirt':
      return (
        <svg viewBox="0 0 220 260" className="h-[78%] w-[78%]" aria-hidden="true">
          <path
            d="M80 48 L50 60 L26 104 L56 120 L70 98 L70 212 L150 212 L150 98 L164 120 L194 104 L170 60 L140 48 Q110 72 80 48 Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M80 48 Q110 74 140 48 Q110 60 80 48 Z" fill={accent} opacity="0.3" />
          <path d="M76 52 Q110 78 144 52" fill="none" stroke={stitch} strokeWidth="1.4" />
          <path d="M70 202 L150 202" stroke={stitch} strokeWidth="1.3" strokeDasharray="3 3" />
          <path d="M32 98 L58 112 M162 112 L188 98" stroke={stitch} strokeWidth="1.2" strokeDasharray="3 3" />
        </svg>
      );
    case 'denim':
      return (
        <svg viewBox="0 0 220 260" className="h-[80%] w-[80%]" aria-hidden="true">
          <path
            d="M66 36 L154 36 L160 222 L120 222 L110 108 L100 222 L60 222 Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <line x1="66" y1="54" x2="154" y2="54" stroke={accent} strokeWidth="1.6" />
          <line x1="110" y1="36" x2="110" y2="108" stroke={accent} strokeWidth="1.4" />
          <circle cx="110" cy="45" r="3" fill={accent} />
          <path d="M68 74 Q88 74 92 54 M152 74 Q132 74 128 54" fill="none" stroke={accent} strokeWidth="1.5" />
          <rect x="60" y="210" width="40" height="12" fill={accent} opacity="0.28" />
          <rect x="120" y="210" width="40" height="12" fill={accent} opacity="0.28" />
        </svg>
      );
    case 'churidar':
      return (
        <svg viewBox="0 0 220 260" className="h-[80%] w-[80%]" aria-hidden="true">
          <path
            d="M64 38 L156 38 L142 222 L116 222 L110 112 L104 222 L78 222 Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <line x1="65" y1="54" x2="155" y2="54" stroke={stitch} strokeWidth="1.4" />
          <line x1="110" y1="38" x2="110" y2="112" stroke={stitch} strokeWidth="1.2" />
          <path d="M84 206 L84 222 M136 206 L136 222" stroke={outline} strokeWidth="1.4" />
          <path d="M90 120 Q92 170 90 218 M130 120 Q128 170 130 218" fill="none" stroke={stitch} strokeWidth="1" strokeDasharray="3 4" />
        </svg>
      );
    case 'trouser':
      return (
        <svg viewBox="0 0 220 260" className="h-[80%] w-[80%]" aria-hidden="true">
          <path
            d="M66 36 L154 36 L158 222 L120 222 L110 106 L100 222 L62 222 Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <line x1="66" y1="52" x2="154" y2="52" stroke={stitch} strokeWidth="1.3" />
          <line x1="65" y1="52" x2="63" y2="222" stroke={accent} strokeWidth="5" opacity="0.8" />
          <line x1="155" y1="52" x2="157" y2="222" stroke={accent} strokeWidth="5" opacity="0.8" />
          <line x1="86" y1="56" x2="82" y2="216" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
          <line x1="134" y1="56" x2="138" y2="216" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
        </svg>
      );
    case 'sneaker':
      return (
        <svg viewBox="0 0 240 200" className="h-[78%] w-[78%]" aria-hidden="true">
          <path
            d="M28 124 C28 96 42 74 62 66 L86 92 C104 96 126 88 148 80 L198 106 C210 112 214 126 212 136 L28 136 Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="26" y="132" width="188" height="18" rx="6" fill="#FFFFFF" stroke={outline} strokeWidth="1.5" />
          <path d="M98 90 L114 102 M116 86 L132 98 M134 82 L150 94" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M40 120 L74 120" stroke={stitch} strokeWidth="1.2" strokeDasharray="3 3" />
        </svg>
      );
    case 'jutti':
      return (
        <svg viewBox="0 0 240 200" className="h-[78%] w-[78%]" aria-hidden="true">
          <path
            d="M26 126 C30 98 48 84 74 88 C98 92 126 106 164 104 C188 103 206 100 214 114 C216 128 202 136 176 138 L38 138 C28 138 25 133 26 126 Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.5"
          />
          <path d="M120 106 Q160 118 208 112" fill="none" stroke={accent} strokeWidth="2" />
          <path d="M148 110 C156 118 168 118 178 110" fill="none" stroke={accent} strokeWidth="1.6" />
          <rect x="30" y="138" width="180" height="7" rx="3" fill={accent} opacity="0.7" />
        </svg>
      );
    case 'watch':
      return (
        <svg viewBox="0 0 200 260" className="h-[80%] w-[80%]" aria-hidden="true">
          <rect x="82" y="28" width="36" height="62" rx="4" fill={accent} stroke={outline} strokeWidth="1.4" />
          <rect x="82" y="170" width="36" height="62" rx="4" fill={accent} stroke={outline} strokeWidth="1.4" />
          <circle cx="100" cy="130" r="48" fill={fill} stroke={outline} strokeWidth="1.8" />
          <circle cx="100" cy="130" r="40" fill="#F8F8FA" stroke={outline} strokeWidth="1" />
          <rect x="148" y="124" width="6" height="12" rx="1.5" fill={fill} stroke={outline} strokeWidth="1" />
          <line x1="100" y1="95" x2="100" y2="102" stroke={outline} strokeWidth="1.6" />
          <line x1="100" y1="158" x2="100" y2="165" stroke={outline} strokeWidth="1.6" />
          <line x1="65" y1="130" x2="72" y2="130" stroke={outline} strokeWidth="1.6" />
          <line x1="128" y1="130" x2="135" y2="130" stroke={outline} strokeWidth="1.6" />
          <line x1="100" y1="130" x2="100" y2="104" stroke={outline} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="100" y1="130" x2="122" y2="138" stroke={outline} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="100" cy="130" r="3" fill="#C81E51" />
        </svg>
      );
    case 'belt':
      return (
        <svg viewBox="0 0 240 200" className="h-[78%] w-[78%]" aria-hidden="true">
          <path
            d="M46 108 C46 72 90 66 132 66 C178 66 202 78 202 104 C202 134 170 144 126 144 L52 144"
            fill="none"
            stroke={fill}
            strokeWidth="22"
            strokeLinecap="round"
          />
          <path
            d="M46 108 C46 72 90 66 132 66 C178 66 202 78 202 104 C202 134 170 144 126 144 L52 144"
            fill="none"
            stroke={accent}
            strokeWidth="1.6"
            strokeDasharray="4 4"
            opacity="0.55"
          />
          <rect x="34" y="92" width="38" height="32" rx="4" fill="#D4D4D8" stroke={outline} strokeWidth="1.6" />
          <rect x="44" y="99" width="22" height="18" rx="2" fill="#F3F3F5" stroke={outline} strokeWidth="1" />
          <line x1="44" y1="108" x2="62" y2="108" stroke={outline} strokeWidth="2" strokeLinecap="round" />
          <circle cx="144" cy="144" r="2.6" fill="#F3F3F5" />
          <circle cx="160" cy="141" r="2.6" fill="#F3F3F5" />
          <circle cx="176" cy="135" r="2.6" fill="#F3F3F5" />
        </svg>
      );
    case 'tote':
      return (
        <svg viewBox="0 0 220 260" className="h-[78%] w-[78%]" aria-hidden="true">
          <path d="M80 96 C80 48 140 48 140 96" fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round" />
          <path d="M52 96 L168 96 L158 214 L62 214 Z" fill={fill} stroke={outline} strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="56" y1="112" x2="164" y2="112" stroke={stitch} strokeWidth="1.3" strokeDasharray="4 3" />
          <rect x="86" y="136" width="48" height="44" rx="2" fill="none" stroke={stitch} strokeWidth="1.3" />
          <circle cx="110" cy="104" r="3" fill={accent} />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 220 260" className="h-[78%] w-[78%]" aria-hidden="true">
          <path
            d="M80 44 L54 58 L30 130 L56 138 L68 96 L68 214 L152 214 L152 96 L164 138 L190 130 L166 58 L140 44 Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.5"
          />
        </svg>
      );
  }
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 145;
}

export function GarmentVisual({ product, className = '' }: GarmentVisualProps) {
  const [failed, setFailed] = useState(false);
  const src = safeImageSrc(product.imageUrl);

  if (src && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#F3F3F5] ${className}`}>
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
      className={`weave-surface relative flex flex-col items-center justify-center overflow-hidden p-4 ${className}`}
    >
      <FlatGarmentSvg product={product} />
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] text-[#5C5C66]">
        <span className="flex items-center gap-1.5 truncate">
          <span
            className="inline-block h-2.5 w-2.5 shrink-0 border border-black/15"
            style={{ backgroundColor: product.colorHex }}
            aria-hidden="true"
          />
          <span className="truncate">{product.colorName}</span>
        </span>
        <span className="font-mono text-[10px] tracking-wide uppercase opacity-75 shrink-0">
          {product.category}
        </span>
      </div>
    </div>
  );
}
