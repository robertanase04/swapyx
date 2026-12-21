import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocument,
  type LegalSection,
} from "@/components/legal/legal-document";
import { operator } from "@/modules/legal";

export const metadata: Metadata = {
  title: "Community Guidelines · Swapyx",
  description: "How Swapyx members treat each other and each other's homes.",
};

const sections: LegalSection[] = [
  {
    id: "trust",
    title: "Swapping runs on trust",
    body: (
      <p>
        Every swap means letting someone into your home and living in theirs.
        These guidelines describe what that trust asks of everyone. They are
        part of our <Link href="/legal/terms">Terms of Service</Link>; breaking
        them can lead to the measures described there.
      </p>
    ),
  },
  {
    id: "honest",
    title: "Be honest",
    body: (
      <ul>
        <li>
          Use your real name and a recent photo of yourself. One person, one
          account.
        </li>
        <li>
          Describe your home as it is: real photos, real Wi-Fi speed, the noisy
          street, the fifth floor without a lift. Surprises ruin stays.
        </li>
        <li>
          Keep your calendar up to date so nobody asks for dates you cannot
          give.
        </li>
        <li>
          Write reviews that are fair and about the stay. Never offer or accept
          anything in return for a review.
        </li>
      </ul>
    ),
  },
  {
    id: "respect",
    title: "Be respectful",
    body: (
      <ul>
        <li>
          Everyone is welcome. We do not accept discrimination based on race,
          ethnic origin, nationality, religion, disability, sex, gender
          identity, sexual orientation or age. You may decline a request, but
          never for these reasons.
        </li>
        <li>
          No harassment, threats, insults, unwanted sexual attention or hate
          speech, in messages, reviews or in person.
        </li>
        <li>
          Answer requests, even with a no. Silence leaves people unable to plan.
        </li>
        <li>Respect neighbours: quiet hours, building rules, parking.</li>
      </ul>
    ),
  },
  {
    id: "home",
    title: "Look after the home you stay in",
    body: (
      <ul>
        <li>Follow the house rules. If something is unclear, ask.</li>
        <li>
          Only the people and pets agreed with the host. No subletting, no
          parties, no events.
        </li>
        <li>
          Leave the home as you found it: clean, beds made the way the host
          asked, rubbish out, fridge emptied.
        </li>
        <li>
          If something breaks, tell the host straight away and offer to fix or
          replace it. Accidents happen; hiding them breaks trust.
        </li>
        <li>No smoking indoors unless the host says it is fine.</li>
      </ul>
    ),
  },
  {
    id: "hosting",
    title: "Prepare your home for guests",
    body: (
      <ul>
        <li>
          Clean, with fresh bedding and towels, cleared space in a wardrobe and
          the workspace you advertised.
        </li>
        <li>
          Working smoke detectors, and carbon monoxide detectors where there is
          gas or a fireplace. A first-aid kit and a fire extinguisher if you
          can.
        </li>
        <li>
          A short house guide: Wi-Fi password, how the heating and appliances
          work, rubbish and recycling, emergency numbers, a neighbour or friend
          who can help.
        </li>
        <li>
          Lock away valuables, documents and anything you do not want used.
        </li>
        <li>
          No cameras or microphones inside the home. Any camera outside, such as
          a doorbell, must be shown in your listing.
        </li>
      </ul>
    ),
  },
  {
    id: "platform",
    title: "Keep it on Swapyx until it's confirmed",
    body: (
      <ul>
        <li>
          Talk and agree on Swapyx until the host accepts. Contact details are
          hidden until then to protect you.
        </li>
        <li>
          No money for stays. Someone asking you to pay, send a deposit, use a
          “booking link” or move to WhatsApp before confirming is almost always
          a scam. Report it.
        </li>
        <li>
          Swapyx will never ask for your password, or for payment by bank
          transfer, gift card or crypto.
        </li>
      </ul>
    ),
  },
  {
    id: "safety",
    title: "Safety first",
    body: (
      <ul>
        <li>
          Trust your instincts. If a request or a conversation feels wrong,
          decline and report it.
        </li>
        <li>
          In an emergency call the local emergency number first: 112 in every EU
          country.
        </li>
        <li>
          If you feel unsafe during a stay, leave and contact us at{" "}
          <a href={`mailto:${operator.safetyEmail}`}>{operator.safetyEmail}</a>.
        </li>
      </ul>
    ),
  },
  {
    id: "report",
    title: "Reporting",
    body: (
      <p>
        If you see something that breaks these guidelines or the law, use the{" "}
        <Link href="/legal/report">report form</Link> or the report link on a
        profile, listing or message. Reports are confidential: we do not tell
        the reported member who reported them, unless the law requires it.
      </p>
    ),
  },
];

export default function CommunityPage() {
  return (
    <LegalDocument
      id="community"
      sections={sections}
      intro={
        <p>
          Be honest, be kind, treat the home you stay in better than your own,
          keep everything on Swapyx until your swap is confirmed, and never pay
          or ask for money for a stay.
        </p>
      }
    />
  );
}
