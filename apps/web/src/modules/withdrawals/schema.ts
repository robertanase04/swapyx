import { z } from "zod";

/** Goes back out in our e-mail to an address anyone can type, so a link in
 *  it would let people send theirs through us. */
const noLinks = (text: string) => !/:\/\/|www\.|<|>/i.test(text);

/** The messages are keys of "withdraw" in packages/i18n. */
export const withdrawalSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "nameNeeded")
      .max(100, "nameNeeded")
      .refine(noLinks, "noLinks"),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .pipe(z.email("emailNeeded")),
    /** One of the member's purchases, or their words for another. */
    checkoutId: z.uuid().nullable(),
    details: z
      .string()
      .trim()
      .max(500, "detailsNeeded")
      .refine(noLinks, "noLinks"),
  })
  .refine((input) => input.checkoutId !== null || input.details.length > 0, {
    path: ["details"],
    message: "detailsNeeded",
  });

export type Withdrawal = z.input<typeof withdrawalSchema>;
