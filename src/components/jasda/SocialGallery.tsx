import { Instagram } from "lucide-react";
import { PlaceholderVisual } from "./PlaceholderVisual";

const socialTiles = [
  { id: "soc-1", label: "SOCIAL · 4:5", sub: "Morning Glow Routine", tone: "sand" as const },
  { id: "soc-2", label: "SOCIAL · 4:5", sub: "Cold-Pressing Process", tone: "cream" as const },
  { id: "soc-3", label: "SOCIAL · 4:5", sub: "Scalp Oil Ritual", tone: "stone" as const },
  { id: "soc-4", label: "SOCIAL · 4:5", sub: "Texture & Purity", tone: "sand" as const },
  { id: "soc-5", label: "SOCIAL · 4:5", sub: "Customer Shelfie", tone: "cream" as const },
];

export function SocialGallery() {
  return (
    <section className="border-t border-hairline bg-cream py-20 md:py-24">
      <div className="mx-auto max-w-[1360px] px-5 md:px-10">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-[0.24em] text-brand-deep">
              07 — Community
            </span>
            <h2 className="mt-2 font-serif text-3xl font-normal text-ink md:text-4xl">
              In Your Daily Ritual{" "}
              <span className="font-semibold text-brand-deep">@jasdastores</span>
            </h2>
          </div>

          <a
            href="#"
            className="inline-flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.18em] text-ink underline underline-offset-4 hover:text-brand-deep"
          >
            <Instagram className="h-4 w-4" />
            Follow @jasdastores
          </a>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {socialTiles.map((tile) => (
            <PlaceholderVisual
              key={tile.id}
              label={tile.label}
              sublabel={tile.sub}
              aspect="aspect-[4/5]"
              tone={tile.tone}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
