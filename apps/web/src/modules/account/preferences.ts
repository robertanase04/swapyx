export const preferenceOptions = {
  locale: [
    { value: "en", label: "English" },
    { value: "ro", label: "Română" },
    { value: "es", label: "Español" },
    { value: "pt", label: "Português" },
    { value: "de", label: "Deutsch" },
  ],
  currency: [
    { value: "EUR", label: "EUR, €" },
    { value: "USD", label: "USD, $" },
    { value: "RON", label: "RON, lei" },
    { value: "GBP", label: "GBP, £" },
  ],
  units: [
    { value: "metric", label: "Metric (m², km)" },
    { value: "imperial", label: "Imperial (ft², mi)" },
  ],
  minStayWeeks: [
    { value: "1", label: "1 week" },
    { value: "2", label: "2 weeks" },
    { value: "3", label: "3 weeks" },
    { value: "4", label: "4 weeks" },
    { value: "8", label: "8 weeks" },
  ],
} as const;

export type ChoicePreference = keyof typeof preferenceOptions | "timeZone";
export type SwitchPreference =
  "verifiedOnlyRequests" | "profileInSearchEngines" | "readReceipts";
