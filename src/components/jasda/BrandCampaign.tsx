import modelsCampaignImg from "@/assets/newassests /3 models holding tubs amd bottles-3.webp";

export function BrandCampaign() {
  return (
    <section className="w-full bg-sand pt-16 pb-16 text-ink md:pt-24 md:pb-24">
      {/* Centered Editorial Header */}
      <div className="mx-auto max-w-2xl px-5 text-center md:px-10">
        <h2 className="font-sans text-3xl leading-[1.15] font-bold tracking-tight text-brand-deep sm:text-4xl md:text-[42px]">
          This Is What The New Standard Looks Like
        </h2>
        <p className="mt-3 font-sans text-lg font-bold text-ink sm:text-xl">
          Meet The Only Cold-Pressed Oil You&apos;ll Ever Need
        </p>
        <p className="mt-4 text-[14px] leading-relaxed text-subtle sm:text-[15px]">
          Our bestselling botanical collection is where better skin and hair care begins.
        </p>
      </div>

      {/* Full-Width Cropped Image */}
      <div className="relative mt-8 w-full overflow-hidden md:mt-10">
        <img
          src={modelsCampaignImg}
          alt="Three models holding JASDA cold-pressed coconut oil tubs and bottles"
          className="block h-auto w-full origin-top scale-[1.03] object-cover object-top"
        />
      </div>

      {/* Overlapping White Callout Card */}
      <div className="relative z-10 mx-auto -mt-16 max-w-md px-5 sm:-mt-24 sm:max-w-lg">
        <div className="border border-hairline bg-background px-6 py-6 text-center shadow-xs sm:px-8 sm:py-7">
          <p className="text-[13.5px] leading-relaxed text-ink/85 sm:text-[15px]">
            Your skin and scalp naturally thrive on pure, unrefined nutrients—which is why every
            JASDA bottle is cold-pressed with{" "}
            <strong className="font-semibold text-brand-deep">
              100% plant-powered, chemical-free coconut oil
            </strong>{" "}
            that works with your body instead of against it.
          </p>
        </div>
      </div>

      {/* Closing Line */}
      <div className="mx-auto mt-10 max-w-xl px-5 text-center">
        <p className="text-[14px] leading-relaxed text-ink/85 sm:text-[15px]">
          When your skin and hair get the nourishment they were designed for,{" "}
          <strong className="font-semibold text-brand-deep">
            feeling soft, radiant, and confident becomes your everyday
          </strong>
          —not your occasional.
        </p>
        <p className="mt-5 text-[14px] font-medium text-ink">
          Find the formula that&apos;s right for you.
        </p>
      </div>
    </section>
  );
}
