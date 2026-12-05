import { ArrowUpRight } from "lucide-react";
import { Link } from "@tanstack/react-router";

import aboutBottle from "@/assets/about-bottle.webp";
import heroShot from "@/assets/hero.webp";
import productShot from "@/assets/product.webp";

const uses = [
  { title: "Skin & Body", benefit: "Deep barrier hydration", image: aboutBottle },
  { title: "Hair & Scalp", benefit: "Strength & natural sheen", image: productShot },
  { title: "Everyday Wellness", benefit: "One pure oil, many rituals", image: heroShot },
];

export function ShopByCategory() {
  return (
    <section id="categories" className="bg-sand py-20 md:py-28">
      <div className="mx-auto max-w-[1360px] px-5 md:px-10">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.26em] text-brand-deep">
              03 — Shop By Use
            </span>
            <h2 className="mt-2 font-display text-4xl uppercase tracking-[0.02em] text-ink md:text-5xl">
              Targeted Care{" "}
              <span className="font-serif font-semibold lowercase tracking-normal">
                for every ritual
              </span>
            </h2>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {uses.map((cat) => (
            <Link key={cat.title} to="/shop" className="group block">
              <div className="aspect-[4/5] overflow-hidden bg-cream">
                <img
                  src={cat.image}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-contain p-8 transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="mt-4 flex items-center justify-between border-b border-ink/15 pb-3">
                <div>
                  <h3 className="text-[14px] font-bold uppercase tracking-[0.08em] text-ink">
                    {cat.title}
                  </h3>
                  <p className="mt-0.5 text-[12px] text-subtle">{cat.benefit}</p>
                </div>
                <ArrowUpRight className="h-4 w-4 text-ink transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
