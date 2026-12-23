"use client";

import { createContext, use } from "react";
import type { Units } from "@/lib/units";

export type Region = {
  units: Units;
  /** Null for visitors and until a member has one: the browser's counts. */
  timeZone: string | null;
};

const RegionContext = createContext<Region>({
  units: "metric",
  timeZone: null,
});

/** The member's units and time zone, for every page under it. */
export function RegionProvider({
  region,
  children,
}: {
  region: Region;
  children: React.ReactNode;
}) {
  return <RegionContext value={region}>{children}</RegionContext>;
}

export const useRegion = () => use(RegionContext);
