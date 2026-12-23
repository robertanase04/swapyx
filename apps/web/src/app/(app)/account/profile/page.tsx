import { ExternalLink, Lock } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { cn } from "cn";
import { AvatarEditor } from "@/components/account/avatar-editor";
import { EditableRow } from "@/components/account/controls";
import { EmailRow } from "@/components/account/email-row";
import {
  AccountHeading,
  Panel,
  ComingSoon,
  Pill,
  Row,
  actionClass,
} from "@/components/account/ui";
import { datesIn } from "@/lib/dates";
import { savePersonalField, saveProfileField } from "@/modules/account";
import { getProfile, hasPassword } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";
import { photosEnabled } from "@/modules/hosting/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: `${t("profile")} · Swapyx` };
}

export default async function ProfileSettings({
  searchParams,
}: PageProps<"/account/profile">) {
  const member = await requireMember("/account/profile");
  // Back from the link that confirms a new address.
  const { email: moved, error: moveFailed } = await searchParams;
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
        <Link href={`/members/${member.id}`} className={actionClass("outline")}>
          <ExternalLink className="size-4" aria-hidden /> {t("view")}
        </Link>
      </AccountHeading>

      {moved === "changed" && (
        <p
          role="status"
          className={cn(
            "mb-6 rounded-xl px-4 py-3 text-sm",
            moveFailed
              ? "bg-warning-soft text-warning"
              : "bg-success-soft text-success",
          )}
        >
          {moveFailed
            ? t("emailLinkDead")
            : t("emailChanged", { email: member.email })}
        </p>
      )}

      <Panel title={t("public")} description={t("publicHint")}>
        <AvatarEditor member={member} canUpload={photosEnabled()} />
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
        <EmailRow
          email={member.email}
          hasPassword={await hasPassword(member.id)}
        />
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
