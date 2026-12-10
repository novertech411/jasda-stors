import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import logo from "@/assets/jasda-logo.webp";
import { Panel } from "@/components/admin/AdminShell";
import { actionClass, secondaryClass, Feedback } from "@/components/admin/Fields";
import { Spinner } from "@/components/admin/States";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import {
  SaleForm,
  type RecordedSale,
  type SaleData,
  type SaleDraft,
} from "@/components/sales/SaleForm";
import { SaleSuccess } from "@/components/sales/SaleSuccess";
import {
  getSellFormData,
  getSellSession,
  lockSell,
  recordSellSale,
  searchSellCustomers,
  unlockSell,
} from "@/lib/sell";
import { salesPin, salesToken } from "@/lib/sales-link-input";

const inactive = "This sales link is not active. Ask the owner for a new one.";

export const Route = createFileRoute("/sell/$token")({
  ssr: false,
  headers: () => ({
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex",
  }),
  head: () => ({
    meta: [
      { title: "Record a sale — JASDA Stores" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Sell,
});

function Sell() {
  const { token } = Route.useParams();
  return <SellPage key={token} token={token} />;
}

function SellPage({ token }: { token: string }) {
  const valid = salesToken.safeParse(token).success;
  const search = useCallback(
    async (q: string) => {
      const result = await searchSellCustomers({ data: { token, q } });
      return result.ok ? result.data : null;
    },
    [token],
  );
  const record = useCallback(
    (input: SaleDraft) =>
      recordSellSale({
        data: {
          token,
          items: input.items.map(({ variantId, quantity }) => ({ variantId, quantity })),
          paymentMethod: input.paymentMethod,
          fulfilment: input.fulfilment,
          customer: input.customer,
          customerId: input.customerId,
          deliveryZoneId: input.deliveryZoneId,
          note: input.note,
        },
      }),
    [token],
  );
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(valid);
  const [invalid, setInvalid] = useState(!valid);
  const [session, setSession] = useState<string | null>(null);
  const [data, setData] = useState<SaleData | null>(null);
  const [success, setSuccess] = useState<{ sale: RecordedSale; phone?: string }>();
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const expire = useCallback(() => {
    setPin("");
    setError("Your session ended. Enter the PIN to continue.");
    setSession(null);
  }, []);
  useEffect(() => {
    if (!valid) return;
    let current = true;
    void (async () => {
      try {
        const session = await getSellSession({ data: { token } });
        if (!current) return;
        if (!session.active) {
          setInvalid(session.invalid);
          return;
        }
        const result = await getSellFormData({ data: token });
        if (current && result.ok) {
          setData(result.data);
          setSession(session.linkName);
        }
      } catch {
        if (current) setError("Could not check this link. Enter your PIN to try again.");
      } finally {
        if (current) setChecking(false);
      }
    })();
    return () => {
      current = false;
    };
  }, [token, valid]);

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !salesPin.safeParse(pin).success) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await unlockSell({ data: { token, pin } });
      if (result.status === "invalid") return setError(inactive);
      if (result.status === "bad_pin") return setError("Wrong PIN. Try again.");
      if (result.status === "locked") {
        const time = result.until
          ? new Date(result.until).toLocaleTimeString("en-NG", {
              timeZone: "Africa/Lagos",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            })
          : "";
        return setError(
          time
            ? `Too many wrong tries. Try again after ${time}.`
            : "Too many wrong tries. Try again in 15 minutes.",
        );
      }
      const form = await getSellFormData({ data: token });
      if (form.ok) {
        setData(form.data);
        setSession(result.linkName);
      } else expire();
    } catch {
      setError("Could not unlock this sales link. Try again.");
    } finally {
      setPin("");
      setBusy(false);
      submitting.current = false;
    }
  }

  async function lock() {
    setSession(null);
    setPin("");
    setError("");
    setChecking(true);
    try {
      await lockSell({ data: token });
    } catch {
      setError("Could not confirm the lock on the server. Try unlocking again.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <main className="min-h-dvh bg-cream px-4 py-6 text-ink">
      <div className="mx-auto max-w-2xl">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
          <img src={logo} alt="JASDA Stores" width={480} height={197} className="h-10 w-auto" />
          {session && (
            <div className="flex flex-wrap items-center gap-2">
              <p className="break-words text-sm">
                Recording as <strong>{session}</strong>
              </p>
              <button type="button" className={secondaryClass} onClick={() => void lock()}>
                Lock
              </button>
            </div>
          )}
        </header>
        {!session && (
          <Panel className="mx-auto max-w-sm">
            <h1 className="font-display text-3xl uppercase">Record a sale</h1>
            {invalid ? (
              <p className="mt-3 text-sm">{inactive}</p>
            ) : checking ? (
              <div className="mt-4">
                <Spinner />
              </div>
            ) : (
              <form onSubmit={unlock} className="mt-4 grid gap-4">
                <p id="sell-pin-label" className="text-sm text-subtle">
                  Enter the 6-digit sales PIN.
                </p>
                <InputOTP
                  aria-labelledby="sell-pin-label"
                  inputMode="numeric"
                  autoComplete="off"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={pin}
                  onChange={setPin}
                  disabled={busy}
                >
                  <InputOTPGroup className="gap-1">
                    {Array.from({ length: 6 }, (_, index) => (
                      <InputOTPSlot
                        key={index}
                        index={index}
                        className="size-10 rounded-none border border-hairline text-lg first:rounded-none last:rounded-none"
                      />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
                <Feedback error={error} />
                <button className={actionClass} disabled={busy || !salesPin.safeParse(pin).success}>
                  {busy && <Spinner />} Unlock
                </button>
              </form>
            )}
          </Panel>
        )}
        {data && !success && (
          <div hidden={!session}>
            <SaleForm
              mode="link"
              data={data}
              enabled={Boolean(session)}
              search={search}
              record={record}
              onRecorded={(sale, phone) => setSuccess({ sale, phone })}
              onExpired={expire}
            />
          </div>
        )}
        {session && success && (
          <SaleSuccess
            {...success}
            onAgain={() => {
              void getSellFormData({ data: token })
                .then((result) => {
                  if (result.ok) {
                    setData(result.data);
                    setSuccess(undefined);
                  } else {
                    setSuccess(undefined);
                    expire();
                  }
                })
                .catch(() => {
                  setSuccess(undefined);
                  expire();
                });
            }}
          />
        )}
      </div>
    </main>
  );
}
