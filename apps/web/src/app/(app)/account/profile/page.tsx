import { ExternalLink, Lock } from "lucide-react";
import type { Metadata } from "next";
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
import { formatDate } from "@/lib/format";
import { savePersonalField, saveProfileField } from "@/modules/account";
import { getProfile } from "@/modules/account/server";
import { requireMember } from "@/modules/auth/server";

export const metadata: Metadata = {
  title: "Profile and personal info · Swapyx",
};

export default async function ProfileSettings() {
  const member = await requireMember("/account/profile");
  const { profile, personal } = await getProfile(member.id);
  const address = personal?.address;
  const contact = personal?.emergencyContact;

  return (
    <>
      <AccountHeading
        title="Profile and personal info"
        description="Your public profile helps hosts say yes. Personal info stays private and is only used to keep swaps safe."
      >
        <Link href="/profile" className={actionClass("outline")}>
          <ExternalLink className="size-4" aria-hidden /> View public profile
        </Link>
      </AccountHeading>

      <Panel title="Public profile" description="Shown to every member.">
        <div className="mb-5 flex items-center gap-4">
          <Avatar
            initials={member.initials}
            tone={member.tone}
            className="size-20 text-2xl"
          />
          <div className="text-sm text-muted-foreground">
            <p className="mb-1.5 flex items-center gap-2 font-medium text-foreground">
              Photo <ComingSoon />
            </p>
            Until then, others see your initials.
          </div>
        </div>
        <EditableRow
          label="Display name"
          value={member.name}
          hint="Your first name is enough."
          action={saveProfileField.bind(null, "displayName")}
        />
        <EditableRow
          label="What you do"
          value={profile?.work ?? null}
          action={saveProfileField.bind(null, "work")}
        />
        <EditableRow
          label="About you"
          value={profile?.bio ?? null}
          multiline
          action={saveProfileField.bind(null, "bio")}
        />
        <EditableRow
          label="Languages"
          value={profile?.languages.join(", ") || null}
          hint="Separate them with commas."
          action={saveProfileField.bind(null, "languages")}
        />
        <EditableRow
          label="Places you'd like to go"
          value={profile?.wantsToVisit.join(", ") || null}
          hint="Cities, separated with commas. Members there see you as a match."
          action={saveProfileField.bind(null, "wantsToVisit")}
        />
      </Panel>

      <Panel
        id="private"
        className="mt-6"
        title="Personal info"
        description="Never shown on your profile."
        action={
          <Pill tone="neutral">
            <Lock className="size-3" aria-hidden /> Private
          </Pill>
        }
      >
        <EditableRow
          label="Legal name"
          value={personal?.legalName ?? null}
          hint="As it appears on your ID. Used for verification only."
          action={savePersonalField.bind(null, "legalName")}
        />
        <Row label="Email" value={member.email} action={<ComingSoon />} />
        <EditableRow
          label="Phone number"
          value={personal?.phone ?? null}
          type="tel"
          hint="With the country code, such as +40. A new number has to be confirmed again."
          action={savePersonalField.bind(null, "phone")}
        />
        <EditableRow
          label="Date of birth"
          value={personal?.birthDate ?? null}
          display={personal?.birthDate && formatDate(personal.birthDate)}
          type="date"
          action={savePersonalField.bind(null, "birthDate")}
        />
        <Row
          label="Address"
          value={
            address
              ? [address.line1, address.city, address.country].join(", ")
              : "Not added"
          }
          muted={!address}
          action={<ComingSoon />}
        />
        <Row
          label="Emergency contact"
          value={contact ? `${contact.name}, ${contact.phone}` : "Not added"}
          muted={!contact}
          action={<ComingSoon />}
        />
      </Panel>
    </>
  );
}
