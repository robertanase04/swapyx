export type WindowShape = "square" | "arch" | "soft";

export interface City {
  name: string;
  timeZone: string;
  shape: WindowShape;
  /** Which of the three daytime skies it gets, so neighbours differ. */
  tone: 0 | 1 | 2;
}

/** In facade order. Suggestions only: people can type any other city. */
export const CITIES = [
  { name: "Lisbon", timeZone: "Europe/Lisbon", shape: "arch", tone: 2 },
  { name: "New York", timeZone: "America/New_York", shape: "square", tone: 0 },
  { name: "Tokyo", timeZone: "Asia/Tokyo", shape: "soft", tone: 1 },
  { name: "Paris", timeZone: "Europe/Paris", shape: "arch", tone: 0 },
  {
    name: "Cape Town",
    timeZone: "Africa/Johannesburg",
    shape: "soft",
    tone: 1,
  },
  { name: "Barcelona", timeZone: "Europe/Madrid", shape: "arch", tone: 2 },
  { name: "Sydney", timeZone: "Australia/Sydney", shape: "square", tone: 0 },
  {
    name: "Mexico City",
    timeZone: "America/Mexico_City",
    shape: "soft",
    tone: 2,
  },
  { name: "Berlin", timeZone: "Europe/Berlin", shape: "square", tone: 1 },
  { name: "Bangkok", timeZone: "Asia/Bangkok", shape: "arch", tone: 2 },
  { name: "Athens", timeZone: "Europe/Athens", shape: "soft", tone: 0 },
  {
    name: "Rio de Janeiro",
    timeZone: "America/Sao_Paulo",
    shape: "square",
    tone: 1,
  },
] as const satisfies readonly City[];

export type CityName = (typeof CITIES)[number]["name"];

export type Phase = "night" | "dawn" | "day" | "dusk";

export function phaseAt(hour: number): Phase {
  if (hour < 6 || hour >= 21) return "night";
  if (hour < 9) return "dawn";
  if (hour < 18) return "day";
  return "dusk";
}

export function localTime(date: Date, timeZone: string) {
  const label = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  return { label, phase: phaseAt(Number(label.slice(0, 2))) };
}
