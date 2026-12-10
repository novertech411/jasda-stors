import { createFileRoute, notFound } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import logo from "@/assets/jasda-logo.png";
import { actionClass, secondaryClass, Feedback } from "@/components/admin/Fields";
import { formatNaira } from "@/lib/money";
import { getPublicReceipt, receiptReference } from "@/lib/receipt";
import { receiptDate, receiptWhatsapp } from "@/lib/receipt-display";

export const Route = createFileRoute("/r/$reference")({
  validateSearch: z.object({ save: z.literal(1).optional().catch(undefined) }),
  loader: async ({ params }) => {
    const parsed = receiptReference.safeParse(params.reference);
    if (!parsed.success) throw notFound();
    const receipt = await getPublicReceipt({ data: parsed.data });
    if (!receipt) throw notFound();
    return receipt;
  },
  headers: () => ({
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex",
  }),
  head: () => ({
    meta: [
      { title: "Receipt — JASDA Stores" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  notFoundComponent: () => (
    <main className="min-h-dvh bg-cream p-8 text-center">
      <h1 className="font-display text-3xl uppercase">Receipt not found</h1>
    </main>
  ),
  component: Receipt,
});

function Receipt() {
  const receipt = Route.useLoaderData();
  const { save } = Route.useSearch();
  const card = useRef<HTMLElement>(null);
  const autoSaved = useRef<string | null>(null);
  const capturing = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const filename = `${receipt.orderNumber}-receipt.png`;
  const capture = useCallback(async () => {
    if (!card.current || capturing.current) return;
    capturing.current = true;
    setBusy(true);
    setError("");
    try {
      await document.fonts.ready;
      const { toPng } = await import("html-to-image");
      const png = await toPng(card.current, { pixelRatio: 2, backgroundColor: "#faf8f3" });
      const link = document.createElement("a");
      link.href = png;
      link.download = filename;
      link.click();
      if (navigator.canShare) {
        const image = new File([await (await fetch(png)).blob()], filename, { type: "image/png" });
        setFile(navigator.canShare({ files: [image] }) ? image : null);
      }
    } catch {
      setError("Could not save the image. You can still download the PDF.");
    } finally {
      capturing.current = false;
      setBusy(false);
    }
  }, [filename]);
  useEffect(() => {
    if (!save || autoSaved.current === receipt.reference) return;
    autoSaved.current = receipt.reference;
    void capture();
  }, [capture, receipt.reference, save]);

  return (
    <main className="min-h-dvh bg-cream px-3 py-5 text-ink sm:py-10">
      <div className="mx-auto max-w-xl">
        <article ref={card} className="border border-hairline bg-cream">
          <header className="flex items-center justify-between gap-3 bg-ink px-4 py-5 text-brand sm:px-7">
            <img src={logo} alt="JASDA Stores" width={480} height={197} className="h-12 w-auto" />
            <h1 className="font-display text-3xl uppercase tracking-wide">Receipt</h1>
          </header>
          <div className="px-4 sm:px-7">
            <div className="grid gap-3 py-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <strong className="bg-brand px-3 py-1 text-xs uppercase tracking-wide">Paid</strong>
                <time dateTime={receipt.paidAt} className="text-subtle">
                  {receiptDate(receipt.paidAt)}
                </time>
              </div>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm [&_dd]:break-words [&_dt]:text-subtle">
                <dt>Receipt no.</dt>
                <dd>{receipt.orderNumber}</dd>
                <dt>Paid via</dt>
                <dd>{receipt.method}</dd>
                <dt>Sold to</dt>
                <dd>
                  {receipt.customer}
                  {receipt.phone && <> · {receipt.phone}</>}
                </dd>
                {receipt.address && (
                  <>
                    <dt>Deliver to</dt>
                    <dd>
                      {receipt.address}
                      {receipt.zone && <> ({receipt.zone})</>}
                    </dd>
                  </>
                )}
              </dl>
            </div>
            <table className="w-full table-fixed border-y border-hairline text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-hairline text-subtle">
                  <th scope="col" className="w-[38%] py-3">
                    Item
                  </th>
                  <th scope="col" className="w-[11%] text-center">
                    Qty
                  </th>
                  <th scope="col" className="w-[24%] text-right">
                    Price
                  </th>
                  <th scope="col" className="w-[27%] text-right">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {receipt.items.map((item, index) => (
                  <tr key={index}>
                    <td className="break-words py-2.5 pr-2">
                      {item.product}
                      <span className="block text-subtle">{item.variant}</span>
                    </td>
                    <td className="text-center">{item.quantity}</td>
                    <td className="break-words text-right tabular-nums">
                      {formatNaira(item.price)}
                    </td>
                    <td className="break-words text-right tabular-nums">
                      {formatNaira(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 py-5 text-sm [&_dd]:text-right [&_dd]:tabular-nums">
              <dt>Subtotal</dt>
              <dd>{formatNaira(receipt.subtotal)}</dd>
              <dt>Delivery{receipt.zone && <> ({receipt.zone})</>}</dt>
              <dd>{formatNaira(receipt.delivery)}</dd>
              {receipt.discount > 0 && (
                <>
                  <dt>Discount</dt>
                  <dd>−{formatNaira(receipt.discount)}</dd>
                </>
              )}
              <dt className="border-t border-hairline pt-2 text-base font-bold uppercase">Total</dt>
              <dd className="border-t border-hairline pt-2 text-base font-bold">
                {formatNaira(receipt.total)}
              </dd>
            </dl>
            <footer className="grid gap-1 border-t border-hairline py-5 text-sm text-subtle">
              <p className="font-serif text-2xl font-semibold text-ink">
                Thank you for choosing JASDA.
              </p>
              <p>JASDA Stores · Jos, Plateau State</p>
              <p>WhatsApp +234 817 091 7228</p>
              <p className="break-words">{receipt.host}</p>
            </footer>
          </div>
        </article>
        <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
          <a className={actionClass} href={"/api/receipt/" + encodeURIComponent(receipt.reference)}>
            Download PDF
          </a>
          <button
            type="button"
            className={secondaryClass}
            disabled={busy}
            onClick={() => void capture()}
          >
            {busy ? "Saving image…" : "Save as image"}
          </button>
          {file && (
            <button
              type="button"
              className={secondaryClass}
              onClick={() => {
                void navigator
                  .share({ files: [file], title: receipt.orderNumber })
                  .catch((cause: unknown) => {
                    if (!(cause instanceof DOMException && cause.name === "AbortError"))
                      setError("Could not share the image.");
                  });
              }}
            >
              Share image
            </button>
          )}
          <a
            className={secondaryClass}
            href={receiptWhatsapp(receipt.orderNumber, receipt.url, receipt.phone)}
            target="_blank"
            rel="noreferrer"
          >
            Share on WhatsApp
          </a>
        </div>
        <div className="mt-2">
          <Feedback error={error} />
        </div>
      </div>
    </main>
  );
}
