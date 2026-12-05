import { Star } from "lucide-react";

const reviews = [
  {
    quote:
      "The cleanest coconut oil I have ever used. It absorbs into damp skin without feeling heavy and smells faintly of fresh coconut—never artificial.",
    author: "Amara O.",
    location: "Lagos",
    product: "Pure Virgin Coconut Oil (500ml)",
  },
  {
    quote:
      "My natural 4C hair stays hydrated for days when I seal with the Hair Growth Blend. Zero buildup on my scalp and noticeable softness.",
    author: "Chidinma K.",
    location: "Abuja",
    product: "Botanical Hair Growth Blend",
  },
  {
    quote:
      "We switched our entire spa massage menu to JASDA's 1L cold-pressed oil. Clients constantly ask what we use on their skin.",
    author: "Tunde A.",
    location: "Port Harcourt",
    product: "Cold-Pressed Coconut Oil (1L)",
  },
];

export function TestimonialsSection() {
  return (
    <section className="bg-background py-20 md:py-28">
      <div className="mx-auto max-w-[1360px] px-5 md:px-10">
        <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-8 md:flex-row md:items-end">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.26em] text-brand-deep">
              05 — Verified Reviews
            </span>
            <h2 className="mt-2 font-display text-4xl uppercase tracking-[0.02em] text-ink md:text-5xl">
              Trusted by Daily Ritualists
            </h2>
          </div>
          <p className="text-[12px] font-medium uppercase tracking-[0.18em] text-subtle">
            4.9 / 5.0 Average Rating
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-8">
          {reviews.map((review) => (
            <article
              key={review.author}
              className="flex flex-col justify-between border-l-2 border-brand pl-6"
            >
              <div>
                <div className="flex items-center gap-1 text-brand-deep">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-current" />
                  ))}
                </div>
                <p className="mt-5 font-serif text-[22px] leading-snug text-ink">
                  “{review.quote}”
                </p>
              </div>

              <div className="mt-8">
                <p className="text-[11.5px] font-bold uppercase tracking-[0.18em] text-ink">
                  {review.author}{" "}
                  <span className="font-normal text-subtle">· {review.location}</span>
                </p>
                <p className="mt-1 text-[12px] text-subtle">
                  Verified Buyer — {review.product}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
