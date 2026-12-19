import { Camera, ExternalLink, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EditableRow } from "@/components/account/controls";
import {
  AccountHeading,
  Panel,
  Pill,
  actionClass,
} from "@/components/account/ui";
import { Avatar } from "@/components/app/avatar";
import { account } from "@/modules/account";

export const metadata: Metadata = {
  title: "Profile and personal info · Swapyx",
};

export default function ProfileSettings() {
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
          <div className="relative">
            <Avatar
              initials={account.initials}
              tone={account.tone}
              className="size-20 text-2xl"
            />
            <button
              type="button"
              aria-label="Change photo"
              className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full bg-ink text-white ring-4 ring-card"
            >
              <Camera className="size-4" aria-hidden />
            </button>
          </div>
          <p className="text-sm text-muted-foreground">
            A clear photo of your face gets about twice as many answers.
          </p>
        </div>
        <EditableRow
          label="Display name"
          value={account.displayName}
          hint="Your first name is enough."
        />
        <EditableRow label="What you do" value={account.work} />
        <EditableRow label="About you" value={account.bio} />
        <EditableRow label="Languages" value={account.languages.join(", ")} />
        <EditableRow
          label="Places you'd like to go"
          value={account.wantsToVisit.join(", ")}
          hint="Members in these cities see you as a match."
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
          value={account.private.legalName}
          hint="As it appears on your ID. Used for verification only."
        />
        <EditableRow
          label="Email"
          value={account.private.email}
          type="email"
          hint="We'll send a code to the new address, and ask for your password first."
        />
        <EditableRow
          label="Phone number"
          value={account.private.phone}
          type="tel"
          hint="We'll confirm it with a text message."
        />
        <EditableRow label="Date of birth" value={account.private.birthDate} />
        <EditableRow
          label="Address"
          value={account.private.address}
          hint="Shared with your swap partner only after you both confirm."
        />
        <EditableRow
          label="Emergency contact"
          value={account.private.emergencyContact}
          empty="Add someone we can call if something goes wrong during a stay"
        />
      </Panel>
    </>
  );
}
