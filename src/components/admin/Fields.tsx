import type { ReactNode } from "react";

export const fieldClass =
  "min-w-0 w-full border border-hairline bg-background px-3 py-2 text-sm text-ink disabled:bg-sand/40";
export const actionClass =
  "inline-flex min-h-10 items-center justify-center gap-2 bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-brand hover:text-ink disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryClass =
  "inline-flex min-h-10 items-center justify-center border border-hairline px-3 py-2 text-sm font-semibold hover:bg-sand disabled:opacity-50";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 content-start gap-1 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

export function Feedback({ error, message }: { error?: string; message?: string }) {
  if (error)
    return (
      <p role="alert" className="text-sm text-red-800">
        {error}
      </p>
    );
  if (message)
    return (
      <p role="status" className="text-sm text-emerald-900">
        {message}
      </p>
    );
  return null;
}
