import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocument,
  type LegalSection,
} from "@/components/legal/legal-document";
import { MAX_BOUGHT_NIGHTS, SERVICE_FEE_PERCENT } from "@swapyx/validation";
import { operator } from "@/modules/legal";

export const metadata: Metadata = {
  title: "Points Terms · Swapyx",
  description:
    "How Swapyx points are earned, spent, held and when they expire.",
};

const sections: LegalSection[] = [
  {
    id: "what",
    title: "What points are",
    body: (
      <>
        <p>
          Points let you stay in a member&apos;s home without hosting them at
          the same time, and let you earn from hosting when you travel less.
          They are part of our <Link href="/legal/terms">Terms of Service</Link>
          .
        </p>
        <div className="callout">
          <p className="!mt-0">
            Points have <strong>no cash value</strong>. They are not money,
            electronic money, a deposit, a financial instrument or a voucher for
            any third party, and they do not belong to you as property. They are
            a personal right to use features of Swapyx. They cannot be exchanged
            for money, sold, given away or transferred to another account,
            except when they pass from guest to host for a confirmed stay.
          </p>
        </div>
      </>
    ),
  },
  {
    id: "earning",
    title: "How you get points",
    body: (
      <ul>
        <li>
          <strong>Hosting</strong>: when a guest checks in for a points stay at
          your home, the points for that stay move to you, without the service
          fee the guest paid.
        </li>
        <li>
          <strong>Swapping</strong>: when you and another member settle the
          difference between two stays and theirs is worth more, the difference
          moves to you when the first stay begins.
        </li>
        <li>
          <strong>Bonuses</strong>: for example with your first membership
          payment, or your first payment for a yearly plan. Those two are given
          once per member and once per card, and are taken back if the payment
          is refunded. Another is for the first home you have both verified and
          published, once per member. Each bonus&apos;s conditions are shown
          where it is offered.
        </li>
        <li>
          <strong>Buying</strong>: where offered, you can buy the points you are
          missing for a stay, after the host has agreed to it. Points are not
          sold for any other purpose. You can buy points for at most{" "}
          {MAX_BOUGHT_NIGHTS} nights in 12 months. The final price is shown
          before you pay, and the payment confirms the stay. For your right to
          withdraw, see section 10 of the Terms.
        </li>
      </ul>
    ),
  },
  {
    id: "spending",
    title: "How you spend points",
    body: (
      <ul>
        <li>
          Each home has a price in points per night, worked out by Swapyx from
          its place, size and features, not set by the host. The total for a
          stay is nights × that price, plus a service fee of{" "}
          {SERVICE_FEE_PERCENT}%, calculated by Swapyx and shown before you send
          a request. Nobody receives the fee: those points leave the platform,
          which keeps points worth having.
        </li>
        <li>
          In a swap, each stay is worth nights × the home&apos;s price. You can
          settle the difference in points, paid by the member whose stay is
          worth more, plus the same service fee, or swap without any points.
          Both of you have to agree to the same choice.
        </li>
        <li>
          Sending a request holds nothing. When the host accepts, the total is
          <strong> held</strong>: you cannot spend it elsewhere, but it is still
          yours.
        </li>
        <li>
          If you have too few points when the host accepts, you have 24 hours,
          or until check-in if that is sooner, to buy the missing ones. The
          dates are kept for you until then, and the stay is confirmed once you
          pay. If the stay can no longer be confirmed when your payment arrives,
          we refund it in full.
        </li>
        <li>
          At check-in, or in a swap when the first stay begins, the held points
          move to the other member, without the service fee. That is final,
          except as described in the{" "}
          <Link href="/legal/cancellations">Cancellation Policy</Link>.
        </li>
        <li>
          If the swap is cancelled before check-in, the held points are released
          back to you in full, straight away. The part you bought for that stay
          goes back as money instead, to the card or account you paid with.
        </li>
      </ul>
    ),
  },
  {
    id: "expiry",
    title: "When points expire",
    body: (
      <table>
        <thead>
          <tr>
            <th>Points</th>
            <th>Expire</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Bonus points</td>
            <td>12 months after they were credited, if not used</td>
          </tr>
          <tr>
            <td>Points earned by hosting</td>
            <td>
              After 24 months without any activity on your account (signing in
              counts)
            </td>
          </tr>
          <tr>
            <td>Points you bought</td>
            <td>
              Never. They are used for their stay, or returned as money if it
              doesn&apos;t happen
            </td>
          </tr>
          <tr>
            <td>Held points</td>
            <td>Never while held</td>
          </tr>
        </tbody>
      </table>
    ),
  },
  {
    id: "notice",
    title: "Notice before expiry",
    body: (
      <p>
        We e-mail you at least 30 days before any points expire, and show
        upcoming expiries in your wallet. Points are spent in this order: bonus
        points first, then earned points, then bought points, so the ones that
        expire soonest go first.
      </p>
    ),
  },
  {
    id: "corrections",
    title: "Corrections and abuse",
    body: (
      <>
        <p>We correct your balance, and tell you why, when points were:</p>
        <ul>
          <li>credited by mistake or because of a technical error;</li>
          <li>
            obtained through a fake or staged stay, several accounts, a referral
            to yourself, or any other abuse;
          </li>
          <li>
            linked to a payment that was refunded, reversed or charged back, in
            proportion to the money returned.
          </li>
        </ul>
        <p>
          While we look into suspected abuse, we may hold the points involved.
          You can ask us to review any correction, as described in section 16 of
          the Terms.
        </p>
      </>
    ),
  },
  {
    id: "closing",
    title: "Closing your account",
    body: (
      <p>
        When you close your account, its points end. Before closing, we show
        your balance. Points you bought and did not use are refunded at the
        price you paid if you withdraw within 14 days of buying them, or if we
        close your account through no fault of yours.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to points",
    body: (
      <p>
        We may change how points are earned and how many a feature costs, with
        at least 30 days&apos; notice for changes that reduce the value of
        points you already have. Points already held for a confirmed stay are
        never affected. If we ever end the points programme, we give you at
        least 6 months to use your points and refund unused bought points.
        Questions:{" "}
        <a href={`mailto:${operator.supportEmail}`}>{operator.supportEmail}</a>.
      </p>
    ),
  },
];

export default function PointsPage() {
  return (
    <LegalDocument
      id="points"
      sections={sections}
      intro={
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Points let you stay without hosting at the same time, or settle the
            difference in a swap. They have no cash value.
          </li>
          <li>
            They are held when a host accepts, move to the other member at
            check-in, and come back in full if the swap is cancelled before
            then. What you paid for missing points comes back as money.
          </li>
          <li>
            Bonus points expire after 12 months; earned points only after 24
            months of inactivity; bought points never. We warn you 30 days
            before.
          </li>
        </ul>
      }
    />
  );
}
