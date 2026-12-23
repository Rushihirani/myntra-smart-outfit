import { Heart, Menu, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import { BrandMark } from './BrandMark.tsx';

export type ActiveTab = 'catalog' | 'lookbook' | 'sizing' | 'insights' | 'admin';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
  onOpenWishlist: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'catalog', label: 'Catalog' },
  { id: 'lookbook', label: 'Lookbook' },
  { id: 'sizing', label: 'Size Studio' },
  { id: 'insights', label: 'Insights' },
  { id: 'admin', label: 'Admin' },
];

export function Header({
  activeTab,
  onSelectTab,
  cartCount,
  wishlistCount,
  onOpenCart,
  onOpenWishlist,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (id: ActiveTab) => {
    onSelectTab(id);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4E4E7] bg-[#FBFBFB]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('catalog')}
          className="inline-flex cursor-pointer items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C81E51]"
        >
          <BrandMark className="h-7 w-7" />
          <span className="font-editorial text-[19px] font-bold tracking-[-0.03em] text-[#111113] sm:text-[21px]">
            Myntra Atelier
          </span>
        </button>

        {/* Zone 2: Single-line Navigation Links */}
        <nav
          className="hidden md:flex items-center gap-5 lg:gap-8"
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`cursor-pointer border-b-[2px] py-1.5 text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C81E51] ${
                  active
                    ? 'border-[#C81E51] text-[#111113]'
                    : 'border-transparent text-[#5C5C66] hover:border-[#D4D4D8] hover:text-[#111113]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Wishlist & Bag Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenWishlist}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 border border-[#E4E4E7] bg-white px-2.5 py-2 text-xs font-medium text-[#111113] transition-colors hover:border-[#111113] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C81E51] sm:px-3"
            aria-label={`Open wishlist with ${wishlistCount} saved items`}
            title="Wishlist"
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                wishlistCount > 0 ? 'fill-[#C81E51] text-[#C81E51]' : 'text-[#111113]'
              }`}
              aria-hidden="true"
            />
            <span className="font-mono tabular-nums">{wishlistCount}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 bg-[#111113] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#C81E51] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C81E51] focus-visible:ring-offset-2 sm:px-4"
            aria-label={`Open shopping bag with ${cartCount} items`}
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Bag</span>
            <span className="font-mono tabular-nums">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center border border-[#E4E4E7] bg-white text-[#111113] transition-colors hover:border-[#111113] md:hidden"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <nav
          className="border-t border-[#E4E4E7] bg-white px-4 py-2 shadow-sm md:hidden"
          aria-label="Mobile navigation"
        >
          <div className="flex flex-col divide-y divide-[#E4E4E7]">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex min-h-[48px] cursor-pointer items-center justify-between text-left text-[15px] font-medium transition-colors ${
                    active ? 'text-[#C81E51]' : 'text-[#111113] hover:text-[#C81E51]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="font-mono text-[11px] font-normal text-[#5C5C66]">
                      Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
