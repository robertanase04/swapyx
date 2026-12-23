import { airportByCode, distanceKm, type Airport } from "./airports";
import type { Trip } from "./trips";

/**
 * Invented flights, for test versions without a Travelpayouts account. The
 * page says that they are examples. Never used on the live site.
 */
const DESTINATIONS =
  "LIS OPO FNC BCN VLC TFN BER CPH AMS CDG LYS MXP SPU ATH IST TBS BUD KRK TLL STN EDI MEX MDE EZE JFK YUL CPT RAK DPS CNX NRT ICN MEL OTP CLJ".split(
    " ",
  );

function noise(text: string): number {
  let value = 7;
  for (const letter of text) value = (value * 31 + letter.charCodeAt(0)) >>> 0;
  return (value % 1000) / 1000;
}

export async function sampleTrips(
  origin: Airport,
  month: string,
): Promise<Trip[]> {
  const trips: Trip[] = [];
  for (const code of DESTINATIONS) {
    const destination = await airportByCode(code);
    if (!destination) continue;
    const km = distanceKm(origin, destination);
    if (km < 300) continue;
    for (const [index, nights] of [7, 14, 10, 21, 28].entries()) {
      const luck = noise(`${origin.code}${code}${month}${index}`);
      const checkIn = new Date(`${month}-01T00:00:00Z`);
      checkIn.setUTCDate(1 + Math.floor(luck * 27));
      const checkOut = new Date(checkIn);
      checkOut.setUTCDate(checkOut.getUTCDate() + nights);
      trips.push({
        origin: origin.code,
        destination,
        price: Math.round(18 + km * 0.045 + luck * (20 + km * 0.02)),
        currency: "EUR",
        checkIn: checkIn.toISOString().slice(0, 10),
        checkOut: checkOut.toISOString().slice(0, 10),
        stops: km > 3500 ? 1 : 0,
        url: "https://www.aviasales.com/",
      });
    }
  }
  return trips;
}
