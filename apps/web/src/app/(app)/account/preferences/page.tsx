import { localeNames, locales } from "@swapyx/i18n";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ChoiceRow, Toggle } from "@/components/account/controls";
import { AccountHeading, Panel } from "@/components/account/ui";
import { saveLocale } from "@/i18n/actions";
import { preferenceOptions, saveChoice, saveSwitch } from "@/modules/account";
import { getPreferences } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("preferences");
  return { title: `${t("metaTitle")} · Swapyx` };
}

function timeZones(current: string) {
  const all = new Set([current, ...Intl.supportedValuesOf("timeZone")]);
  return [...all].sort().map((zone) => ({
    value: zone,
    label: zone.replaceAll("_", " "),
  }));
}

export default async function PreferencesPage() {
  const member = await requireMember("/account/preferences");
  const [preferences, locale, t, tLanguage] = await Promise.all([
    getPreferences(member.id),
    getLocale(),
    getTranslations("preferences"),
    getTranslations("language"),
  ]);

  return (
    <>
      <AccountHeading title={t("title")} description={t("intro")} />

      <Panel>
        <ChoiceRow
          label={tLanguage("label")}
          hint={t("languageHint")}
          value={locale}
          options={locales.map((code) => ({
            value: code,
            label: localeNames[code],
          }))}
          action={saveLocale}
        />
      </Panel>

      <Panel className="mt-6" title={t("region")}>
        <ChoiceRow
          label={t("currency")}
          note={t("notUsedYet")}
          hint={t("currencyHint")}
          value={preferences.currency}
          options={preferenceOptions.currency}
          action={saveChoice.bind(null, "currency")}
        />
        <ChoiceRow
          label={t("timeZone")}
          hint={t("timeZoneHint")}
          value={preferences.timeZone}
          options={timeZones(preferences.timeZone)}
          action={saveChoice.bind(null, "timeZone")}
        />
        <ChoiceRow
          label={t("units")}
          value={preferences.units}
          options={preferenceOptions.units.map(({ value }) => ({
            value,
            label: t(value),
          }))}
          action={saveChoice.bind(null, "units")}
        />
      </Panel>

      <Panel className="mt-6" title={t("rules")} description={t("rulesHint")}>
        <ChoiceRow
          label={t("minStay")}
          hint={t("minStayHint")}
          value={String(preferences.minStayWeeks)}
          options={preferenceOptions.minStayWeeks.map(({ value }) => ({
            value,
            // Homes may also take stays under a week; this leaves it to them.
            label:
              value === "1"
                ? t("eachHome")
                : t("weeks", { count: Number(value) }),
          }))}
          action={saveChoice.bind(null, "minStayWeeks")}
        />
        <div className="flex items-center justify-between gap-4 border-t pt-4">
          <div>
            <p className="font-medium">{t("verifiedOnly")}</p>
            <p className="text-sm text-muted-foreground">
              {t("verifiedOnlyHint")}
            </p>
          </div>
          <Toggle
            hideLabel
            label={t("verifiedOnly")}
            defaultOn={preferences.verifiedOnlyRequests}
            action={saveSwitch.bind(null, "verifiedOnlyRequests")}
          />
        </div>
      </Panel>
    </>
  );
}
