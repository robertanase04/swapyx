/** What members can pick. The language is apart: see i18n/actions.ts. */
export const preferenceOptions = {
  currency: [
    { value: "EUR", label: "EUR, €" },
    { value: "USD", label: "USD, $" },
    { value: "RON", label: "RON, lei" },
    { value: "GBP", label: "GBP, £" },
  ],
  units: [{ value: "metric" }, { value: "imperial" }],
  minStayWeeks: [
    { value: "1" },
    { value: "2" },
    { value: "3" },
    { value: "4" },
    { value: "8" },
  ],
} as const;

export type ChoicePreference = keyof typeof preferenceOptions | "timeZone";
export type SwitchPreference =
  "verifiedOnlyRequests" | "profileInSearchEngines" | "readReceipts";
