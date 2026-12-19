import { STAY_LENGTHS } from "@swapyx/validation";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";

export const stayLength = pgEnum("stay_length", STAY_LENGTHS);

export const waitlistSignups = pgTable(
  "waitlist_signups",
  {
    id: uuid().primaryKey().$defaultFn(uuidv7),
    /** Always lowercase; the unique constraint makes signups idempotent. */
    email: text().notNull().unique(),
    name: text().notNull(),
    hasHome: boolean("has_home").notNull(),
    homeLocation: text("home_location"),
    cityWishlist: text("city_wishlist").array().notNull(),
    stayLength: stayLength("stay_length").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("waitlist_signups_created_at_idx").on(table.createdAt),
    check(
      "waitlist_signups_email_lowercase",
      sql`${table.email} = lower(${table.email})`,
    ),
    check(
      "waitlist_signups_home_location_matches",
      sql`${table.hasHome} = (${table.homeLocation} is not null)`,
    ),
  ],
);
