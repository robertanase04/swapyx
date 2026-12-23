"use client";

import { HOME_CHECK_PHOTOS, type HomeCheckPhotoKind } from "@swapyx/validation";
import { Camera, Check, LocateFixed } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { actionClass, Panel } from "@/components/account/ui";
import { shrinkPhoto } from "@/lib/shrink-photo";

const LONG_SIDE = 1600;

type Shot = { picture: Blob; preview: string };
type Place = { latitude: number; longitude: number };

/** The code, the two photos with it, and where they were taken. */
export function CheckForm({
  listingId,
  code,
  codeDays,
}: {
  listingId: string;
  code: string;
  codeDays: number;
}) {
  const t = useTranslations("homeCheck");
  const editor = useTranslations("editor");
  const failures = useTranslations("errors");
  const router = useRouter();
  const [shots, setShots] = useState<Partial<Record<HomeCheckPhotoKind, Shot>>>(
    {},
  );
  const [place, setPlace] = useState<Place | "asking" | "failed" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const previews = useRef(new Set<string>());

  useEffect(() => {
    const open = previews.current;
    return () => open.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function choose(kind: HomeCheckPhotoKind, file: File) {
    setError(null);
    try {
      const picture = await shrinkPhoto(file, LONG_SIDE);
      const preview = URL.createObjectURL(picture);
      previews.current.add(preview);
      setShots((now) => ({ ...now, [kind]: { picture, preview } }));
    } catch {
      setError(editor("cantOpen", { file: file.name }));
    }
  }

  function locate() {
    if (!navigator.geolocation) {
      setPlace("failed");
      return;
    }
    setPlace("asking");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        setPlace({ latitude: coords.latitude, longitude: coords.longitude }),
      () => setPlace("failed"),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  async function send() {
    const body = new FormData();
    for (const kind of HOME_CHECK_PHOTOS) {
      const shot = shots[kind];
      if (!shot) {
        setError(t("needBoth"));
        return;
      }
      body.set(kind, shot.picture, `${kind}.jpg`);
    }
    if (place && typeof place === "object") {
      body.set("latitude", String(place.latitude));
      body.set("longitude", String(place.longitude));
    }
    setSending(true);
    setError(null);
    const response = await fetch(
      `/api/v1/me/listings/${listingId}/home-check`,
      { method: "POST", body },
    ).catch(() => null);
    if (!response?.ok) {
      const answer = await response?.json().catch(() => null);
      setError(answer?.error?.message ?? failures("connection"));
      setSending(false);
      // The code may have run out, or another tab was quicker.
      if (response?.status === 409) router.refresh();
      return;
    }
    // The page now shows that we have the photos, without this form.
    router.refresh();
  }

  const texts = {
    inside: { title: t("inside"), body: t("insideBody") },
    door: { title: t("door"), body: t("doorBody") },
  };
  const located = place !== null && typeof place === "object";

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-ink p-6 text-white sm:p-8">
        <h3 className="text-sm font-semibold text-white/75">
          {t("codeTitle")}
        </h3>
        <p
          translate="no"
          className="mt-1 font-mono text-5xl font-bold tracking-[0.18em] sm:text-6xl"
        >
          {code}
        </p>
        <p className="mt-3 max-w-[46ch] text-white/75">
          {t("codeBody", { days: codeDays })}
        </p>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        {HOME_CHECK_PHOTOS.map((kind) => {
          const shot = shots[kind];
          return (
            <section
              key={kind}
              className="flex flex-col rounded-2xl bg-card p-5 shadow-card"
            >
              <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
                {texts[kind].title}
                {shot && <Check className="size-4 text-success" aria-hidden />}
              </h3>
              <p className="mt-1 flex-1 text-sm text-muted-foreground">
                {texts[kind].body}
              </p>
              {shot && (
                <Image
                  src={shot.preview}
                  alt={texts[kind].title}
                  width={800}
                  height={600}
                  unoptimized
                  className="mt-4 aspect-[4/3] w-full rounded-xl bg-muted object-cover"
                />
              )}
              <label
                className={actionClass(
                  shot ? "outline" : "primary",
                  "mt-4 h-11 cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                )}
              >
                <Camera className="size-4" aria-hidden />
                {t(shot ? "retake" : "take")}
                <span className="sr-only">: {texts[kind].title}</span>
                {/* `capture` opens the camera on phones, not old photos. */}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void choose(kind, file);
                  }}
                />
              </label>
            </section>
          );
        })}
      </div>

      <Panel
        title={t("where")}
        description={t("whereBody")}
        action={
          <button
            type="button"
            disabled={located || place === "asking"}
            onClick={locate}
            className={cn(
              actionClass(),
              located && "text-success opacity-100!",
            )}
          >
            {located ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <LocateFixed className="size-4" aria-hidden />
            )}
            {t(located ? "whereDone" : "whereShare")}
          </button>
        }
      >
        <p role="status" className="text-sm text-muted-foreground">
          {place === "failed" && t("whereFailed")}
        </p>
      </Panel>

      <div>
        <button
          type="button"
          disabled={sending}
          onClick={() => void send()}
          className={actionClass("primary", "h-12 px-6 text-base")}
        >
          {t(sending ? "sending" : "send")}
        </button>
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
