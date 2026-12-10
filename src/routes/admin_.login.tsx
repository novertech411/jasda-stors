import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { z } from "zod";

import jasdaLogo from "@/assets/jasda-logo.webp";
import { Spinner } from "@/components/admin/States";
import { getAdminMe } from "@/lib/admin/orders";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/admin_/login")({
  ssr: false,
  validateSearch: z.object({ reason: z.string().optional().catch(undefined) }),
  head: () => ({
    meta: [{ title: "Admin sign in — JASDA Stores" }, { name: "robots", content: "noindex" }],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { reason } = Route.useSearch();
  const [error, setError] = useState<string | null>(reason ?? null);
  const [busy, setBusy] = useState<false | "signing-in" | "checking">(false);

  // The admin area can send us back here with a reason (e.g. expired session).
  useEffect(() => {
    if (reason) setError(reason);
  }, [reason]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy("signing-in");
    setError(null);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: String(fd.get("email") ?? "").trim(),
        password: String(fd.get("password") ?? ""),
      });
      if (err) {
        setError(
          err.message === "Invalid login credentials"
            ? "Wrong email or password."
            : /fetch|network/i.test(err.message)
              ? "Can't reach the server. Check your internet connection and try again."
              : err.message,
        );
        return;
      }

      // Signed in — now confirm this account actually has admin access before entering.
      setBusy("checking");
      try {
        await getAdminMe();
      } catch (e) {
        await supabase.auth.signOut();
        const message = e instanceof Error ? e.message : "";
        setError(
          /admin access/i.test(message)
            ? "Your password is correct, but this account hasn't been given admin access yet. The store owner needs to run: npm run admin:grant -- <your email> owner"
            : message || "Couldn't check your access. Please try again.",
        );
        return;
      }
      navigate({ to: "/admin" });
    } catch {
      setError("Can't reach the server. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-espresso px-4">
      <div className="w-full max-w-sm bg-background p-8">
        <img src={jasdaLogo} alt="JASDA Stores" className="h-9 w-auto" />
        <h1 className="mt-6 font-display text-3xl uppercase tracking-[0.02em] text-ink">Admin</h1>
        <p className="mt-1 text-[13px] text-subtle">Sign in to manage orders, stock and sales.</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink">
              Email
            </span>
            <input
              name="email"
              type="email"
              autoComplete="username"
              required
              className="mt-2 w-full border border-hairline px-3 py-2.5 text-[14px] focus:border-ink focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink">
              Password
            </span>
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="mt-2 w-full border border-hairline px-3 py-2.5 text-[14px] focus:border-ink focus:outline-none"
            />
          </label>
          {error ? (
            <p
              role="alert"
              className="border border-red-300 bg-red-50 px-3 py-2 text-[13px] leading-relaxed break-words text-red-800"
            >
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={Boolean(busy)}
            className="flex w-full items-center justify-center gap-2 bg-ink py-3.5 text-[11px] font-bold uppercase tracking-[0.22em] text-white transition-colors hover:bg-brand hover:text-ink disabled:opacity-60"
          >
            {busy ? <Spinner /> : <Lock className="h-3.5 w-3.5" />}
            {busy === "signing-in"
              ? "Signing in…"
              : busy === "checking"
                ? "Checking access…"
                : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
