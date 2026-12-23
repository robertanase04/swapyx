import { afterEach, describe, expect, it, vi } from "vitest";
import {
  airportByCode,
  cheapestPerDestination,
  fetchTrips,
  nearbyAirports,
  nextMonth,
  sampleTrips,
  searchAirports,
  type Trip,
} from "../src";

const codes = (list: { code: string }[]) => list.map(({ code }) => code);

describe("airports", () => {
  it("finds the ones around a member anywhere in the world", async () => {
    const near = async (lat: number, lng: number) =>
      codes(await nearbyAirports({ lat, lng }));
    expect((await near(46.77, 23.59))[0]).toBe("CLJ");
    expect((await near(44.43, 26.1)).slice(0, 2).sort()).toEqual([
      "BBU",
      "OTP",
    ]);
    expect(await near(40.7, -74)).toEqual(
      expect.arrayContaining(["JFK", "LGA", "EWR"]),
    );
    expect(await near(35.68, 139.7)).toEqual(
      expect.arrayContaining(["HND", "NRT"]),
    );
    expect(await near(-33.87, 151.2)).toContain("SYD");
    // Across the date line: Taveuni, Fiji.
    expect((await near(-16.8, 179.99)).length).toBeGreaterThan(0);
  });

  it("offers none further than 200 km", async () => {
    // The middle of the South Pacific.
    expect(await nearbyAirports({ lat: -48.9, lng: -123.4 })).toEqual([]);
    const all = await nearbyAirports({ lat: 46.77, lng: 23.59 }, 100);
    expect(all.length).toBeGreaterThan(3);
    expect(Math.max(...all.map((a) => a.distanceKm))).toBeLessThanOrEqual(200);
    // Bucharest is over 300 km away.
    expect(codes(all)).not.toContain("OTP");
  });

  it("searches by code, town and name, without accents", async () => {
    expect(codes(await searchAirports("otp"))[0]).toBe("OTP");
    expect(codes(await searchAirports("iași"))).toContain("IAS");
    expect(codes(await searchAirports("heathrow"))).toEqual(["LHR"]);
    expect(codes(await searchAirports("london gat"))).toEqual(["LGW"]);
    expect(await searchAirports("x")).toEqual([]);
  });
});

describe("trips", () => {
  it("counts months over the new year", () => {
    expect(nextMonth("2027-12")).toBe("2028-01");
    expect(nextMonth("2027-01", 5)).toBe("2027-06");
  });

  it("keeps the cheapest, once per pair of dates", async () => {
    const lisbon = (await airportByCode("LIS"))!;
    const trip = (price: number, checkIn: string): Trip => ({
      origin: "OTP",
      destination: lisbon,
      price,
      currency: "EUR",
      checkIn,
      checkOut: "2027-02-20",
      stops: 0,
      url: "https://www.aviasales.com/",
    });
    const kept = cheapestPerDestination(
      [
        trip(90, "2027-02-01"),
        trip(50, "2027-02-01"),
        trip(70, "2027-02-02"),
        trip(80, "2027-02-03"),
      ],
      2,
    );
    expect(kept.map((t) => t.price)).toEqual([50, 70]);
  });

  it("makes example trips that are longer than a night", async () => {
    const trips = await sampleTrips((await airportByCode("CLJ"))!, "2027-02");
    expect(trips.length).toBeGreaterThan(50);
    expect(trips.every((t) => t.checkOut > t.checkIn)).toBe(true);
  });
});

describe("Travelpayouts", () => {
  afterEach(() => vi.unstubAllGlobals());

  const good = {
    origin: "BUH",
    destination: "TYO",
    origin_airport: "OTP",
    destination_airport: "NRT",
    price: 612.4,
    airline: "TK",
    departure_at: "2027-02-03T20:00:00+02:00",
    return_at: "2027-02-20T23:30:00+09:00",
    duration_to: 900,
    transfers: 1,
    return_transfers: 2,
    link: "/search/OTP0302NRT20021?t=abc",
  };

  function answerWith(rows: unknown[], status = 200) {
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
      async () => Response.json({ success: true, data: rows }, { status }),
    );
    vi.stubGlobal("fetch", fetch);
    return fetch;
  }

  it("reads tickets into stays, in the destination's days", async () => {
    const fetch = answerWith([good]);
    const origin = (await airportByCode("OTP"))!;
    const [trip] = await fetchTrips({
      origin,
      month: "2027-02",
      token: "secret",
      marker: "123",
    });
    expect(trip).toMatchObject({
      origin: "OTP",
      price: 613,
      currency: "EUR",
      // 15 hours after 18:00 UTC is the evening of the 4th in Tokyo.
      checkIn: "2027-02-04",
      checkOut: "2027-02-20",
      stops: 2,
      url: "https://www.aviasales.com/search/OTP0302NRT20021?t=abc&marker=123",
    });
    expect(trip!.destination.code).toBe("NRT");
    const asked = fetch.mock.calls.map(([url]) => new URL(url));
    expect(asked.map((url) => url.searchParams.get("return_at"))).toEqual([
      "2027-02",
      "2027-03",
    ]);
    expect(asked[0]!.toString()).not.toContain("secret");
  });

  it("skips broken tickets and links to elsewhere", async () => {
    answerWith([
      { ...good, price: "?" },
      { ...good, destination_airport: "???" },
      { ...good, return_at: good.departure_at },
      { ...good, link: "https://evil.example/x" },
    ]);
    const trips = await fetchTrips({
      origin: (await airportByCode("OTP"))!,
      month: "2027-02",
      token: "t",
    });
    expect(
      trips.every((t) => t.url.startsWith("https://www.aviasales.com/search/")),
    ).toBe(true);
    // Only the last one is a ticket at all, twice: once per month asked.
    expect(trips).toHaveLength(2);
  });

  it("fails loudly when the service does", async () => {
    answerWith([], 429);
    await expect(
      fetchTrips({
        origin: (await airportByCode("OTP"))!,
        month: "2027-02",
        token: "t",
      }),
    ).rejects.toThrow("429");
  });
});
