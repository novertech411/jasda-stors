import { useState } from "react";
import { secondaryClass, Feedback } from "./Fields";
export function DownloadCsv({
  load,
}: {
  load: () => Promise<{ filename: string; content: string }>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setBusy(true);
    setError("");
    try {
      const { filename, content } = await load();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      setError("Could not download CSV. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" className={secondaryClass} disabled={busy} onClick={download}>
        {busy ? "Preparing…" : "Download CSV"}
      </button>
      <Feedback error={error} />
    </div>
  );
}
