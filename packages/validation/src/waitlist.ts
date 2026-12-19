import { z } from "zod";

export const STAY_LENGTHS = [
  "under_2_weeks",
  "2_to_4_weeks",
  "1_to_3_months",
  "over_3_months",
] as const;

export type StayLength = (typeof STAY_LENGTHS)[number];

export const MAX_WISHLIST_CITIES = 10;

const emailSchema = z
  .string({ error: "Enter your email address." })
  .trim()
  .toLowerCase()
  .max(254, "That email address is too long.")
  .pipe(z.email("Enter a valid email address, like ana@example.com."));

const citySchema = z
  .string()
  .trim()
  .min(1)
  .max(80, "Keep each city under 80 characters.");

/** Body of POST /api/v1/waitlist. Shared by the web form and future mobile app. */
export const waitlistSignupSchema = z
  .object({
    email: emailSchema,
    name: z
      .string({ error: "Enter your name." })
      .trim()
      .min(1, "Enter your name.")
      .max(100, "Keep your name under 100 characters."),
    hasHome: z.boolean({
      error: "Choose whether you have a home you could offer.",
    }),
    homeLocation: z
      .string()
      .trim()
      .max(120, "Keep the location under 120 characters.")
      .nullish(),
    cityWishlist: z
      .array(citySchema, { error: "Add at least one city." })
      .min(1, "Add at least one city.")
      .max(MAX_WISHLIST_CITIES, `Add up to ${MAX_WISHLIST_CITIES} cities.`),
    stayLength: z.enum(STAY_LENGTHS, {
      error: "Choose how long you usually stay.",
    }),
  })
  .refine((signup) => !signup.hasHome || Boolean(signup.homeLocation), {
    path: ["homeLocation"],
    message: "Enter the city and country of your home.",
    // Report this alongside other field errors, not only once they are fixed.
    when: ({ value }) =>
      typeof value === "object" &&
      value !== null &&
      "hasHome" in value &&
      value.hasHome === true,
  })
  .transform((signup) => ({
    ...signup,
    homeLocation: signup.hasHome ? (signup.homeLocation ?? null) : null,
  }));

export type WaitlistSignupInput = z.input<typeof waitlistSignupSchema>;
export type WaitlistSignup = z.output<typeof waitlistSignupSchema>;
