import { Link } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/admin/AdminShell";
import { actionClass, secondaryClass } from "@/components/admin/Fields";
import { receiptWhatsapp } from "@/lib/receipt-display";
import type { RecordedSale } from "./SaleForm";

export function SaleSuccess({
  sale,
  phone,
  admin,
  onAgain,
}: {
  sale: RecordedSale;
  phone?: string;
  admin?: boolean;
  onAgain: () => void;
}) {
  const path = "/r/" + encodeURIComponent(sale.reference);
  const url = new URL(path, sale.siteUrl || window.location.origin).href;
  return (
    <>
      <PageHeader title="Sale recorded" subtitle={sale.orderNumber} />
      <Panel className="flex flex-wrap gap-2">
        <Link className={actionClass} to="/r/$reference" params={{ reference: sale.reference }}>
          View receipt
        </Link>
        <a className={secondaryClass} href={"/api/receipt/" + encodeURIComponent(sale.reference)}>
          Download PDF
        </a>
        <Link
          className={secondaryClass}
          to="/r/$reference"
          params={{ reference: sale.reference }}
          search={{ save: 1 }}
        >
          Save as image
        </Link>
        <a
          className={secondaryClass}
          href={receiptWhatsapp(sale.orderNumber, url, phone)}
          target="_blank"
          rel="noreferrer"
        >
          Share on WhatsApp
        </a>
        {admin && (
          <Link className={secondaryClass} to="/admin/orders/$id" params={{ id: sale.orderId }}>
            View order
          </Link>
        )}
        <button type="button" className={secondaryClass} onClick={onAgain}>
          Record another sale
        </button>
      </Panel>
    </>
  );
}
