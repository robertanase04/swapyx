import { describe, expect, it } from "vitest";
import { z } from "zod";
import { MAX_WISHLIST_CITIES, waitlistSignupSchema } from "./waitlist";

const valid = {
  email: "ana@example.com",
  name: "Ana",
  hasHome: true,
  homeLocation: "Cluj-Napoca, Romania",
  cityWishlist: ["Lisbon", "Barcelona"],
  stayLength: "1_to_3_months",
};

function fieldErrors(input: unknown) {
  const result = waitlistSignupSchema.safeParse(input);
  return result.success ? {} : z.flattenError(result.error).fieldErrors;
}

describe("waitlistSignupSchema", () => {
  it("accepts a complete signup", () => {
    expect(waitlistSignupSchema.parse(valid)).toEqual(valid);
  });

  it("normalizes the email so the same address always matches", () => {
    const parsed = waitlistSignupSchema.parse({
      ...valid,
      email: "  Ana@Example.COM ",
    });
    expect(parsed.email).toBe("ana@example.com");
  });

  it("rejects an invalid email", () => {
    expect(fieldErrors({ ...valid, email: "ana@" })).toHaveProperty("email");
  });

  it.each([undefined, null, "", "   "])(
    "requires a location when there is a home (%j)",
    (homeLocation) => {
      expect(fieldErrors({ ...valid, homeLocation })).toHaveProperty(
        "homeLocation",
      );
    },
  );

  it("drops the location when there is no home", () => {
    const parsed = waitlistSignupSchema.parse({ ...valid, hasHome: false });
    expect(parsed.homeLocation).toBeNull();
  });

  it("limits the wishlist to a sensible number of cities", () => {
    const cities = (count: number) =>
      Array.from({ length: count }, (_, index) => `City ${index}`);
    expect(fieldErrors({ ...valid, cityWishlist: [] })).toHaveProperty(
      "cityWishlist",
    );
    expect(
      fieldErrors({ ...valid, cityWishlist: cities(MAX_WISHLIST_CITIES) }),
    ).toEqual({});
    expect(
      fieldErrors({ ...valid, cityWishlist: cities(MAX_WISHLIST_CITIES + 1) }),
    ).toHaveProperty("cityWishlist");
  });

  it("rejects an unknown stay length", () => {
    expect(fieldErrors({ ...valid, stayLength: "forever" })).toHaveProperty(
      "stayLength",
    );
  });

  it("reports every problem at once", () => {
    expect(Object.keys(fieldErrors({ hasHome: true })).sort()).toEqual([
      "cityWishlist",
      "email",
      "homeLocation",
      "name",
      "stayLength",
    ]);
  });
});
