const pillars = [
  { label: "100% Cold-Pressed", detail: "Zero heat or solvent extraction" },
  { label: "Unrefined & Pure", detail: "Single-origin Nigerian coconuts" },
  { label: "Chemical-Free", detail: "No parabens, silicones, or fillers" },
  { label: "Small-Batch Fresh", detail: "Bottled weekly for potency" },
  { label: "Dermatologist Loved", detail: "Gentle for skin, scalp & baby" },
];

export function CredibilityStrip() {
  return (
    <section className="border-y border-hairline bg-background">
      <div className="mx-auto max-w-[1360px] px-5 py-6 md:px-10">
        <div className="grid grid-cols-2 gap-y-5 gap-x-6 sm:grid-cols-3 lg:grid-cols-5">
          {pillars.map((item) => (
            <div
              key={item.label}
              className="flex flex-col border-l border-hairline pl-4 first:border-l-0 first:pl-0"
            >
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink">
                {item.label}
              </span>
              <span className="mt-1 text-[12px] text-subtle">{item.detail}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
