import { Link } from "@tanstack/react-router";
import { Panel } from "./AdminShell";
import { secondaryClass } from "./Fields";
import type { listStockMovements } from "@/lib/admin/inventory";

export function StockHistory({
  history,
  page,
  onPage,
}: {
  history: Awaited<ReturnType<typeof listStockMovements>>;
  page: number;
  onPage: (page: number) => void;
}) {
  const { rows, count } = history;
  return (
    <>
      <div className="grid gap-3">
        {!rows.length && <Panel>No movements found.</Panel>}
        {rows.map((row) => (
          <Panel key={row.id} className="grid gap-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0 break-words">
              <p className="font-semibold">
                {row.variant?.product?.name} · {row.variant?.name}
              </p>
              <p className="capitalize">
                {row.reason.replaceAll("_", " ")} ·{" "}
                <strong>
                  {row.delta > 0 ? "+" : ""}
                  {row.delta}
                </strong>
              </p>
              {row.note && <p className="text-subtle">{row.note}</p>}
              {row.order_id && row.order && (
                <Link className="underline" to="/admin/orders/$id" params={{ id: row.order_id }}>
                  {row.order.order_number}
                </Link>
              )}
            </div>
            <div className="min-w-0 break-words text-subtle">
              <p>
                {new Date(row.created_at).toLocaleString("en-NG", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Africa/Lagos",
                })}
              </p>
              {row.actorEmail && <p>{row.actorEmail}</p>}
            </div>
          </Panel>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
        {page > 1 && (
          <button type="button" className={secondaryClass} onClick={() => onPage(page - 1)}>
            Previous
          </button>
        )}
        <span>
          Page {page} · {count} movements
        </span>
        {count > page * 50 && page < 1000 && (
          <button type="button" className={secondaryClass} onClick={() => onPage(page + 1)}>
            Next
          </button>
        )}
      </div>
    </>
  );
}
