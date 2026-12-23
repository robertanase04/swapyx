"use client";

import { authClient } from "@swapyx/auth/client";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SignOutButton({ className }: { className?: string }) {
  const t = useTranslations("account");
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  return (
    <button
      type="button"
      disabled={state === "busy"}
      onClick={async () => {
        setState("busy");
        const result = await authClient.signOut().catch(() => null);
        if (!result || result.error) return setState("failed");
        router.replace("/explore");
        router.refresh();
      }}
      className={className}
    >
      <LogOut className="size-[18px]" aria-hidden />
      <span aria-live="polite">
        {state === "failed" ? t("signOutFailed") : t("signOut")}
      </span>
    </button>
  );
}
