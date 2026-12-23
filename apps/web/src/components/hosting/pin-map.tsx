"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { LocateFixed } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { useMapLabels } from "@/lib/use-map-labels";
import { actionClass } from "@/components/account/ui";

// The same free tiles as the explore map (see search-map.tsx).
const STYLE = "https://tiles.openfreemap.org/styles/positron";

export type Pin = { latitude: number; longitude: number };

/** A map to put one pin on: tap to place it, drag it to correct it. */
export function PinMap({
  pin,
  center,
  onChange,
  invalid,
}: {
  pin: Pin | null;
  /** Where to look when there is no pin; a new one moves the map. */
  center: Pin;
  onChange: (pin: Pin) => void;
  invalid?: boolean;
}) {
  const t = useTranslations("editor");
  const labels = useMapLabels();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const start = useRef(pin ?? center);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<"mapFailed" | "noPosition" | null>(
    null,
  );

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let cancelled = false;
    let created: MapLibreMap | undefined;
    import("maplibre-gl")
      .then((mod) => {
        // The package is CommonJS: its API is on `default` once bundled.
        const maplibre = ("default" in mod ? mod.default : mod) as typeof mod;
        if (cancelled || !container.current) return;
        const view = new maplibre.Map({
          container: container.current,
          style: STYLE,
          locale: labels,
          center: [start.current.longitude, start.current.latitude],
          zoom: 12,
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
          // One finger scrolls the page, two move the map.
          cooperativeGestures: true,
        });
        view.touchZoomRotate.disableRotation();
        view.addControl(
          new maplibre.NavigationControl({ showCompass: false }),
          "top-right",
        );
        view.on("click", (event) =>
          onChangeRef.current({
            latitude: event.lngLat.lat,
            longitude: event.lngLat.wrap().lng,
          }),
        );
        const element = document.createElement("div");
        element.className = "swapyx-home-pin";
        const handle = new maplibre.Marker({
          element,
          draggable: true,
          anchor: "bottom",
        });
        handle.on("dragend", () => {
          const at = handle.getLngLat().wrap();
          onChangeRef.current({ latitude: at.lat, longitude: at.lng });
        });
        marker.current = handle;
        map.current = view;
        created = view;
        setReady(true);
      })
      .catch(() => setProblem("mapFailed"));
    return () => {
      cancelled = true;
      created?.remove();
      map.current = null;
      marker.current = null;
    };
  }, [labels]);

  // Another town: look there.
  useEffect(() => {
    if (!ready || pin) return;
    map.current?.jumpTo({
      center: [center.longitude, center.latitude],
      zoom: 12,
    });
    // Only when the town changes, not when the pin does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, center.latitude, center.longitude]);

  useEffect(() => {
    if (!ready || !map.current || !marker.current) return;
    if (pin) {
      marker.current
        .setLngLat([pin.longitude, pin.latitude])
        .addTo(map.current);
    } else {
      marker.current.remove();
    }
  }, [ready, pin]);

  function locate() {
    setProblem(null);
    navigator.geolocation?.getCurrentPosition(
      ({ coords }) => {
        onChangeRef.current({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
        map.current?.jumpTo({
          center: [coords.longitude, coords.latitude],
          zoom: 16,
        });
      },
      () => setProblem("noPosition"),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  return (
    <div data-field="pin">
      <div
        className={cn(
          "relative h-80 overflow-hidden rounded-2xl bg-secondary ring-1 ring-border sm:h-96",
          invalid && "ring-2 ring-destructive",
        )}
      >
        <div
          ref={container}
          role="application"
          aria-label={t("mapLabel")}
          className="size-full"
        />
        {!pin && (
          <p className="pointer-events-none absolute top-3 left-3 rounded-full bg-ink px-3.5 py-2 text-sm font-semibold text-white shadow-lift">
            {t("tapMap")}
          </p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={locate} className={actionClass()}>
          <LocateFixed className="size-4" aria-hidden /> {t("thereNow")}
        </button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t(problem ?? (pin ? "dragPin" : "usePosition"))}
        </p>
      </div>
    </div>
  );
}
