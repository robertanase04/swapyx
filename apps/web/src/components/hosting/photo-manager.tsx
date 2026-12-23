"use client";

import type { ActionResult } from "@/lib/action-result";
import { useActionFailed } from "@/lib/use-action-failed";
import { PHOTO_ROOMS, PHOTOS_MAX, PHOTOS_MIN } from "@swapyx/validation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  LoaderCircle,
  Star,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import {
  deletePhoto,
  labelPhoto,
  reorderPhotos,
  type EditorPhoto,
} from "@/modules/hosting";

const LONG_SIDE = 2400;
const AT_ONCE = 3;

/** What went wrong with a photo, in the member's language. */
type Problems = { cantOpen: string; offline: string };

/**
 * Makes a phone photo small enough to send: 12 megapixels become about
 * 1 MB. Browsers that can't open the file (HEIC outside Safari) say so.
 */
async function shrink(file: File, problems: Problems): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(problems.cantOpen);
  }
  const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(problems.offline))),
      "image/jpeg",
      0.86,
    ),
  );
}

async function send(
  listingId: string,
  file: File,
  problems: Problems,
): Promise<EditorPhoto> {
  const body = await shrink(file, problems);
  const response = await fetch(`/api/v1/me/listings/${listingId}/photos`, {
    method: "POST",
    headers: { "Content-Type": body.type },
    body,
  }).catch(() => null);
  const answer = await response?.json().catch(() => null);
  if (!response?.ok)
    throw new Error(answer?.error?.message ?? problems.offline);
  return answer.data as EditorPhoto;
}

type Upload = { key: number; preview: string };

