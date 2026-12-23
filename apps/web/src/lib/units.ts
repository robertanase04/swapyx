/** Areas and distances in the units a member picked. Homes store m², and
 *  the search measures in km. */
export type Units = "metric" | "imperial";

type Format = {
  number: (
    value: number,
    options?: { style: "unit"; unit: string; maximumFractionDigits: number },
  ) => string;
};

const FEET_PER_METRE = 10.7639;
const MILES_PER_KM = 0.621371;

export const toSquareFeet = (m2: number) => Math.round(m2 * FEET_PER_METRE);
export const toSquareMetres = (ft2: number) => Math.round(ft2 / FEET_PER_METRE);

export const areaUnit = (units: Units) => (units === "imperial" ? "ft²" : "m²");

/** "85 m²" or "915 ft²" */
export function formatArea(m2: number, units: Units, format: Format): string {
  const size = units === "imperial" ? toSquareFeet(m2) : m2;
  return `${format.number(size)} ${areaUnit(units)}`;
}

/** Whole kilometres or miles; `under` when it is less than one. */
export function formatDistance(
  km: number,
  units: Units,
  format: Format,
): { text: string; under: boolean } {
  const imperial = units === "imperial";
  const distance = imperial ? km * MILES_PER_KM : km;
  return {
    text: format.number(Math.max(1, distance), {
      style: "unit",
      unit: imperial ? "mile" : "kilometer",
      maximumFractionDigits: 0,
    }),
    under: distance < 1,
  };
}
