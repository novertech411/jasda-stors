import { CONSENT_LABELS, HEARD_ABOUT, INTENDED_USE } from "@/lib/customer-insights";

const caption = "text-[11px] font-bold uppercase tracking-[0.22em] text-ink";
const selectClass =
  "mt-1.5 w-full min-w-0 border border-hairline bg-background px-3 py-2 text-sm text-ink";

export function CustomerInsights({
  canConsent = true,
  showConsent = true,
  inAdmin = false,
}: {
  canConsent?: boolean;
  showConsent?: boolean;
  inAdmin?: boolean;
}) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0">
          <span className={caption}>How did you hear about JASDA?</span>
          <select name="heardAbout" className={selectClass} defaultValue="">
            <option value="">Choose (optional)</option>
            {HEARD_ABOUT.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0">
          <span className={caption}>What will you mainly use it for?</span>
          <select name="intendedUse" className={selectClass} defaultValue="">
            <option value="">Choose (optional)</option>
            {INTENDED_USE.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="min-w-0">
        <legend className={caption}>Is this your first purchase from JASDA?</legend>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" name="firstPurchase" value="yes" className="accent-brand-deep" />
            Yes, this is my first purchase
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="firstPurchase" value="no" className="accent-brand-deep" />
            No, I've purchased before
          </label>
        </div>
      </fieldset>
      {showConsent && (
        <fieldset
          key={String(canConsent)}
          disabled={!canConsent}
          aria-label="Contact preferences"
          className="grid gap-2 disabled:opacity-60"
        >
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="consentMarketing"
              className="mt-0.5 shrink-0 accent-brand-deep"
            />
            {CONSENT_LABELS.marketing}
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="consentReplenishment"
              className="mt-0.5 shrink-0 accent-brand-deep"
            />
            {CONSENT_LABELS.replenishment}
          </label>
        </fieldset>
      )}
      {inAdmin && showConsent && (
        <p className="text-xs text-subtle">
          {!canConsent && "Add a phone or email to save consent. "}Only tick a box if the customer
          agreed.
        </p>
      )}
    </div>
  );
}