export function PhotoManager({
  listingId,
  initial,
  city,
}: {
  listingId: string;
  initial: EditorPhoto[];
  city: string;
}) {
  const t = useTranslations("editor");
  const rooms = useTranslations("rooms");
  const listing = useTranslations("home");
  const failures = useTranslations("errors");
  const actionFailed = useActionFailed();
  const router = useRouter();
  const [photos, setPhotos] = useState(initial);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [dropping, setDropping] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const nextKey = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const previews = useRef(new Set<string>());
  const room = PHOTOS_MAX - photos.length - uploads.length;

  useEffect(() => {
    const open = previews.current;
    return () => open.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function add(files: File[]) {
    const pictures = files.filter((file) => file.type.startsWith("image/"));
    const chosen = pictures.slice(0, Math.max(0, room));
    setProblems(
      pictures.length > chosen.length
        ? [t("tooManyPhotos", { max: PHOTOS_MAX })]
        : [],
    );
    const queue = chosen.map((file) => {
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      return { file, upload: { key: nextKey.current++, preview } };
    });
    setUploads((now) => [...now, ...queue.map((item) => item.upload)]);

    async function work() {
      for (let item = queue.shift(); item; item = queue.shift()) {
        const { file, upload } = item;
        try {
          const photo = await send(listingId, file, {
            cantOpen: t("cantOpen", { file: file.name }),
            offline: failures("connection"),
          });
          setPhotos((now) => [...now, photo]);
        } catch (error) {
          setProblems((now) => [...now, (error as Error).message]);
        }
        setUploads((now) => now.filter((u) => u.key !== upload.key));
        URL.revokeObjectURL(upload.preview);
        previews.current.delete(upload.preview);
      }
    }
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    // The steps beside the photos count them too.
    router.refresh();
  }

  /** Shows a change at once, and takes it back if it can't be saved. */
  async function apply(next: EditorPhoto[], save: () => Promise<ActionResult>) {
    const before = photos;
    setPhotos(next);
    setProblems([]);
    const result = await save().catch(actionFailed);
    if (result.ok) return;
    setPhotos(before);
    setProblems([result.error]);
  }

  function move(id: string, to: number) {
    const from = photos.findIndex((photo) => photo.id === id);
    if (from < 0 || from === to || to < 0 || to >= photos.length) return;
    const next = [...photos];
    next.splice(to, 0, ...next.splice(from, 1));
    void apply(next, () =>
      reorderPhotos(
        listingId,
        next.map((photo) => photo.id),
      ),
    );
  }

  const shown = new Set(photos.map((photo) => photo.room));
  const iconButton =
    "flex size-9 items-center justify-center rounded-full bg-white/95 text-ink shadow-card transition hover:bg-white focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-40";

  return (
    <div className="space-y-4">
      <div
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDropping(true);
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={(event) => {
          if (!event.dataTransfer.files.length) return;
          event.preventDefault();
          setDropping(false);
          void add([...event.dataTransfer.files]);
        }}
        className={cn(
          "rounded-2xl border-2 border-dashed bg-card px-5 py-10 text-center transition",
          dropping ? "border-primary bg-primary-soft" : "border-input/60",
        )}
      >
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <ImagePlus className="size-7" aria-hidden />
        </span>
        <p className="mt-3 font-display text-xl font-semibold">
          {t(photos.length ? "addMorePhotos" : "addPhotos")}
        </p>
        <p className="mx-auto mt-1 max-w-[46ch] text-sm text-muted-foreground">
          {t("photoTips", { min: PHOTOS_MIN, max: PHOTOS_MAX })}
        </p>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-label={t("choosePhotos")}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            // So choosing the same file again still counts as a change.
            event.target.value = "";
            void add(files);
          }}
        />
        <button
          type="button"
          disabled={room <= 0}
          onClick={() => input.current?.click()}
          className="mt-4 inline-flex h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
        >
          {t("choosePhotos")}
        </button>
        <ul
          aria-label={t("photosWanted")}
          className="mx-auto mt-6 flex max-w-xl flex-wrap justify-center gap-1.5"
        >
          {PHOTO_ROOMS.map((word) => {
            const done = shown.has(word);
            return (
              <li
                key={word}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
                  done
                    ? "bg-success-soft text-success"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                {done && <Check className="size-3.5" aria-hidden />}
                {rooms(word)}
                {done && <span className="sr-only">{t("added")}</span>}
              </li>
            );
          })}
        </ul>
      </div>

      <div aria-live="polite">
        {problems.length > 0 && (
          <ul className="space-y-1 rounded-2xl bg-destructive/5 px-5 py-4 text-sm text-destructive">
            {[...new Set(problems)].map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
      </div>

      {(photos.length > 0 || uploads.length > 0) && (
        <>
          <p className="flex justify-between gap-4 px-1 text-sm text-muted-foreground">
            <span>{t("photoOrder")}</span>
            <span className="shrink-0 tabular-nums">
              {t("photoCount", { count: photos.length, max: PHOTOS_MAX })}
            </span>
          </p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {photos.map((photo, index) => {
              const name = photo.room
                ? rooms(photo.room)
                : listing("photo", { number: index + 1 });
              return (
                <li
                  key={photo.id}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", photo.id);
                    setDragged(photo.id);
                  }}
                  onDragEnd={() => setDragged(null)}
                  onDragOver={(event) => {
                    if (dragged && dragged !== photo.id) event.preventDefault();
                  }}
                  onDrop={(event) => {
                    if (!dragged) return;
                    event.preventDefault();
                    move(dragged, index);
                    setDragged(null);
                  }}
                  className={cn(
                    "group overflow-hidden rounded-2xl bg-card shadow-card transition",
                    index === 0 && "col-span-2 row-span-2 flex flex-col",
                    dragged === photo.id && "opacity-40",
                    dragged && dragged !== photo.id && "hover:ring-3",
                  )}
                >
                  <div className="relative min-h-0 flex-1 cursor-grab active:cursor-grabbing">
                    <Image
                      src={photo.url}
                      alt={listing("photoAlt", { label: name, city })}
                      width={900}
                      height={675}
                      unoptimized
                      draggable={false}
                      className={cn(
                        "aspect-[4/3] w-full bg-muted object-cover",
                        index === 0 && "h-full",
                      )}
                    />
                    {index === 0 && (
                      <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-white">
                        <Star
                          className="size-3.5 fill-accent text-accent"
                          aria-hidden
                        />
                        {t("cover")}
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={t("deletePhoto", { photo: name })}
                      onClick={() =>
                        apply(
                          photos.filter((p) => p.id !== photo.id),
                          () => deletePhoto(listingId, photo.id),
                        )
                      }
                      className={cn(iconButton, "absolute top-2 right-2")}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                    <div className="absolute right-2 bottom-2 flex gap-1.5">
                      <button
                        type="button"
                        aria-label={t("earlier", { photo: name })}
                        disabled={index === 0}
                        onClick={() => move(photo.id, index - 1)}
                        className={iconButton}
                      >
                        <ArrowLeft className="size-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={t("later", { photo: name })}
                        disabled={index === photos.length - 1}
                        onClick={() => move(photo.id, index + 1)}
                        className={iconButton}
                      >
                        <ArrowRight className="size-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                  <select
                    aria-label={t("photoShows", { number: index + 1 })}
                    value={photo.room ?? ""}
                    onChange={(event) => {
                      const next = (event.target.value ||
                        null) as EditorPhoto["room"];
                      void apply(
                        photos.map((p) =>
                          p.id === photo.id ? { ...p, room: next } : p,
                        ),
                        () => labelPhoto(listingId, photo.id, next),
                      );
                    }}
                    className={cn(
                      "h-11 w-full shrink-0 cursor-pointer bg-transparent px-3 text-sm font-medium outline-none focus-visible:bg-secondary",
                      !photo.room && "text-muted-foreground",
                    )}
                  >
                    <option value="">{t("whatShows")}</option>
                    {PHOTO_ROOMS.map((word) => (
                      <option key={word} value={word}>
                        {rooms(word)}
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
            {uploads.map((upload) => (
              <li
                key={upload.key}
                className="relative overflow-hidden rounded-2xl bg-card shadow-card"
              >
                <Image
                  src={upload.preview}
                  alt=""
                  width={900}
                  height={675}
                  unoptimized
                  className="aspect-[4/3] w-full object-cover opacity-50"
                />
                <p className="flex h-11 items-center gap-2 px-3 text-sm text-muted-foreground">
                  <LoaderCircle
                    className="size-4 animate-spin text-primary"
                    aria-hidden
                  />
                  {t("uploading")}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
