const supporters = [
  "Anzisha",
  "Harambean",
  "Her Story",
  "Enterprise & Heels",
  "The Money Mechanic",
  "Clientele",
  "Lenco",
];

export function SupportersMarquee() {
  return (
    <section
      aria-label="Companies that have supported our journey"
      className="w-full overflow-hidden border-y border-hairline bg-espresso py-4 text-white"
    >
      <div className="flex w-max animate-marquee items-center hover:[animation-play-state:paused]">
        {[0, 1].map((dup) => (
          <div key={dup} className="flex shrink-0 items-center">
            <span className="mr-8 pl-8 text-[10px] font-bold uppercase tracking-[0.26em] text-brand">
              Supported Our Journey
            </span>
            {supporters.map((name) => (
              <div key={`${dup}-${name}`} className="flex items-center">
                <span className="font-display text-lg uppercase tracking-[0.08em] text-white/90 md:text-xl">
                  {name}
                </span>
                <span className="mx-7 h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
