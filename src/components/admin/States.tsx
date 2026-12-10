import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { AlertTriangle, RotateCw } from "lucide-react";

import { cn } from "@/lib/utils";

/** Small inline spinner for buttons. Respects reduced motion (falls back to a pulse). */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn(
        "inline-block h-3.5 w-3.5 shrink-0 rounded-full border-2 border-current border-r-transparent",
        "animate-spin motion-reduce:animate-pulse",
        className,
      )}
    />
  );
}

/** Full-screen branded loader used while the admin session is being checked. */
export function AdminBootLoader({ label = "Checking your access…" }: { label?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-espresso text-white">
      <div className="relative h-12 w-12" aria-hidden>
        <span className="absolute inset-0 rounded-full border-2 border-white/10" />
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-brand border-t-transparent motion-reduce:animate-none" />
      </div>
      <p role="status" className="text-[11px] uppercase tracking-[0.24em] text-white/70">
        {label}
      </p>
    </div>
  );
}

function Bar({ className }: { className?: string }) {
  return <div className={cn("animate-pulse bg-sand motion-reduce:animate-none", className)} />;
}

/** Skeleton shown inside the admin layout while a page's data loads. */
export function PageSkeleton({ variant = "list" }: { variant?: "list" | "dashboard" | "detail" }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Bar className="h-9 w-48" />
      <Bar className="mt-2 h-4 w-72 max-w-full" />
      {variant === "dashboard" ? (
        <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="border border-hairline bg-background p-4">
              <Bar className="h-3 w-20" />
              <Bar className="mt-3 h-7 w-28" />
              <Bar className="mt-2 h-3 w-16" />
            </div>
          ))}
        </div>
      ) : null}
      <div
        className={cn(
          "mt-8 grid gap-6",
          variant === "detail" ? "lg:grid-cols-3" : variant === "dashboard" ? "lg:grid-cols-3" : "",
        )}
      >
        <div
          className={cn(
            "border border-hairline bg-background p-5",
            variant !== "list" && "lg:col-span-2",
          )}
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="flex items-center gap-4 border-b border-hairline py-3 last:border-0"
            >
              <Bar className="h-4 w-16" />
              <Bar className="h-4 flex-1" />
              <Bar className="h-4 w-20" />
            </div>
          ))}
        </div>
        {variant !== "list" ? (
          <div className="border border-hairline bg-background p-5">
            <Bar className="h-3 w-24" />
            <Bar className="mt-4 h-4 w-full" />
            <Bar className="mt-2 h-4 w-4/5" />
            <Bar className="mt-2 h-4 w-3/5" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Friendly error for an admin page, with retry. */
export function AdminError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const message = error instanceof Error ? error.message : String(error);
  const isAuth = /sign in|session|admin access|permission/i.test(message);

  return (
    <div className="mx-auto max-w-lg border border-hairline bg-background p-8 text-center">
      <AlertTriangle className="mx-auto h-8 w-8 text-brand-deep" strokeWidth={1.5} />
      <h2 className="mt-4 font-serif text-2xl text-ink">
        {isAuth ? "You can't open this page" : "This page didn't load"}
      </h2>
      <p className="mt-2 text-[13px] leading-relaxed text-subtle">
        {isAuth
          ? message
          : "Check your internet connection and try again. If it keeps happening, the error below will help us fix it."}
      </p>
      {!isAuth ? (
        <p className="mt-3 break-words bg-cream px-3 py-2 text-left font-mono text-[11px] text-subtle">
          {message}
        </p>
      ) : null}
      <button
        type="button"
        onClick={() => {
          reset();
          router.invalidate();
        }}
        className="mt-6 inline-flex items-center gap-2 bg-ink px-6 py-3 text-[11px] font-bold uppercase tracking-[0.2em] text-white hover:bg-brand hover:text-ink"
      >
        <RotateCw className="h-3.5 w-3.5" /> Try again
      </button>
    </div>
  );
}
