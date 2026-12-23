"use client";

import {
  ArrowLeftRight,
  CalendarRange,
  Coins,
  DoorClosed,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  Search,
  SlidersHorizontal,
  Users,
  Wifi,
  X,
} from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "cn";
import { ListingCard } from "@/components/app/listing-card";
import {
  countryName,
  type ListingSummary,
  type MapResult,
  type PlaceSuggestion,
  type SearchPage,
} from "@/modules/search";
import { FiltersPanel, PANEL_KEYS, type Query } from "./filters-panel";
import { SearchMap, type Bounds } from "./search-map";

const WORLD: Bounds = [-180, -75, 180, 80];

/** Quick filters above the results; each is one URL key. */
const QUICK = [
  {
    key: "wantsMyCity",
    value: "1",
    label: "wantsYourCity",
    icon: ArrowLeftRight,
    signedIn: true,
  },
  { key: "wifi", value: "100", label: "wifiFast", icon: Wifi, signedIn: false },
  {
    key: "office",
    value: "1",
    label: "roomWithDoor",
    icon: DoorClosed,
    signedIn: false,
  },
  {
    key: "swap",
    value: "points",
    label: "points",
    icon: Coins,
    signedIn: false,
  },
  {
    key: "swap",
    value: "swap",
    label: "twoWaySwap",
    icon: ArrowLeftRight,
    signedIn: false,
  },
] as const;

const SORTS = [
  { value: "recommended", label: "sortRecommended" },
  { value: "rating", label: "sortRating" },
  { value: "newest", label: "sortNewest" },
  { value: "points_asc", label: "sortPointsAsc" },
  { value: "points_desc", label: "sortPointsDesc" },
  { value: "wifi", label: "sortWifi" },
] as const;

function clean(query: Query): Query {
  return Object.fromEntries(
    Object.entries(query).filter(([, v]) => v !== "" && v !== undefined),
  );
}

function toSearch(query: Query, extra: Query = {}) {
  return new URLSearchParams(clean({ ...query, ...extra })).toString();
}

/** The smallest box around the map result, to bring it into view. */
function boundsOf(result: MapResult): Bounds | null {
  const points: [number, number][] = result.pins.map((p) => [p.lng, p.lat]);
  if (result.kind === "clusters") {
    for (const c of result.clusters) {
      points.push([c.bounds[0], c.bounds[1]], [c.bounds[2], c.bounds[3]]);
    }
  }
  if (!points.length) return null;
  const lngs = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  return [
    Math.min(...lngs),
    Math.min(...lats),
    Math.max(...lngs),
    Math.max(...lats),
  ];
}

const FILTER_COUNT_KEYS = [...PANEL_KEYS];

