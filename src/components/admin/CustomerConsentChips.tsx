import { StatusBadge } from "./AdminShell";

export function CustomerConsentChips({
  offers,
  reminders,
}: {
  offers: boolean | null;
  reminders: boolean | null;
}) {
  const choices = [
    ["Offers", offers],
    ["Reminders", reminders],
  ] as const;
  return (
    <div className="flex flex-wrap gap-2">
      {choices.map(([label, state]) => (
        <StatusBadge
          key={label}
          value={state === true ? "delivered" : "pending"}
          label={`${label}: ${state === true ? "Agreed" : state === false ? "Stopped" : "No choice"}`}
        />
      ))}
    </div>
  );
}
