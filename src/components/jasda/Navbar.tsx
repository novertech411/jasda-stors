import { useState } from "react";
import { Menu, Search, ShoppingBag, X } from "lucide-react";
import jasdaLogo from "@/assets/jasda-logo.webp";
import { useCart } from "@/lib/cart";

const WHATSAPP = import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined;

const navLinks = [
  { label: "Shop All", href: "/shop" },
  { label: "Sizes", href: "/#featured-products" },
  { label: "Uses", href: "/#categories" },
  { label: "Our Story", href: "/#editorial-intro" },
  { label: "Contact", href: WHATSAPP ? `https://wa.me/${WHATSAPP}` : "/#newsletter" },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { count: cartCount, open: openCart } = useCart();

  return (
    <header className="sticky top-0 z-50 border-b border-hairline bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between px-5 md:h-20 md:px-10">
        {/* Left: Mobile Menu + Desktop Primary Links */}
        <div className="flex items-center gap-6">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
            className="grid h-9 w-9 place-items-center text-ink md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <nav className="hidden items-center gap-7 md:flex">
            {navLinks.slice(0, 3).map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="text-[11.5px] font-medium uppercase tracking-[0.18em] text-ink/80 transition-colors hover:text-ink"
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>

        {/* Center: Brand Logo */}
        <a href="/" className="flex items-center">
          <img
            src={jasdaLogo}
            alt="JASDA Stores"
            className="h-8 w-auto md:h-9"
            width={480}
            height={197}
          />
        </a>

        {/* Right: Secondary Links + Utility Icons */}
        <div className="flex items-center gap-5 md:gap-7">
          <nav className="hidden items-center gap-7 md:flex">
            {navLinks.slice(3).map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="text-[11.5px] font-medium uppercase tracking-[0.18em] text-ink/80 transition-colors hover:text-ink"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <a
              href="/shop?focus=search"
              aria-label="Search products"
              className="hidden h-9 w-9 place-items-center text-ink/80 transition-colors hover:text-ink sm:grid"
            >
              <Search className="h-[17px] w-[17px]" strokeWidth={1.6} />
            </a>
            <button
              type="button"
              aria-label={`Shopping bag, ${cartCount} items`}
              onClick={openCart}
              className="relative grid h-9 w-9 place-items-center text-ink transition-colors hover:text-brand-deep"
            >
              <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.6} />
              {cartCount > 0 ? (
                <span className="absolute top-1 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[9px] font-semibold text-ink">
                  {cartCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-xs md:hidden">
          <div className="flex h-full w-4/5 max-w-xs flex-col justify-between bg-background p-6">
            <div>
              <div className="flex items-center justify-between border-b border-hairline pb-4">
                <span className="font-serif text-xl font-semibold tracking-[0.16em] text-ink">
                  JASDA
                </span>
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setMobileOpen(false)}
                  className="grid h-8 w-8 place-items-center text-ink"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="mt-6 flex flex-col gap-5">
                {navLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="text-xs font-medium uppercase tracking-[0.2em] text-ink"
                  >
                    {link.label}
                  </a>
                ))}
              </nav>
            </div>
            <div className="border-t border-hairline pt-4">
              <a
                href="/shop"
                onClick={() => setMobileOpen(false)}
                className="block w-full bg-ink py-2.5 text-center text-[11px] font-medium uppercase tracking-[0.2em] text-white"
              >
                Shop Now
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
