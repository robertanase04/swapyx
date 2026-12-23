/** The photos of a home check: the code in a room, and at the front door. */
export const HOME_CHECK_PHOTOS = ["inside", "door"] as const;
export type HomeCheckPhotoKind = (typeof HOME_CHECK_PHOTOS)[number];

/** How long a code can be used; an old one may have been passed around. */
export const HOME_CHECK_CODE_DAYS = 7;
