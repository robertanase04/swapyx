import { listingSearchSchema, searchParamsToObject } from "@swapyx/validation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  databaseConfigured,
  findListings,
  getViewer,
} from "@/modules/search/server";
import { ExploreView } from "./explore-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("explore");
  return { title: `${t("metaTitle")} · Swapyx` };
}

/** The search lives in the URL, so a search can be shared as a link. */
export default async function ExplorePage({
  searchParams,
}: PageProps<"/explore">) {
  const raw = searchParamsToObject(await searchParams);
  // A link with a broken filter still shows homes, without that filter.
  const parsed = listingSearchSchema.safeParse(raw);
  const search = parsed.success ? parsed.data : listingSearchSchema.parse({});
  const initialQuery: Record<string, string> = parsed.success
    ? Object.fromEntries(
        Object.entries(raw)
          .filter(([key]) => key !== "cursor")
          .map(([key, value]) => [
            key,
            Array.isArray(value) ? value.join(",") : value,
          ]),
      )
    : {};

  if (!databaseConfigured()) {
    return (
      <ExploreView
        initialQuery={initialQuery}
        initialPage={null}
        signedIn={false}
      />
    );
  }
  const [page, viewer] = await Promise.all([
    findListings({ ...search, cursor: undefined }),
    getViewer(),
  ]);
  return (
    <ExploreView
      initialQuery={initialQuery}
      initialPage={page}
      signedIn={viewer !== null}
    />
  );
}
