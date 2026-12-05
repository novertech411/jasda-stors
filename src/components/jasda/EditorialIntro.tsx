import { PlaceholderVisual } from "./PlaceholderVisual";

export function EditorialIntro() {
  return (
    <section id="editorial-intro" className="relative bg-cream pt-16 pb-20 md:pt-24 md:pb-28">
      <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 md:px-10 lg:grid-cols-12 lg:gap-14">
        {/* Left Editorial Narrative */}
        <div className="lg:col-span-6">
          <h2 className="font-sans text-3xl leading-[1.15] font-bold tracking-tight text-ink sm:text-4xl md:text-[40px]">
            We&apos;ve Been Told To Care For Every Part Of Our Body...
            <span className="mt-1 block font-serif font-semibold text-brand-deep">
              Without Knowing What&apos;s Inside
            </span>
          </h2>

          <div className="mt-6 space-y-4 text-[14px] leading-relaxed text-subtle md:text-[14.5px]">
            <p>
              We&apos;ve learned how to moisturize our skin, nourish our hair, and support our
              overall wellness with routines designed for everyday confidence.
            </p>
            <p>
              But when it came to natural oils,{" "}
              <strong className="font-semibold text-ink">
                most of us were never taught
              </strong>{" "}
              that high-heat refining strips away the very nutrients our skin and scalp need most.
            </p>
            <p>
              So we did what everyone else did—and settled for whatever was already on the shelf.
            </p>
          </div>
        </div>

        {/* Right Product / Editorial Visual */}
        <div className="lg:col-span-6">
          <PlaceholderVisual
            label="EDITORIAL PRODUCT GROUP · 4:3"
            sublabel="Cold-Pressed Virgin Coconut Oil Trio"
            aspect="aspect-[4/3]"
            tone="sand"
          />
        </div>
      </div>

      {/* Centered Bottom Callout Card */}
      <div className="mx-auto mt-14 max-w-2xl px-5 md:mt-16">
        <div className="border border-hairline bg-background px-8 py-6 text-center shadow-xs">
          <p className="font-serif text-[17px] leading-relaxed font-medium text-brand-deep md:text-[19px]">
            Not because we didn&apos;t care, but because no one ever showed us there was a purer,
            cold-pressed way.
          </p>
        </div>
      </div>
    </section>
  );
}
