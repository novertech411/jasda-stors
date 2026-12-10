import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  ShoppingBag,
  TicketPercent,
  Users,
  X,
} from "lucide-react";

import jasdaLogo from "@/assets/jasda-logo.webp";
import { supabase } from "@/lib/supabase";
import type { Permission } from "@/server/admin-auth";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  ready: boolean;
  perm?: Permission;
}

const NAV: NavItem[] = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, ready: true },
  { to: "/admin/orders", label: "Orders", icon: ShoppingBag, ready: true },
  { to: "/admin/customers", label: "Customers", icon: Users, ready: true, perm: "orders.view" },
  {
    to: "/admin/sales-links",
    label: "Sales links",
    icon: Link2,
    ready: true,
    perm: "saleslinks.manage",
  },
  { to: "/admin/products", label: "Products", icon: Package, ready: true, perm: "orders.view" },
  {
    to: "/admin/sales/new",
    label: "Record a sale",
    icon: ReceiptText,
    ready: true,
    perm: "sales.record",
  },
  {
    to: "/admin/accounting",
    label: "Accounting",
    icon: BarChart3,
    ready: false,
    perm: "accounting.view",
  },
  {
    to: "/admin/coupons",
    label: "Discount codes",
    icon: TicketPercent,
    ready: false,
    perm: "coupons.manage",
  },
];

export function AdminShell({
  email,
  role,
  permissions,
  children,
}: {
  email: string;
  role: string;
  permissions: Permission[];
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/admin/login" });
  }

  const nav = (
    <nav className="flex flex-col gap-0.5" aria-label="Admin">
      {NAV.filter((item) => !item.perm || permissions.includes(item.perm)).map((item) =>
        item.ready ? (
          <Link
            key={item.to}
            to={item.to}
            onClick={() => setOpen(false)}
            activeOptions={{ exact: item.to === "/admin" }}
            className="flex items-center gap-3 px-3 py-2.5 text-[13px] text-white/70 transition-colors hover:bg-white/5 hover:text-white"
            activeProps={{ className: "!bg-white/10 !text-white" }}
          >
            <item.icon className="h-4 w-4" strokeWidth={1.6} />
            {item.label}
          </Link>
        ) : (
          <span
            key={item.to}
            className="flex cursor-not-allowed items-center gap-3 px-3 py-2.5 text-[13px] text-white/30"
            title="Coming next"
          >
            <item.icon className="h-4 w-4" strokeWidth={1.6} />
            {item.label}
            <span className="ml-auto text-[9px] uppercase tracking-[0.18em]">Soon</span>
          </span>
        ),
      )}
    </nav>
  );

  const account = (
    <div className="border-t border-white/10 pt-4">
      <p className="truncate text-[12px] text-white/80">{email}</p>
      <p className="mt-0.5 text-[10px] uppercase tracking-[0.2em] text-brand">{role}</p>
      <button
        type="button"
        onClick={signOut}
        className="mt-3 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-white/60 hover:text-white"
      >
        <LogOut className="h-3.5 w-3.5" /> Sign out
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-cream text-ink antialiased">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col justify-between bg-espresso px-4 py-6 lg:flex">
        <div>
          <Link to="/admin" className="mb-8 block px-3">
            <img src={jasdaLogo} alt="JASDA Stores" className="h-8 w-auto brightness-0 invert" />
            <span className="mt-2 block text-[10px] uppercase tracking-[0.26em] text-white/50">
              Admin
            </span>
          </Link>
          {nav}
        </div>
        <div className="px-3">{account}</div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between bg-espresso px-4 lg:hidden">
        <Link to="/admin" className="flex items-center gap-2">
          <img src={jasdaLogo} alt="JASDA Stores" className="h-6 w-auto brightness-0 invert" />
          <span className="text-[10px] uppercase tracking-[0.26em] text-white/50">Admin</span>
        </Link>
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => setOpen(true)}
          className="text-white"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>
      {open ? (
        <div className="fixed inset-0 z-50 bg-ink/50 lg:hidden" onClick={() => setOpen(false)}>
          <div
            className="flex h-full w-72 flex-col justify-between bg-espresso px-4 py-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="mb-6 flex items-center justify-between px-3">
                <span className="text-[10px] uppercase tracking-[0.26em] text-white/50">
                  JASDA Admin
                </span>
                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setOpen(false)}
                  className="text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {nav}
            </div>
            <div className="px-3">{account}</div>
          </div>
        </div>
      ) : null}

      <main className="lg:pl-60">
        <div className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-10">{children}</div>
      </main>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 md:mb-8 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-3xl break-words uppercase tracking-[0.02em] text-ink md:text-4xl">
          {title}
        </h1>
        {subtitle ? <p className="mt-1 text-[13px] text-subtle">{subtitle}</p> : null}
      </div>
      {actions}
    </div>
  );
}

export function Panel({
  title,
  children,
  className,
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border border-hairline bg-background p-5", className)}>
      {title ? (
        <h2 className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-ink">{title}</h2>
      ) : null}
      {children}
    </section>
  );
}

const STATUS_TONE: Record<string, string> = {
  pending_payment: "bg-sand text-subtle",
  pending: "bg-sand text-subtle",
  paid: "bg-gold-tint text-ink",
  successful: "bg-gold-tint text-ink",
  processing: "bg-gold-tint text-ink",
  ready_for_dispatch: "bg-brand text-ink",
  shipped: "bg-ink text-white",
  delivered: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-red-50 text-red-800",
  refunded: "bg-red-50 text-red-800",
  failed: "bg-red-50 text-red-800",
  abandoned: "bg-sand text-subtle",
};

export function StatusBadge({ value, label }: { value: string; label: string }) {
  return (
    <span
      className={cn(
        "inline-block whitespace-nowrap px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]",
        STATUS_TONE[value] ?? "bg-sand text-ink",
      )}
    >
      {label}
    </span>
  );
}
