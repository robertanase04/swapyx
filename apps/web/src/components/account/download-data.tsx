"use client";

import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { actionClass } from "./ui";

export function DownloadData() {
  const t = useTranslations("privacy");
  const tErrors = useTranslations("errors");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/me/export", { method: "POST" });
      if (!response.ok) {
        const answer = await response.json().catch(() => null);
        setError(answer?.error?.message ?? tErrors("general"));
      } else {
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = `swapyx-data-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        // The browser has the file by then.
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch {
      setError(tErrors("connection"));
    }
    setBusy(false);
  }

  return (
    <div className="mt-4">
      <button
        type="button"
        disabled={busy}
        onClick={download}
        className={actionClass("outline")}
      >
        <Download className="size-4" aria-hidden />
        {t(busy ? "preparing" : "downloadFile")}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
