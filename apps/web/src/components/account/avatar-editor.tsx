"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Avatar } from "@/components/app/avatar";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { actionClass } from "./ui";

/** Sent at this size at most; the server keeps a 512 pixel square. */
const LONG_SIDE = 1200;

export function AvatarEditor({
  member,
  canUpload,
}: {
  member: { photo: string | null; initials: string; tone: string };
  /** False on a server without a place for photos. */
  canUpload: boolean;
}) {
  const t = useTranslations("profile");
  const tEditor = useTranslations("editor");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(file: File | null) {
    setBusy(true);
    setError(null);
    try {
      const body =
        file &&
        (await shrinkPhoto(file, LONG_SIDE).catch(() => {
          throw new Error(tEditor("cantOpen", { file: file.name }));
        }));
      const response = await fetch("/api/v1/me/avatar", {
        method: body ? "POST" : "DELETE",
        ...(body && { headers: { "Content-Type": body.type }, body }),
      }).catch(() => null);
      if (!response?.ok) {
        const answer = await response?.json().catch(() => null);
        throw new Error(answer?.error?.message ?? tErrors("connection"));
      }
      // The header shows it too.
      router.refresh();
    } catch (problem) {
      setError((problem as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="mb-5 flex items-center gap-4">
      <Avatar
        photo={member.photo}
        initials={member.initials}
        tone={member.tone}
        className="size-20 text-2xl"
      />
      <div className="min-w-0 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">{t("photo")}</p>
        <p className="mt-0.5">{t(member.photo ? "photoHint" : "initials")}</p>
        {canUpload && (
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              ref={input}
              type="file"
              accept="image/*"
              className="sr-only"
              tabIndex={-1}
              aria-label={t("choosePhoto")}
              onChange={(event) => {
                const file = event.target.files?.[0];
                // So choosing the same file again still counts as a change.
                event.target.value = "";
                if (file) void send(file);
              }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => input.current?.click()}
              className={actionClass("outline", "text-foreground")}
            >
              {t(member.photo ? "changePhoto" : "choosePhoto")}
            </button>
            {member.photo && (
              <button
                type="button"
                disabled={busy}
                onClick={() => send(null)}
                className={actionClass("ghost")}
              >
                {t("removePhoto")}
              </button>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="mt-2 text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
