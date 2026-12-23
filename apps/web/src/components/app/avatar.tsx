import Image from "next/image";
import { cn } from "cn";

/** A member's picture, or their initials while they have none. */
export function Avatar({
  photo,
  initials,
  tone,
  className,
}: {
  photo?: string | null;
  initials: string;
  tone: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full font-display text-sm font-semibold text-white ring-2 ring-card",
        className,
      )}
      style={{ backgroundColor: tone }}
    >
      {photo ? (
        <Image
          src={photo}
          alt=""
          width={512}
          height={512}
          unoptimized
          className="size-full object-cover"
        />
      ) : (
        initials
      )}
    </span>
  );
}
