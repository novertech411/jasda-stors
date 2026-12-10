/** Turn server-side admin errors into a message the UI can show. */
export async function guard<T>(
  fn: () => Promise<T>,
): Promise<{ ok: true; data: T } | { ok: false; message: string; status?: number }> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    const { AdminAuthError } = await import("@/server/admin-auth");
    const { AdminActionError } = await import("@/server/admin-errors");
    if (e instanceof AdminAuthError) {
      const { setResponseStatus } = await import("@tanstack/react-start/server");
      setResponseStatus(e.status);
      return { ok: false, message: e.message, status: e.status };
    }
    if (e instanceof AdminActionError) return { ok: false, message: e.message };
    console.error("[admin]", e);
    return { ok: false, message: "Something went wrong. Please try again." };
  }
}
