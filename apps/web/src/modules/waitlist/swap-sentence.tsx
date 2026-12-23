import type { ReactNode } from "react";

const MAX_NAMED = 4;

function listCities(cities: string[]) {
  const parts =
    cities.length > MAX_NAMED
      ? [
          ...cities.slice(0, MAX_NAMED - 1),
          `${cities.length - MAX_NAMED + 1} more`,
        ]
      : cities;
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} or ${parts.at(-1)}`;
}

/** An answer, or a dashed gap while it is missing. */
function Blank({
  children,
  tone,
}: {
  children?: ReactNode;
  tone: "yours" | "theirs";
}) {
  if (!children) {
    return (
      <span className="inline-block w-24 border-b-3 border-dashed border-input">
        <span className="sr-only">not chosen yet</span>
      </span>
    );
  }
  return (
    <span
      className={`rounded-md box-decoration-clone px-1.5 [overflow-wrap:anywhere] ${tone === "yours" ? "bg-primary-soft text-primary" : "bg-accent-soft"}`}
    >
      {children}
    </span>
  );
}

/** The visitor's swap in words, filled in as they answer. */
export function SwapSentence({
  home,
  cities,
  stay,
}: {
  /** null when they have no home to offer. */
  home: string | null;
  cities: string[];
  stay: string | undefined;
}) {
  const stayText = stay && stay[0]!.toLowerCase() + stay.slice(1);
  return (
    <p className="font-display text-2xl leading-[1.45] font-semibold tracking-tight">
      {home === null ? (
        "A stay"
      ) : (
        <>
          My place{" "}
          {home.trim() && (
            <>
              in <Blank tone="yours">{home.trim()}</Blank>{" "}
            </>
          )}
          for one
        </>
      )}{" "}
      in <Blank tone="theirs">{listCities(cities)}</Blank>, for{" "}
      <Blank tone="theirs">{stayText}</Blank>.
    </p>
  );
}
