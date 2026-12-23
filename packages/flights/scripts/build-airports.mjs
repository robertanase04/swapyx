/**
 * Rebuilds src/airports.json: every airport with scheduled passenger
 * flights. Source: OurAirports (public domain). Time zones are those of the
 * nearest town in the web app's own list of towns.
 *
 *   curl -o airports.csv https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv
 *   pnpm --filter @swapyx/flights airports "$PWD/airports.csv"
 */
import { readFileSync, writeFileSync } from "node:fs";

const [source] = process.argv.slice(2);
if (!source) throw new Error("Give the path to airports.csv.");

/** Quoted CSV; a quote inside a field is doubled. */
function parseLine(line) {
  const fields = [];
  for (const [, quoted, plain] of line.matchAll(
    /(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g,
  )) {
    fields.push(quoted === undefined ? plain : quoted.replaceAll('""', '"'));
  }
  return fields;
}

const towns = JSON.parse(
  readFileSync(
    new URL(
      "../../../apps/web/src/modules/hosting/cities.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const townRows = towns.rows.split("\n").map((row) => {
  const [, country, , lat, lng, zone] = row.split("|");
  return { country, lat: Number(lat), lng: Number(lng), zone: Number(zone) };
});

function zoneAt(lat, lng, country) {
  const squeeze = Math.cos((lat * Math.PI) / 180);
  const inCountry = townRows.filter((town) => town.country === country);
  let best = 0;
  let shortest = Infinity;
  for (const town of inCountry.length ? inCountry : townRows) {
    const across = Math.abs(town.lng - lng);
    const distance =
      (town.lat - lat) ** 2 + (Math.min(across, 360 - across) * squeeze) ** 2;
    if (distance < shortest) {
      shortest = distance;
      best = town.zone;
    }
  }
  return towns.timeZones[best];
}

const [header, ...lines] = readFileSync(source, "utf8").trim().split(/\r?\n/);
const columns = parseLine(header);
const SIZES = { large_airport: 3, medium_airport: 2, small_airport: 1 };

const rows = [];
for (const line of lines) {
  const fields = parseLine(line);
  const airport = Object.fromEntries(columns.map((c, i) => [c, fields[i]]));
  const size = SIZES[airport.type];
  if (!size || airport.scheduled_service !== "yes") continue;
  if (!/^[A-Z]{3}$/.test(airport.iata_code)) continue;
  const lat = Number(airport.latitude_deg);
  const lng = Number(airport.longitude_deg);
  rows.push(
    [
      airport.iata_code,
      airport.name
        .replace(/\s*\((?!.*\w{3,}.*\)).*?\)/g, "")
        .replace(/\b(International|Airport)\b/g, "")
        .replace(/[\s|]+/g, " ")
        .replace(/[\s/–-]+$/, "")
        .trim() || airport.name,
      // "Paris (Roissy-en-France, Val-d'Oise)" and "London, Essex"
      airport.municipality.split(/[(,/|]/)[0].trim(),
      airport.iso_country,
      lat.toFixed(4),
      lng.toFixed(4),
      size,
      zoneAt(lat, lng, airport.iso_country),
    ].join("|"),
  );
}
rows.sort();
writeFileSync(
  new URL("../src/airports.json", import.meta.url),
  `${JSON.stringify(
    {
      source:
        "OurAirports (ourairports.com), public domain. Rows: IATA code|name|town|country|latitude|longitude|size 1-3|time zone",
      rows: rows.join("\n"),
    },
    null,
    2,
  )}\n`,
);
console.log(`${rows.length} airports`);
