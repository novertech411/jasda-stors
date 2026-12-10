import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { PageHeader, Panel, StatusBadge } from "@/components/admin/AdminShell";
import {
  Field,
  fieldClass,
  actionClass,
  secondaryClass,
  Feedback,
} from "@/components/admin/Fields";
import { AdminError, PageSkeleton } from "@/components/admin/States";
import {
  createSalesLink,
  listSalesLinks,
  changeSalesLinkActive,
  changeSalesLinkPin,
} from "@/lib/admin/sales-links";
import { salesPin } from "@/lib/sales-link-input";

export const Route = createFileRoute("/admin/sales-links")({
  loader: async () => {
    const result = await listSalesLinks();
    if (!result.ok) throw new Error(result.message);
    return result.data;
  },
  pendingComponent: PageSkeleton,
  errorComponent: AdminError,
  component: SalesLinks,
});

const stamp = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("en-NG", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Lagos",
      })
    : "—";
const time = (value: string) =>
  new Date(value).toLocaleTimeString("en-NG", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Lagos",
  });

function SalesLinks() {
  const links = Route.useLoaderData();
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pinLink, setPinLink] = useState<string | null>(null);
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await action();
    } catch {
      setError("Could not confirm the change. Refresh before retrying.");
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const pin = String(data.get("pin") ?? "");
    if (!salesPin.safeParse(pin).success || pin !== data.get("confirm")) {
      setError("Enter the same 6-digit PIN in both fields.");
      return;
    }
    if (id && !window.confirm("Change the PIN and end all sessions for this link?")) return;
    void run(async () => {
      if (id) {
        const result = await changeSalesLinkPin({ data: { id, pin } });
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setPinLink(null);
      } else {
        const result = await createSalesLink({
          data: { name: String(data.get("name") ?? "").trim(), pin },
        });
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setUrl(result.data.url);
      }
      form.reset();
      await router.invalidate();
    });
  }
  return (
    <>
      <PageHeader title="Sales links" />
      <div className="grid gap-4">
        <Panel title="Create sales link">
          <form className="grid gap-3 sm:grid-cols-3" onSubmit={(event) => submit(event)}>
            <Field label="Link name">
              <input
                name="name"
                className={fieldClass}
                placeholder="Market stall"
                required
                maxLength={60}
              />
            </Field>
            <PinFields />
            <button disabled={busy} className={actionClass + " w-fit"}>
              Create link
            </button>
          </form>
        </Panel>
        {url && (
          <Panel title="Copy your sales link" className="grid gap-3">
            <input
              className={fieldClass}
              aria-label="Secret sales link"
              readOnly
              value={url}
              onFocus={(event) => event.target.select()}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secondaryClass}
                onClick={() => {
                  void navigator.clipboard
                    .writeText(url)
                    .then(() => setFeedback("Link copied."))
                    .catch(() => setError("Select and copy the link above."));
                }}
              >
                Copy link
              </button>
              <a
                className={secondaryClass}
                href={`https://wa.me/?text=${encodeURIComponent(url)}`}
                target="_blank"
                rel="noreferrer"
              >
                Send to my WhatsApp
              </a>
              <button type="button" className={secondaryClass} onClick={() => setUrl("")}>
                Done
              </button>
            </div>
            <p className="text-sm text-subtle">
              Open this on your phone and tap Share → Add to Home Screen. We can't show this link
              again. If it's lost, create a new one and disable the old one.
            </p>
          </Panel>
        )}
        <Feedback error={error} message={feedback} />
        {!links.length && <Panel>No sales links yet.</Panel>}
        {links.map((link) => {
          const locked =
            link.is_active && link.locked_until && Date.parse(link.locked_until) > Date.now();
          return (
            <Panel key={link.id} className="grid gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="break-words">{link.name}</strong>
                <StatusBadge
                  value={link.is_active && !locked ? "delivered" : "pending"}
                  label={
                    !link.is_active
                      ? "Disabled"
                      : locked
                        ? "Locked until " + time(link.locked_until!)
                        : "Active"
                  }
                />
              </div>
              <p className="text-sm text-subtle">
                Created {stamp(link.created_at)} · Last used {stamp(link.last_used_at)} ·{" "}
                {link.salesCount} {link.salesCount === 1 ? "sale" : "sales"}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={secondaryClass}
                  onClick={() => setPinLink(pinLink === link.id ? null : link.id)}
                >
                  Change PIN
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className={secondaryClass}
                  onClick={() => {
                    if (
                      !window.confirm(
                        link.is_active
                          ? "Disable this link and end all its sessions?"
                          : "Enable this sales link?",
                      )
                    )
                      return;
                    void run(async () => {
                      const result = await changeSalesLinkActive({
                        data: { id: link.id, active: !link.is_active },
                      });
                      if (!result.ok) setError(result.message);
                      else await router.invalidate();
                    });
                  }}
                >
                  {link.is_active ? "Disable" : "Enable"}
                </button>
              </div>
              {pinLink === link.id && (
                <form
                  className="grid gap-3 sm:grid-cols-2"
                  onSubmit={(event) => submit(event, link.id)}
                >
                  <PinFields />
                  <button disabled={busy} className={actionClass + " w-fit"}>
                    Save PIN
                  </button>
                </form>
              )}
            </Panel>
          );
        })}
      </div>
    </>
  );
}

function PinFields() {
  return (
    <>
      <Field label="6-digit PIN">
        <input
          className={fieldClass}
          type="password"
          name="pin"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete="new-password"
          required
        />
      </Field>
      <Field label="Confirm PIN">
        <input
          className={fieldClass}
          type="password"
          name="confirm"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete="new-password"
          required
        />
      </Field>
    </>
  );
}
