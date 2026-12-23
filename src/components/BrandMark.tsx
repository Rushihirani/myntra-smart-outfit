interface BrandMarkProps {
  className?: string;
}

/** Original architectural monogram mark created for the Myntra Atelier hackathon prototype. */
export function BrandMark({ className = 'h-7 w-7' }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="6" fill="#111113" />
      <path
        d="M9 26V10.5L18 19L27 10.5V26"
        stroke="#FFFFFF"
        strokeWidth="2.9"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <rect x="16.2" y="23.2" width="3.6" height="3.6" fill="#C81E51" />
    </svg>
  );
}
