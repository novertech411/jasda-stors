import { cn } from "@/lib/utils";

interface PlaceholderVisualProps {
  label: string;
  sublabel?: string;
  aspect?: string;
  tone?: "cream" | "sand" | "stone" | "espresso" | "gold";
  className?: string;
  children?: React.ReactNode;
}

const toneClasses: Record<NonNullable<PlaceholderVisualProps["tone"]>, string> = {
  cream: "bg-[#F7F4EC] text-[#6E6A63]",
  sand: "bg-[#EFEAE0] text-[#5C574F]",
  stone: "bg-[#E5DFD3] text-[#4D4840]",
  espresso: "bg-[#1C1B19] text-[#A8A298]",
  gold: "bg-[#F6E9C0] text-[#6B5718]",
};

export function PlaceholderVisual({
  label,
  sublabel,
  aspect = "aspect-[4/5]",
  tone = "sand",
  className,
  children,
}: PlaceholderVisualProps) {
  return (
    <div
      className={cn(
        "relative w-full overflow-hidden select-none",
        aspect,
        toneClasses[tone],
        className,
      )}
    >
      <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-end justify-between gap-4">
        <div>
          <span className="block text-[9.5px] font-medium uppercase tracking-[0.22em] opacity-70">
            {label}
          </span>
          {sublabel ? (
            <span className="mt-0.5 block font-serif text-[15px] opacity-85">
              {sublabel}
            </span>
          ) : null}
        </div>
      </div>
      {children}
    </div>
  );
}
