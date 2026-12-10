import { createFileRoute } from "@tanstack/react-router";
import { siteOrigin } from "@/lib/site-url";

/**
 * GET /api/receipt/:reference  → PDF receipt (paid orders only).
 * The payment reference contains a random part, so it works as an unguessable link.
 */
export const Route = createFileRoute("/api/receipt/$reference")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const reference = params.reference;
        if (!/^[A-Za-z0-9-]{6,80}$/.test(reference))
          return new Response("Not found", { status: 404 });

        const { getReceiptData } = await import("@/server/orders");
        const { buildReceiptPdf } = await import("@/server/receipt");

        const data = await getReceiptData(reference);
        if (!data)
          return new Response("Receipt not available — payment not confirmed.", { status: 404 });

        const verifyUrl = new URL(`/r/${reference}`, siteOrigin(request.url));
        const pdf = await buildReceiptPdf(data, verifyUrl.href);
        const download = new URL(request.url).searchParams.get("download") !== "0";

        return new Response(
          new Blob([pdf as Uint8Array<ArrayBuffer>], { type: "application/pdf" }),
          {
            headers: {
              "Content-Type": "application/pdf",
              "Content-Disposition": `${download ? "attachment" : "inline"}; filename="JASDA-Receipt-${data.order_number}.pdf"`,
              "Cache-Control": "private, no-store",
              "X-Robots-Tag": "noindex",
              "Referrer-Policy": "no-referrer",
            },
          },
        );
      },
    },
  },
});
