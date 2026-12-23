export * from "./actions";

/** How far from the pin the photos of a home check were sent. */
export function distanceText(metres: number | null): string {
  if (metres === null) return "Location not shared";
  return metres < 1000
    ? `Sent ${metres} m from the pin`
    : `Sent ${(metres / 1000).toLocaleString("en", { maximumFractionDigits: 1 })} km from the pin`;
}
