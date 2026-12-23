import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocument,
  type LegalSection,
} from "@/components/legal/legal-document";
import { operator } from "@/modules/legal";

export const metadata: Metadata = {
  title: "Cancellation Policy · Swapyx",
  description: "What happens on Swapyx when plans change.",
};

const sections: LegalSection[] = [
  {
    id: "requests",
    title: "Before a request is accepted",
    body: (
      <ul>
        <li>
          A guest can withdraw a request at any time before the host accepts it,
          with no consequence.
        </li>
        <li>
          A host can decline any request, but never for a discriminatory reason
          (see the <Link href="/legal/community">Community Guidelines</Link>
          ).
        </li>
        <li>
          A request with no answer expires after 72 hours, or at check-in if
          that is sooner. When a host accepts one request, other requests for
          overlapping dates at that home close automatically.
        </li>
        <li>
          If the host accepts and the guest still has to buy points, the swap is
          confirmed only when they do. If they don&apos;t within 24 hours, the
          request closes, with no consequence for either.
        </li>
        <li>No points are held until a request is accepted.</li>
      </ul>
    ),
  },
  {
    id: "confirmed",
    title: "Cancelling a confirmed swap",
    body: (
      <>
        <p>
          Either member can cancel a confirmed swap in the app at any time
          before the first check-in, giving a reason. When they do:
        </p>
        <ul>
          <li>the dates open again in both calendars;</li>
          <li>
            points held for the swap go back in full, straight away, to the
            member who paid them;
          </li>
          <li>
            money paid for points missing for that stay is refunded in full, the
            way they paid; banks usually take 5 to 10 days;
          </li>
          <li>the other member is told at once, by e-mail and in the app.</li>
        </ul>
        <p>
          A cancellation hurts the other member, who may have booked travel or
          arranged their life around it. Please cancel only when you really
          must, and as early as possible.
        </p>
      </>
    ),
  },
  {
    id: "withdrawal",
    title: "Withdrawing from bought points",
    body: (
      <p>
        If you bought points for a stay, you can{" "}
        <Link href="/withdraw">withdraw from that purchase</Link> within 14
        days, before check-in, without giving a reason. This also cancels the
        stay, and you get the full price back. It is your right as a consumer,
        so it never counts as a late or repeated cancellation.
      </p>
    ),
  },
  {
    id: "consequences",
    title: "Late and repeated cancellations",
    body: (
      <>
        <p>
          The cancellation is shown on the profile of the member who cancelled
          for 12 months (“cancelled a confirmed swap”). For cancellations less
          than 14 days before check-in, or more than two in 12 months, we may,
          as described in section 17 of the{" "}
          <Link href="/legal/terms">Terms of Service</Link>:
        </p>
        <ul>
          <li>lower the member&apos;s homes in search results for a time;</li>
          <li>block the dates that were cancelled from new requests;</li>
          <li>restrict or suspend the account for repeated cases.</li>
        </ul>
        <p>
          We do not apply these when a cancellation is caused by serious
          circumstances outside the member&apos;s control, such as illness or
          death in the family, a natural disaster, travel bans or serious damage
          to the home. Tell us at{" "}
          <a href={`mailto:${operator.supportEmail}`}>
            {operator.supportEmail}
          </a>
          ; we may ask for reasonable proof.
        </p>
      </>
    ),
  },
  {
    id: "during",
    title: "Problems during a stay",
    body: (
      <>
        <p>
          A stay that has started cannot be cancelled in the app. If something
          is seriously wrong (the home is unsafe, very different from the
          listing, or you cannot get in):
        </p>
        <ol>
          <li>contact the host at once and give them a chance to fix it;</li>
          <li>take photos and keep the messages: you will need them;</li>
          <li>
            if it cannot be fixed, write to{" "}
            <a href={`mailto:${operator.safetyEmail}`}>
              {operator.safetyEmail}
            </a>{" "}
            within 24 hours of finding the problem.
          </li>
        </ol>
        <p>
          We will look at the facts. For points stays we may return points to
          the guest for the nights not used, and take them back from the host.
          Anything we do is a goodwill gesture under the{" "}
          <Link href="/legal/terms">Terms of Service</Link>: Swapyx does not pay
          for alternative accommodation, travel or other costs, unless we offer
          a protection programme that says so.
        </p>
      </>
    ),
  },
  {
    id: "reciprocal",
    title: "Reciprocal swaps at different dates",
    body: (
      <p>
        When two members stay in each other&apos;s homes at different times, the
        swap is one agreement. If it is cancelled before the first stay starts,
        both stays are cancelled, so nobody is left having hosted without being
        hosted. Once the first stay has started, the swap can only be changed
        through support. If the member who already stayed then does not host the
        other, we treat it as a late cancellation and may give the other member
        points to make up for it.
      </p>
    ),
  },
  {
    id: "account",
    title: "Closing your account",
    body: (
      <p>
        If you close your account, your confirmed swaps are cancelled under this
        policy. Please cancel them yourself first and tell the other members.
      </p>
    ),
  },
];

export default function CancellationsPage() {
  return (
    <LegalDocument
      id="cancellations"
      sections={sections}
      intro={
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Requests can be withdrawn or declined freely.</li>
          <li>
            A confirmed swap can be cancelled by either member before check-in;
            held points go back in full to whoever paid them.
          </li>
          <li>
            Late or repeated cancellations show on your profile and can limit
            your account, unless something serious outside your control caused
            them.
          </li>
        </ul>
      }
    />
  );
}
