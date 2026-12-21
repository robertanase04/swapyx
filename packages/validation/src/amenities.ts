/**
 * Words a listing can carry in listings.amenities. Plain text in the
 * database, so a new word needs no migration; the API accepts only these.
 */
export const AMENITIES = [
  "washing_machine",
  "dryer",
  "dishwasher",
  "air_conditioning",
  "heating",
  "balcony",
  "terrace",
  "garden",
  "pool",
  "parking",
  "ev_charger",
  "elevator",
  "bikes",
  "gym",
  "fireplace",
  "full_kitchen",
  "pets_allowed",
  "kid_friendly",
  "step_free_access",
  "monitor",
  "ergonomic_chair",
  "standing_desk",
  "fiber_internet",
  "backup_internet",
  "sea_view",
  "mountain_view",
] as const;
export type Amenity = (typeof AMENITIES)[number];
