import { BrandMark } from './BrandMark.tsx';
import type { ActiveTab } from './Header.tsx';

interface FooterProps {
  onSelectTab: (tab: ActiveTab) => void;
}

export function Footer({ onSelectTab }: FooterProps) {
  return (
    <footer className="mt-14 border-t border-[#E4E4E7] bg-white sm:mt-16">
      <div className="mx-auto flex max-w-[1320px] flex-col justify-between gap-6 px-4 py-9 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex items-start gap-3">
          <BrandMark className="mt-0.5 h-7 w-7" />
          <div>
            <div className="font-editorial text-lg font-bold leading-tight tracking-[-0.025em] text-[#111113]">
              Myntra Atelier
            </div>
            <p className="mt-1 text-xs text-[#5C5C66]">
              Smart Outfit Builder &amp; Size-Confidence Storefront · Hackathon prototype (not an official Myntra site).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#5C5C66]">
          <button
            type="button"
            onClick={() => {
              onSelectTab('catalog');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="cursor-pointer hover:text-[#111113]"
          >
            Catalog
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectTab('lookbook');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="cursor-pointer hover:text-[#111113]"
          >
            Lookbook Builder
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectTab('sizing');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="cursor-pointer hover:text-[#111113]"
          >
            Size Studio
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectTab('insights');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="cursor-pointer hover:text-[#111113]"
          >
            Store Insights
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectTab('admin');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="cursor-pointer hover:text-[#111113]"
          >
            Admin Studio
          </button>
        </div>
      </div>
    </footer>
  );
}
