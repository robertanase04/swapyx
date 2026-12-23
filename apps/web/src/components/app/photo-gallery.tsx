"use client";

import { ChevronLeft, ChevronRight, Images, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { cn } from "cn";
import type { ListingPhoto } from "@/modules/listings";

/** A home's photos: the best five on the page, all of them full screen. */
export function PhotoGallery({
  photos,
  city,
}: {
  photos: ListingPhoto[];
  city: string;
}) {
  const t = useTranslations("home");
  const [open, setOpen] = useState<number | null>(null);
  const current = open === null ? null : photos[open]!;
  const describe = (index: number) =>
    t("photoAlt", {
      label: photos[index]!.label ?? t("photo", { number: index + 1 }),
      city,
    });
  const step = (by: number) =>
    setOpen((now) =>
      now === null ? now : (now + by + photos.length) % photos.length,
    );
  // One large, then two or four small: other numbers would leave a hole.
  const small = photos.length >= 5 ? 4 : photos.length >= 3 ? 2 : 0;
  const round =
    "flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none";

  return (
    <Dialog.Root
      open={open !== null}
      onOpenChange={(isOpen) => !isOpen && setOpen(null)}
    >
      <div
        className={cn(
          "relative mt-6 grid gap-2 overflow-hidden rounded-2xl sm:h-[440px] sm:grid-rows-2 sm:gap-3 lg:h-[520px]",
          small === 4 && "sm:grid-cols-4",
          small === 2 && "sm:grid-cols-3",
        )}
      >
        {photos.slice(0, 1 + small).map((photo, index) => (
          <button
            key={photo.url}
            type="button"
            onClick={() => setOpen(index)}
            aria-label={t("openPhoto", { photo: describe(index) })}
            className={cn(
              "group overflow-hidden bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
              index === 0 ? "sm:row-span-2" : "hidden sm:block",
              index === 0 && small > 0 && "sm:col-span-2",
            )}
          >
            <Image
              src={index === 0 ? photo.url : photo.thumbnail}
              alt={describe(index)}
              width={photo.width}
              height={photo.height}
              unoptimized
              priority={index === 0}
              className="aspect-[4/3] size-full object-cover transition duration-500 group-hover:scale-[1.02] sm:aspect-auto"
            />
          </button>
        ))}
        {photos.length > 1 && (
          <button
            type="button"
            onClick={() => setOpen(0)}
            className="absolute right-3 bottom-3 inline-flex h-10 items-center gap-2 rounded-full bg-white/95 px-4 text-sm font-semibold text-ink shadow-lift transition hover:bg-white"
          >
            <Images className="size-4" aria-hidden />
            {t("allPhotos", { count: photos.length })}
          </button>
        )}
      </div>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") step(-1);
            if (event.key === "ArrowRight") step(1);
          }}
          className="fixed inset-0 z-50 flex flex-col bg-ink text-white outline-none"
        >
          <div className="flex items-center justify-between p-4">
            <Dialog.Title className="text-sm font-medium" aria-live="polite">
              {current?.label}{" "}
              <span className="text-white/60 tabular-nums">
                {t("photoOf", {
                  number: (open ?? 0) + 1,
                  total: photos.length,
                })}
              </span>
            </Dialog.Title>
            <Dialog.Close aria-label={t("closePhotos")} className={round}>
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="relative min-h-0 flex-1 px-4 pb-6 sm:px-20">
            {current && (
              <Image
                key={current.url}
                src={current.url}
                alt={describe(open!)}
                width={current.width}
                height={current.height}
                unoptimized
                className="size-full object-contain"
              />
            )}
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label={t("previousPhoto")}
                  className={cn(round, "absolute bottom-8 left-4 sm:top-1/2")}
                >
                  <ChevronLeft className="size-6" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label={t("nextPhoto")}
                  className={cn(round, "absolute right-4 bottom-8 sm:top-1/2")}
                >
                  <ChevronRight className="size-6" aria-hidden />
                </button>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
