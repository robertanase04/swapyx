import type { ReportCategory, ReportMeasure } from "@swapyx/validation";

export { decide, takeBack } from "./actions";

export const measureLabels: Record<ReportMeasure, string> = {
  warning: "Warned",
  home_hidden: "Home hidden",
  account_suspended: "Account suspended",
};

/** What to start from in "Rule or law"; empty where only a person can say. */
export const usualGround: Record<ReportCategory, string> = {
  scam_or_fraud:
    "Community Guidelines, section “Keep it on Swapyx until it's confirmed”",
  fake_listing: "Community Guidelines, section “Be honest”",
  safety_risk: "Community Guidelines, section “Safety first”",
  harassment_or_hate: "Community Guidelines, section “Be respectful”",
  discrimination: "Community Guidelines, section “Be respectful”",
  illegal_content: "",
  intellectual_property: "",
  privacy_violation: "",
  other_rules_breach: "",
};
