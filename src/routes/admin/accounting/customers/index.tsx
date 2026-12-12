import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/admin/AdminShell";
import { CustomerConsentChips } from "@/components/admin/CustomerConsentChips";
import { Field, fieldClass, actionClass, secondaryClass } from "@/components/admin/Fields";
import { AdminError, PageSkeleton } from "@/components/admin/States";
import { customerListInput } from "@/lib/admin/customer-input";
import { DownloadCsv } from "@/components/admin/DownloadCsv";
import { listCustomers, exportCustomers } from "@/lib/admin/customers";
import { customerName } from "@/lib/admin/order-display";
import { HEARD_ABOUT, heardAboutLabel } from "@/lib/customer-insights";
import { formatNaira } from "@/lib/money";

export const Route = createFileRoute("/admin/accounting/customers/")({
  validateSearch: customerListInput,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listCustomers({ data: deps }),
  pendingComponent: PageSkeleton,
  errorComponent: AdminError,
  component: Customers,
});

function Customers() {
  const { customers, total, pageSize } = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const page = search.page ?? 1;
  const showSpend = me.permissions.includes("sales.view");

  return (
    <>
      <PageHeader
        title="Customers"
        actions={<DownloadCsv load={() => exportCustomers({ data: search })} />}
        subtitle={`${total} ${total === 1 ? "customer" : "customers"}`}
      />
      <Panel className="mb-4">
        <form
          key={JSON.stringify({ ...search, page: undefined })}
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const filters = customerListInput.parse({
              sort: form.get("sort"),
              q: String(form.get("q") ?? "").trim() || undefined,
              heardAbout: form.get("heardAbout") || undefined,
              offers: form.has("offers") || undefined,
              reminders: form.has("reminders") || undefined,
              returning: form.has("returning") || undefined,
            });
            void navigate({ search: filters });
          }}
        >
          <div className="grid min-w-0 gap-3 sm:grid-cols-3">
            <Field label="Search name, email or phone">
              <input name="q" maxLength={120} defaultValue={search.q} className={fieldClass} />
            </Field>
            <Field label="How they heard about JASDA">
              <select
                name="heardAbout"
                className={fieldClass}
                defaultValue={search.heardAbout ?? ""}
              >
                <option value="">All sources</option>
                {HEARD_ABOUT.map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Sort by">
              <select className={fieldClass} name="sort" defaultValue={search.sort ?? "last"}>
                <option value="last">Last order</option>
                <option value="spent">Total spent</option>
                <option value="orders">Orders</option>
                <option value="name">Name</option>
              </select>
            </Field>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="offers" defaultChecked={search.offers} />
              Agreed to offers
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="reminders" defaultChecked={search.reminders} />
              Agreed to reminders
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="returning" defaultChecked={search.returning} />
              Returning (2+ orders)
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={actionClass} type="submit">
              Apply filters
            </button>
            <Link to="/admin/accounting/customers" search={{}} className={secondaryClass}>
              Clear
            </Link>
          </div>
        </form>
      </Panel>
      <div className="grid gap-3">
        {!customers.length && <Panel>No customers match these filters.</Panel>}
        {customers.map((customer) => (
          <Panel key={customer.id} className="grid min-w-0 gap-3 md:grid-cols-[1fr_1fr]">
            <div className="min-w-0 text-sm">
              <Link
                to="/admin/accounting/customers/$id"
                params={{ id: customer.id }}
                className="break-words font-semibold underline"
              >
                {customerName(customer.first_name, customer.last_name)}
              </Link>
              {customer.phone && (
                <p className="flex flex-wrap gap-3">
                  <a href={"tel:" + customer.phone}>{customer.phone}</a>
                  {customer.phone_key && (
                    <a
                      className="underline"
                      target="_blank"
                      rel="noreferrer"
                      href={"https://wa.me/" + customer.phone_key}
                    >
                      WhatsApp
                    </a>
                  )}
                </p>
              )}
              {customer.email && <p className="break-words">{customer.email}</p>}
            </div>
            <div className="grid gap-2 text-sm">
              <p>
                {customer.paid_orders} paid {customer.paid_orders === 1 ? "order" : "orders"}
                {showSpend && customer.total_spent_kobo != null && (
                  <> · {formatNaira(customer.total_spent_kobo)} spent</>
                )}
              </p>
              <p className="text-subtle">
                First order{" "}
                {customer.first_order_at
                  ? new Date(customer.first_order_at).toLocaleDateString("en-NG", {
                      timeZone: "Africa/Lagos",
                      dateStyle: "medium",
                    })
                  : "—"}{" "}
                · Last order{" "}
                {customer.last_order_at
                  ? new Date(customer.last_order_at).toLocaleDateString("en-NG", {
                      timeZone: "Africa/Lagos",
                      dateStyle: "medium",
                    })
                  : "—"}
              </p>
              {heardAboutLabel(customer.heard_about) && (
                <p className="text-subtle">
                  Heard about JASDA through {heardAboutLabel(customer.heard_about)}
                </p>
              )}
              <CustomerConsentChips
                offers={customer.marketing_consent}
                reminders={customer.replenishment_consent}
              />
            </div>
          </Panel>
        ))}
      </div>
      {(page > 1 || page * pageSize < total) && (
        <nav aria-label="Customer pages" className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          {page > 1 && (
            <Link
              to="/admin/accounting/customers"
              search={{ ...search, page: page - 1 }}
              className={secondaryClass}
            >
              Previous
            </Link>
          )}
          <span>Page {page}</span>
          {page * pageSize < total && page < 10000 && (
            <Link
              to="/admin/accounting/customers"
              search={{ ...search, page: page + 1 }}
              className={secondaryClass}
            >
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
