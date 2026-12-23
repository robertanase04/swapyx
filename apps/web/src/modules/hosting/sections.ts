import type { HomeSection, PhotoRoom } from "@swapyx/validation";

/** The parts of the home editor, in the order a new home goes through. */
export const EDITOR_SECTIONS = [
  "about",
  "place",
  "photos",
  "work",
  "comforts",
  "terms",
  "calendar",
] as const satisfies readonly (HomeSection | "photos" | "calendar")[];
export type EditorSection = (typeof EDITOR_SECTIONS)[number];

/** `todo` keeps the home from going public; `optional` only makes it better. */
export type HomeProgress = Record<EditorSection, "done" | "todo" | "optional">;

export type EditorPhoto = { id: string; url: string; room: PhotoRoom | null };

export const editorPath = (listingId: string, section?: EditorSection) =>
  `/homes/${listingId}/edit${section ? `/${section}` : ""}`;

/** The page where the owner has the home verified. */
export const verifyPath = (listingId: string) =>
  `/homes/${listingId}/edit/verify`;

/** Where "Save and continue" goes; after the last section, the overview. */
export function nextPath(listingId: string, section: EditorSection): string {
  return editorPath(
    listingId,
    EDITOR_SECTIONS[EDITOR_SECTIONS.indexOf(section) + 1],
  );
}
