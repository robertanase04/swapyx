import { ArrowLeftRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { HomeCover } from "@/components/brand/home-cover";
import type { CoverScene } from "@/modules/listings";

type Home = { city: string; cover: CoverScene };

/**
 * Your home and theirs, side by side. Cobalt marks yours and coral marks
 * theirs, the same pairing the landing page uses.
 */
export function SwapPair({
  mine,
  theirs,
  size = "md",
  className,
}: {
  mine: Home;
  theirs: Home;
  size?: "sm" | "md";
  className?: string;
}) {
  const t = useTranslations("swaps");
  const label = size === "sm" ? "text-[11px]" : "text-xs";
  return (
    <div className={cn("relative grid grid-cols-2 gap-2", className)}>
      {[
        {
          home: mine,
          ring: "ring-primary",
          tag: t("yours"),
          tagClass: "bg-primary text-white",
        },
        {
          home: theirs,
          ring: "ring-accent",
          tag: t("theirs"),
          tagClass: "bg-accent text-ink",
        },
      ].map(({ home, ring, tag, tagClass }) => (
        <div key={tag} className="relative">
          <div className={cn("overflow-hidden rounded-xl ring-2", ring)}>
            <HomeCover scene={home.cover} className="aspect-[4/3] w-full" />
          </div>
          <span
            className={cn(
              "absolute bottom-2 left-2 rounded-full px-2 py-0.5 font-semibold",
              label,
              tagClass,
            )}
          >
            {tag} · {home.city.split("-")[0]}
          </span>
        </div>
      ))}
      <span className="absolute top-1/2 left-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-card text-ink shadow-lift ring-4 ring-card">
        <ArrowLeftRight className="size-4" aria-hidden />
      </span>
    </div>
  );
}