export function ExploreView({
  initialQuery,
  initialPage,
  signedIn,
}: {
  initialQuery: Query;
  initialPage: SearchPage | null;
  signedIn: boolean;
}) {
  const t = useTranslations("explore");
  const locale = useLocale();
  const format = useFormatter();
  const [query, setQuery] = useState<Query>(initialQuery);
  const [page, setPage] = useState<SearchPage | null>(initialPage);
  const [items, setItems] = useState<ListingSummary[]>(
    initialPage?.items ?? [],
  );
  const [mapResult, setMapResult] = useState<MapResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [mobileMap, setMobileMap] = useState(false);
  const mapBox = useRef<HTMLDivElement>(null);
  const [moveSearch, setMoveSearch] = useState(true);
  const [fit, setFit] = useState<{ key: string; bounds: Bounds | null }>({
    key: "init",
    bounds: null,
  });
  const [where, setWhere] = useState(initialQuery.q ?? "");
  const [places, setPlaces] = useState<PlaceSuggestion[]>([]);
  const [placesOpen, setPlacesOpen] = useState(false);
  const zoom = useRef(2);
  const listAbort = useRef<AbortController | null>(null);
  const mapAbort = useRef<AbortController | null>(null);

  const fetchMap = useCallback(
    async (next: Query, view: Bounds | null, fitAfter: boolean) => {
      mapAbort.current?.abort();
      const controller = new AbortController();
      mapAbort.current = controller;
      const bbox = next.bbox || (view ? view.join(",") : WORLD.join(","));
      try {
        const response = await fetch(
          `/api/v1/listings/map?${toSearch(next, { bbox, zoom: String(Math.round(zoom.current)), cursor: "", sort: "" })}`,
          { signal: controller.signal },
        );
        if (!response.ok) return;
        const { data } = (await response.json()) as { data: MapResult };
        setMapResult(data);
        if (fitAfter) setFit({ key: `${Date.now()}`, bounds: boundsOf(data) });
      } catch {
        // Aborted by a newer search, or offline: the list says so.
      }
    },
    [],
  );

  const run = useCallback(
    async (next: Query, options: { fitMap: boolean; view?: Bounds | null }) => {
      // A late map event after leaving the page must not touch its URL.
      if (window.location.pathname !== "/explore") return;
      const url = `${window.location.pathname}${Object.keys(clean(next)).length ? `?${toSearch(next)}` : ""}`;
      window.history.replaceState(null, "", url);
      listAbort.current?.abort();
      const controller = new AbortController();
      listAbort.current = controller;
      setLoading(true);
      setError(null);
      void fetchMap(next, options.view ?? null, options.fitMap);
      try {
        const response = await fetch(`/api/v1/listings?${toSearch(next)}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          setError(t("searchFailed"));
          return;
        }
        const { data } = (await response.json()) as { data: SearchPage };
        setPage(data);
        setItems(data.items);
      } catch (cause) {
        if ((cause as Error).name !== "AbortError") setError(t("offline"));
      } finally {
        if (listAbort.current === controller) setLoading(false);
      }
    },
    [fetchMap, t],
  );

  const queryRef = useRef(query);
  const update = useCallback(
    (patch: Query, options: { fitMap?: boolean } = {}) => {
      const next = clean({ ...queryRef.current, ...patch, cursor: "" });
      queryRef.current = next;
      setQuery(next);
      void run(next, { fitMap: options.fitMap ?? !("bbox" in patch) });
    },
    [run],
  );
  const reset = () => {
    setWhere("");
    queryRef.current = {};
    setQuery({});
    void run({}, { fitMap: true });
  };

  // First map load: everything the first page came from.
  useEffect(() => {
    void fetchMap(initialQuery, null, true);
  }, [fetchMap, initialQuery]);

  // Place suggestions as the member types (only for 2+ letters that
  // aren't the current search; otherwise the list is hidden).
  const term = where.trim();
  const suggestFor = term.length >= 2 && term !== query.q ? term : null;
  useEffect(() => {
    if (!suggestFor) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/v1/places?q=${encodeURIComponent(suggestFor)}`,
          {
            signal: controller.signal,
          },
        );
        if (response.ok)
          setPlaces(
            ((await response.json()) as { data: PlaceSuggestion[] }).data,
          );
      } catch {
        // Ignore: suggestions are a nicety.
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [suggestFor]);
  const shownPlaces = suggestFor ? places : [];

  const loadMore = async () => {
    if (!page?.nextCursor) return;
    setLoadingMore(true);
    try {
      const response = await fetch(
        `/api/v1/listings?${toSearch(query, { cursor: page.nextCursor })}`,
      );
      if (response.ok) {
        const data = (await response.json()).data as SearchPage;
        setItems((current) => [...current, ...data.items]);
        setPage((current) => ({
          ...data,
          total: current?.total ?? data.total,
        }));
      }
    } finally {
      setLoadingMore(false);
    }
  };

  const onMapMove = useCallback(
    (bounds: Bounds, z: number) => {
      zoom.current = z;
      if (moveSearch) {
        setWhere("");
        update(
          {
            bbox: bounds.join(","),
            q: "",
            near: "",
            sort: query.sort === "distance" ? "" : (query.sort ?? ""),
          },
          { fitMap: false },
        );
      } else {
        void fetchMap({ ...query, bbox: "" }, bounds, false);
      }
    },
    [moveSearch, update, fetchMap, query],
  );

  const onMapView = useCallback(
    (bounds: Bounds, z: number) => {
      zoom.current = z;
      void fetchMap({ ...queryRef.current, bbox: "" }, bounds, false);
    },
    [fetchMap],
  );

  const submitWhere = (place?: PlaceSuggestion) => {
    const q = place
      ? place.kind === "country"
        ? countryName(place.countryCode, locale)
        : place.label
      : where.trim();
    setWhere(q);
    setPlaces([]);
    setPlacesOpen(false);
    update({ q, bbox: "", near: "" }, { fitMap: true });
  };

  const panelCount = FILTER_COUNT_KEYS.filter((key) => query[key]).length;
  const filtered = Object.keys(clean(query)).some((key) => key !== "sort");
  const total = page?.total ?? null;
  const heading = useMemo(() => {
    if (total === null) return t("homesTitle");
    // The search stops counting at 1,000.
    const count = format.number(total) + (total >= 1000 ? "+" : "");
    if (query.q) return t("homesInPlace", { total, count, place: query.q });
    return t(query.bbox ? "homesInArea" : "homes", { total, count });
  }, [t, format, total, query.q, query.bbox]);

  if (!initialPage) {
    return (
      <main className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="text-3xl font-bold">Search needs the database</h1>
        <p className="mt-3 text-muted-foreground">
          Set DATABASE_URL in apps/web/.env.local, then run{" "}
          <code>pnpm db:local</code> and <code>pnpm db:seed</code> for test
          homes.
        </p>
      </main>
    );
  }

  return (
    <main className="w-full">
      {/* Search bar */}
      <section className="mx-auto w-full max-w-[1600px] px-5 pt-6 sm:px-8">
        <p className="text-sm font-semibold text-primary">{t("greeting")}</p>
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            submitWhere();
          }}
          className="mt-2 grid gap-1 rounded-2xl bg-card p-2 shadow-card md:grid-cols-[1.5fr_1.4fr_0.8fr_auto]"
        >
          <div className="relative">
            <label className="flex items-center gap-3 rounded-xl px-4 py-2.5 transition focus-within:bg-secondary hover:bg-secondary/60">
              <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="flex-1">
                <span className="block text-xs font-semibold">
                  {t("where")}
                </span>
                <input
                  value={where}
                  onChange={(event) => {
                    setWhere(event.target.value);
                    setPlacesOpen(true);
                  }}
                  onFocus={() => setPlacesOpen(true)}
                  onBlur={() => setTimeout(() => setPlacesOpen(false), 150)}
                  placeholder={
                    query.bbox ? t("mapArea") : t("wherePlaceholder")
                  }
                  aria-autocomplete="list"
                  className="w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
                />
              </span>
              {(where || query.bbox) && (
                <button
                  type="button"
                  onClick={() => {
                    setWhere("");
                    update({ q: "", bbox: "", near: "" }, { fitMap: true });
                  }}
                  aria-label={t("clearPlace")}
                  className="rounded-full p-1 text-muted-foreground hover:bg-muted"
                >
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </label>
            {placesOpen && shownPlaces.length > 0 && (
              <ul
                role="listbox"
                className="absolute top-full right-0 left-0 z-30 mt-2 overflow-hidden rounded-2xl bg-card py-2 shadow-lift"
              >
                {shownPlaces.map((place) => (
                  <li key={`${place.kind}:${place.label}:${place.countryCode}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={false}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => submitWhere(place)}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-secondary"
                    >
                      <span className="grid size-9 place-items-center rounded-xl bg-secondary">
                        <MapPin className="size-4" aria-hidden />
                      </span>
                      <span className="flex-1">
                        <span className="block font-medium">
                          {place.kind === "country"
                            ? countryName(place.countryCode, locale)
                            : place.label}
                        </span>
                        <span className="block text-sm text-muted-foreground">
                          {place.kind === "city"
                            ? countryName(place.countryCode, locale)
                            : t("country")}{" "}
                          ·{" "}
                          {t("homes", {
                            total: place.homes,
                            count: format.number(place.homes),
                          })}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center gap-3 rounded-xl px-4 py-2.5 md:border-l">
            <CalendarRange
              className="size-5 shrink-0 text-primary"
              aria-hidden
            />
            <span className="grid flex-1 grid-cols-2 gap-2">
              <label>
                <span className="block text-xs font-semibold">
                  {t("checkIn")}
                </span>
                <input
                  type="date"
                  value={query.checkIn ?? ""}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(event) => {
                    const checkIn = event.target.value;
                    const checkOut =
                      query.checkOut && query.checkOut > checkIn
                        ? query.checkOut
                        : checkIn
                          ? new Date(Date.parse(checkIn) + 28 * 86_400_000)
                              .toISOString()
                              .slice(0, 10)
                          : "";
                    update({ checkIn, checkOut });
                  }}
                  className="w-full bg-transparent text-sm outline-none"
                />
              </label>
              <label>
                <span className="block text-xs font-semibold">
                  {t("checkOut")}
                </span>
                <input
                  type="date"
                  value={query.checkOut ?? ""}
                  min={query.checkIn ?? undefined}
                  onChange={(event) =>
                    update({
                      checkOut: event.target.value,
                      checkIn:
                        query.checkIn ||
                        (event.target.value
                          ? new Date().toISOString().slice(0, 10)
                          : ""),
                    })
                  }
                  className="w-full bg-transparent text-sm outline-none"
                />
              </label>
            </span>
          </div>

          <label className="flex items-center gap-3 rounded-xl px-4 py-2.5 md:border-l">
            <Users className="size-5 shrink-0 text-primary" aria-hidden />
            <span className="flex-1">
              <span className="block text-xs font-semibold">{t("guests")}</span>
              <select
                value={query.guests ?? ""}
                onChange={(event) =>
                  update({ guests: event.target.value }, { fitMap: false })
                }
                className="w-full bg-transparent text-base outline-none"
              >
                <option value="">{t("any")}</option>
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <option key={n} value={n}>
                    {t("guestCount", { count: n })}
                  </option>
                ))}
              </select>
            </span>
          </label>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            <Search className="size-5" aria-hidden />
            {t("search")}
          </button>
        </form>

        {/* Quick filters, all filters, sort */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition",
              panelCount
                ? "border-ink bg-ink text-white"
                : "bg-card hover:border-ink/40",
            )}
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            {t("filters")}
            {panelCount ? ` · ${panelCount}` : ""}
          </button>
          {QUICK.filter((chip) => !chip.signedIn || signedIn).map((chip) => {
            const on = query[chip.key] === chip.value;
            const Icon = chip.icon;
            return (
              <button
                key={`${chip.key}:${chip.value}`}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  update(
                    { [chip.key]: on ? "" : chip.value },
                    { fitMap: false },
                  )
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
                  on
                    ? "border-primary bg-primary-soft text-primary"
                    : "bg-card hover:border-ink/40",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {t(chip.label)}
              </button>
            );
          })}
          {filtered && (
            <button
              type="button"
              onClick={reset}
              className="px-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("clearAll")}
            </button>
          )}
        </div>
      </section>

      {/* Results and map */}
      <section className="mx-auto mt-5 grid w-full max-w-[1600px] gap-6 px-5 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(380px,44%)]">
        <div className={cn(mobileMap && "hidden lg:block")} aria-busy={loading}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
              {heading}
              {loading && (
                <Loader2
                  className="size-5 animate-spin text-muted-foreground"
                  aria-label={t("loading")}
                />
              )}
            </h1>
            <label className="inline-flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">{t("sort")}</span>
              <select
                value={query.sort ?? "recommended"}
                onChange={(event) =>
                  update(
                    {
                      sort:
                        event.target.value === "recommended"
                          ? ""
                          : event.target.value,
                    },
                    { fitMap: false },
                  )
                }
                className="rounded-lg border bg-card px-2 py-1.5 font-medium"
              >
                {SORTS.map((sort) => (
                  <option key={sort.value} value={sort.value}>
                    {t(sort.label)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-accent-soft px-4 py-3 text-sm"
            >
              {error}
            </p>
          )}

          {items.length > 0 ? (
            <>
              <ul
                className={cn(
                  "mt-5 grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3",
                  loading && "opacity-60 transition-opacity",
                )}
              >
                {items.map((listing) => (
                  <li key={listing.id}>
                    <ListingCard
                      listing={listing}
                      active={activeId === listing.id}
                      onHover={setActiveId}
                    />
                  </li>
                ))}
              </ul>
              {page?.nextCursor && (
                <div className="mt-10 text-center">
                  <button
                    type="button"
                    onClick={loadMore}
                    disabled={loadingMore}
                    className="inline-flex items-center gap-2 rounded-full border bg-card px-6 py-3 font-semibold hover:border-ink/40 disabled:opacity-60"
                  >
                    {loadingMore && (
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    )}
                    {t("showMore")}
                  </button>
                </div>
              )}
            </>
          ) : (
            !loading && (
              <div className="mt-8 rounded-2xl border border-dashed bg-card px-6 py-14 text-center">
                <p className="font-display text-xl font-semibold">
                  {t("noneTitle")}
                </p>
                <p className="mx-auto mt-2 max-w-sm text-muted-foreground">
                  {t("noneBody")}
                </p>
                <button
                  type="button"
                  onClick={reset}
                  className="mt-5 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white"
                >
                  {t("clearFilters")}
                </button>
              </div>
            )
          )}
        </div>

        <div
          ref={mapBox}
          className={cn(
            "scroll-mt-20 lg:block",
            mobileMap ? "block" : "hidden",
          )}
        >
          <div className="sticky top-20 h-[calc(100dvh-7rem)] overflow-hidden rounded-2xl bg-secondary shadow-card">
            {/* A new map in a new language: its pins are drawn once. */}
            <SearchMap
              key={locale}
              result={mapResult}
              activeId={activeId}
              onHover={setActiveId}
              onMove={onMapMove}
              onView={onMapView}
              fit={fit}
              className="relative size-full"
            />
            <label className="absolute top-3 left-3 z-10 inline-flex items-center gap-2 rounded-full bg-card px-3.5 py-2 text-sm font-medium shadow-card">
              <input
                type="checkbox"
                checked={moveSearch}
                onChange={(event) => setMoveSearch(event.target.checked)}
                className="size-4 accent-primary"
              />
              {t("moveSearch")}
            </label>
          </div>
        </div>
      </section>

      {/* Mobile: switch between list and map */}
      <button
        type="button"
        onClick={() => {
          const next = !mobileMap;
          setMobileMap(next);
          // On a phone the map sits under the search form: bring it into view.
          if (next)
            requestAnimationFrame(() =>
              mapBox.current?.scrollIntoView({ behavior: "smooth" }),
            );
        }}
        className="fixed bottom-24 left-1/2 z-40 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-lift lg:hidden"
      >
        {mobileMap ? (
          <List className="size-4" aria-hidden />
        ) : (
          <MapIcon className="size-4" aria-hidden />
        )}
        {mobileMap ? t("list") : t("map")}
      </button>

      <FiltersPanel
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        query={query}
        onApply={(patch) => update(patch, { fitMap: false })}
      />
    </main>
  );
}
