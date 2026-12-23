import { ExternalLink, Lock } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { EditableRow } from "@/components/account/controls";
import {
  AccountHeading,
  Panel,
  ComingSoon,
  Pill,
  Row,
  actionClass,
} from "@/components/account/ui";
import { Avatar } from "@/components/app/avatar";
import { datesIn } from "@/lib/dates";
import { savePersonalField, saveProfileField } from "@/modules/account";
import { getProfile } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: `${t("profile")} · Swapyx` };
}

export default async function ProfileSettings() {
  const member = await requireMember("/account/profile");
  const { profile, personal } = await getProfile(member.id);
  const t = await getTranslations("profile");
  const sections = await getTranslations("account");
  const controls = await getTranslations("controls");
  const dates = datesIn(await getLocale());
  const address = personal?.address;
  const contact = personal?.emergencyContact;

  return (
    <>
      <AccountHeading title={sections("profile")} description={t("intro")}>
        <Link href="/profile" className={actionClass("outline")}>
          <ExternalLink className="size-4" aria-hidden /> {t("view")}
        </Link>
      </AccountHeading>

      <Panel title={t("public")} description={t("publicHint")}>
        <div className="mb-5 flex items-center gap-4">
          <Avatar
            initials={member.initials}
            tone={member.tone}
            className="size-20 text-2xl"
          />
          <div className="text-sm text-muted-foreground">
            <p className="mb-1.5 flex items-center gap-2 font-medium text-foreground">
              {t("photo")} <ComingSoon />
            </p>
            {t("initials")}
          </div>
        </div>
        <EditableRow
          label={t("displayName")}
          value={member.name}
          hint={t("displayNameHint")}
          action={saveProfileField.bind(null, "displayName")}
        />
        <EditableRow
          label={t("work")}
          value={profile?.work ?? null}
          action={saveProfileField.bind(null, "work")}
        />
        <EditableRow
          label={t("bio")}
          value={profile?.bio ?? null}
          multiline
          action={saveProfileField.bind(null, "bio")}
        />
        <EditableRow
          label={t("languages")}
          value={profile?.languages.join(", ") || null}
          hint={t("commas")}
          action={saveProfileField.bind(null, "languages")}
        />
        <EditableRow
          label={t("places")}
          value={profile?.wantsToVisit.join(", ") || null}
          hint={t("placesHint")}
          action={saveProfileField.bind(null, "wantsToVisit")}
        />
      </Panel>

      <Panel
        id="private"
        className="mt-6"
        title={t("personal")}
        description={t("personalHint")}
        action={
          <Pill tone="neutral">
            <Lock className="size-3" aria-hidden /> {t("private")}
          </Pill>
        }
      >
        <EditableRow
          label={t("legalName")}
          value={personal?.legalName ?? null}
          hint={t("legalNameHint")}
          action={savePersonalField.bind(null, "legalName")}
        />
        <Row label={t("email")} value={member.email} action={<ComingSoon />} />
        <EditableRow
          label={t("phone")}
          value={personal?.phone ?? null}
          type="tel"
          hint={t("phoneHint")}
          action={savePersonalField.bind(null, "phone")}
        />
        <EditableRow
          label={t("birthDate")}
          value={personal?.birthDate ?? null}
          display={personal?.birthDate && dates.date(personal.birthDate)}
          type="date"
          action={savePersonalField.bind(null, "birthDate")}
        />
        <Row
          label={t("address")}
          value={
            address
              ? [address.line1, address.city, address.country].join(", ")
              : controls("notAdded")
          }
          muted={!address}
          action={<ComingSoon />}
        />
        <Row
          label={t("emergency")}
          value={
            contact ? `${contact.name}, ${contact.phone}` : controls("notAdded")
          }
          muted={!contact}
          action={<ComingSoon />}
        />
      </Panel>
    </>
  );
}
