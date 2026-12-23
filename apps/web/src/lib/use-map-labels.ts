import { useTranslations } from "next-intl";
import { useMemo } from "react";

/** The map's own buttons and hints, for MapLibre's `locale` option. */
export function useMapLabels(): Record<string, string> {
  const t = useTranslations("mapControls");
  return useMemo(
    () => ({
      "AttributionControl.ToggleAttribution": t("toggleAttribution"),
      "Map.Title": t("title"),
      "Marker.Title": t("marker"),
      "NavigationControl.ZoomIn": t("zoomIn"),
      "NavigationControl.ZoomOut": t("zoomOut"),
      "Popup.Close": t("closePopup"),
      "CooperativeGesturesHandler.WindowsHelpText": t("scrollWindows"),
      "CooperativeGesturesHandler.MacHelpText": t("scrollMac"),
      "CooperativeGesturesHandler.MobileHelpText": t("twoFingers"),
    }),
    [t],
  );
}
