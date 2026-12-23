"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useMapLabels } from "@/lib/use-map-labels";
import { RATING, type MapResult } from "@/modules/search";

/**
 * The map beside the results: MapLibre (open source) with OpenFreeMap
 * tiles, which need no key and have no usage fees. Pins show points per
 * night; when many homes are in view the server sends clusters instead.
 */

const STYLE = "https://tiles.openfreemap.org/styles/positron";

/** 1,234 homes as "1.2K", or as the language writes it. */
const COMPACT = { notation: "compact", maximumFractionDigits: 1 } as const;

export type Bounds = [west: number, south: number, east: number, north: number];

function escape(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}

export function SearchMap({
  result,
  activeId,
  onHover,
  onMove,
  onView,
  fit,
  className,
}: {
  result: MapResult | null;
  activeId: string | null;
  onHover: (id: string | null) => void;
  /** After the member pans or zooms. */
  onMove: (bounds: Bounds, zoom: number) => void;
  /** After the map moved by itself (fitting results): refresh pins only. */
  onView: (bounds: Bounds, zoom: number) => void;
  /** Bring this area into view; a new `key` moves the map again. */
  fit: { key: string; bounds: Bounds | null };
  className?: string;
}) {
  const t = useTranslations();
  const format = useFormatter();
  const labels = useMapLabels();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markers = useRef(
    new Map<string, { marker: Marker; el: HTMLElement }>(),
  );
  const onMoveRef = useRef(onMove);
  const onViewRef = useRef(onView);
  /** Set by a cluster click: the move it starts counts as the member's. */
  const userMove = useRef(false);
  const onHoverRef = useRef(onHover);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onMoveRef.current = onMove;
    onViewRef.current = onView;
    onHoverRef.current = onHover;
  }, [onMove, onView, onHover]);

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let created: MapLibreMap | undefined;
    import("maplibre-gl")
      .then((mod) => {
        // The package is CommonJS: its API is on `default` once bundled.
        const maplibre = ("default" in mod ? mod.default : mod) as typeof mod;
        if (cancelled || !container.current) return;
        const map = new maplibre.Map({
          container: container.current,
          style: STYLE,
          locale: labels,
          center: [10, 30],
          zoom: 1.4,
          minZoom: 1,
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
        });
        map.touchZoomRotate.disableRotation();
        map.addControl(
          new maplibre.NavigationControl({ showCompass: false }),
          "top-right",
        );
        // Markers don't need the style: pins show even if tiles fail.
        setReady(true);
        map.on("error", (event) => {
          // Tiles that don't load leave the pins usable on a blank map.
          if (!map.loaded()) console.warn("map:", event.error?.message);
        });
        // Only moves the member made (drag, scroll, buttons, a cluster
        // click) carry originalEvent; moves made by fitting results don't.
        map.on("moveend", (event) => {
          const b = map.getBounds();
          const bounds = [
            b.getWest(),
            b.getSouth(),
            b.getEast(),
            b.getNorth(),
          ].map((v) => Math.round(v * 1000) / 1000) as Bounds;
          const byMember = Boolean(event.originalEvent) || userMove.current;
          userMove.current = false;
          if (byMember) onMoveRef.current(bounds, map.getZoom());
          else onViewRef.current(bounds, map.getZoom());
        });
        mapRef.current = map;
        created = map;
      })
      .catch(() => setFailed(true));
    const markerMap = markers.current;
    return () => {
      cancelled = true;
      markerMap.clear();
      created?.remove();
      mapRef.current = null;
    };
  }, [labels]);

  // Move to the area the search asks for.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !fit.bounds) return;
    const [w, s, e, n] = fit.bounds;
    map.fitBounds(
      [
        [w, s],
        [e, n],
      ],
      { padding: 48, maxZoom: 13, duration: 600 },
    );
  }, [fit.key, fit.bounds, ready]);

  // Draw pins and clusters.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    let cancelled = false;
    import("maplibre-gl").then((mod) => {
      const maplibre = ("default" in mod ? mod.default : mod) as typeof mod;
      if (cancelled) return;
      const seen = new Set<string>();
      const pins = result?.pins ?? [];
      const clusters = result?.kind === "clusters" ? result.clusters : [];

      for (const pin of pins) {
        const key = `pin:${pin.id}`;
        seen.add(key);
        if (markers.current.has(key)) continue;
        const el = document.createElement("button");
        el.type = "button";
        el.className = "swapyx-pin";
        el.textContent = pin.acceptsPoints
          ? t("listing.pointsShort", { points: pin.pointsPerNight })
          : t("listing.swap");
        el.setAttribute("aria-label", `${pin.title}, ${pin.city}`);
        el.addEventListener("mouseenter", () => onHoverRef.current(pin.id));
        el.addEventListener("mouseleave", () => onHoverRef.current(null));
        const facts = [
          pin.ratingAvg && `★ ${format.number(pin.ratingAvg, RATING)}`,
          pin.acceptsPoints
            ? t("listing.pointsPerNight", { points: pin.pointsPerNight })
            : t("listing.swapOnly"),
          pin.acceptsSwaps && pin.acceptsPoints && t("listing.swapToo"),
        ].filter(Boolean);
        const popup = new maplibre.Popup({
          offset: 18,
          closeButton: false,
          maxWidth: "240px",
        }).setHTML(
          `<a href="/homes/${pin.id}" class="swapyx-popup">
             <strong>${escape(pin.city)}</strong>
             <span>${escape(pin.title)}</span>
             <em>${escape(facts.join(" · "))}</em>
           </a>`,
        );
        const marker = new maplibre.Marker({ element: el })
          .setLngLat([pin.lng, pin.lat])
          .setPopup(popup)
          .addTo(map);
        markers.current.set(key, { marker, el });
      }

      for (const cluster of clusters) {
        const key = `cluster:${cluster.lat}:${cluster.lng}:${cluster.count}`;
        seen.add(key);
        if (markers.current.has(key)) continue;
        const el = document.createElement("button");
        el.type = "button";
        el.className = "swapyx-cluster";
        const size = Math.round(
          34 + Math.min(Math.log10(cluster.count) * 14, 30),
        );
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;
        el.textContent =
          cluster.count >= 1000
            ? format.number(cluster.count, COMPACT)
            : String(cluster.count);
        el.setAttribute(
          "aria-label",
          t("explore.zoomIn", { count: cluster.count }),
        );
        el.addEventListener("click", () => {
          const [w, s, e, n] = cluster.bounds;
          userMove.current = true;
          map.fitBounds(
            [
              [w, s],
              [e, n],
            ],
            {
              padding: 80,
              maxZoom: Math.max(map.getZoom() + 2, 6),
              duration: 500,
            },
          );
        });
        const marker = new maplibre.Marker({ element: el })
          .setLngLat([cluster.lng, cluster.lat])
          .addTo(map);
        markers.current.set(key, { marker, el });
      }

      for (const [key, { marker }] of markers.current) {
        if (!seen.has(key)) {
          marker.remove();
          markers.current.delete(key);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [result, ready, t, format]);

  // Highlight the hovered home's pin.
  useEffect(() => {
    for (const [key, { el }] of markers.current) {
      el.classList.toggle("is-active", key === `pin:${activeId}`);
    }
  }, [activeId, result]);

  return (
    <div className={className}>
      <div ref={container} className="size-full" />
      {failed && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground">
          {t("explore.mapFailed")}
        </p>
      )}
    </div>
  );
}
