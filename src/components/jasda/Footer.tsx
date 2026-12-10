import jasdaLogo from "@/assets/jasda-logo.webp";

export function Footer() {
  return (
    <footer className="bg-espresso text-white">
      <div className="mx-auto max-w-[1360px] px-5 py-16 md:px-10 md:py-20">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-12">
          {/* Brand Column */}
          <div className="md:col-span-4">
            <a href="/" className="inline-block">
              <img
                src={jasdaLogo}
                alt="JASDA Stores"
                className="h-9 w-auto brightness-0 invert"
                width={480}
                height={197}
              />
            </a>
            <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-white/65">
              Pure cold-pressed Nigerian coconut oil for skin, hair, and everyday botanical
              wellness. Unrefined, chemical-free, and bottled fresh.
            </p>
          </div>

          {/* Navigation Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-8">
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">
                Shop
              </h3>
              <ul className="mt-4 space-y-3 text-[13px] text-white/75">
                <li>
                  <a href="/shop" className="hover:text-white">
                    Shop All
                  </a>
                </li>
                <li>
                  <a href="/#featured-products" className="hover:text-white">
                    Sizes &amp; Prices
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">
                Company
              </h3>
              <ul className="mt-4 space-y-3 text-[13px] text-white/75">
                <li>
                  <a href="/#editorial-intro" className="hover:text-white">
                    Our Philosophy
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white">
                    Extraction Process
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white">
                    Stockists
                  </a>
                </li>
                <li>
                  <a
                    href="https://wa.me/2348170917228"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-white"
                  >
                    WhatsApp Us
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">
                Support
              </h3>
              <ul className="mt-4 space-y-3 text-[13px] text-white/75">
                <li>
                  <a href="#" className="hover:text-white">
                    Shipping & Delivery
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white">
                    Returns & Refunds
                  </a>
                </li>
                <li>
                  <a href="#" className="hover:text-white">
                    FAQ
                  </a>
                </li>
                <li>
                  <a href="/privacy" className="hover:text-white">
                    Privacy Policy
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-[12px] text-white/50 sm:flex-row">
          <p>© {new Date().getFullYear()} JASDA Stores. All rights reserved.</p>
          <p>Crafted in Nigeria · Pure Cold-Pressed Care</p>
        </div>
      </div>
    </footer>
  );
}
