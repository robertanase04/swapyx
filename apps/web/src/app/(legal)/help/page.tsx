import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { membershipIsRequired } from "@/modules/billing/server";
import { operator } from "@/modules/legal";

export const metadata: Metadata = {
  title: "Help and FAQ · Swapyx",
  description: "Answers about swapping homes on Swapyx.",
};

type Faq = { q: string; a: React.ReactNode };

const topics: { id: string; title: string; faqs: Faq[] }[] = [
  {
    id: "basics",
    title: "How Swapyx works",
    faqs: [
      {
        q: "What is a home swap?",
        a: "Two members stay in each other's homes, at the same time or at different times. Nobody pays rent: you host someone, and someone hosts you.",
      },
      {
        q: "Do we have to swap at the same time?",
        a: "No. You can agree different dates for each stay. You can also stay somewhere with points and host someone else later.",
      },
      {
        q: "How long can I stay?",
        a: "Each host sets a minimum and maximum number of nights. Swapyx is built for longer stays, from a week to several months.",
      },
      {
        q: "Does Swapyx cost anything?",
        a: membershipIsRequired()
          ? "Looking around and preparing your home are free. Publishing it and asking for a stay need a membership, which starts with a free trial; confirming a swap needs its first payment. You always see the final price before you pay."
          : "Joining, listing your home and swapping are free. Swapyx Pro and points for a stay are optional extras; you always see the final price before you pay.",
      },
      {
        q: "How do I cancel Swapyx Pro?",
        a: `Go to Account, then Membership. You keep Pro until the end of the trial or of the period you paid for, and you aren't charged again.${membershipIsRequired() ? " After that your homes are hidden until you have a membership again; confirmed swaps go ahead." : ""}`,
      },
      {
        q: "How do I close my account?",
        a: "Go to Account, then Privacy and data. Your profile and homes are hidden at once, your membership stops renewing, and swaps that haven't started are cancelled. You have 30 days to change your mind.",
      },
      {
        q: "Can I get my money back?",
        a: (
          <>
            Yes, within 14 days of buying, without giving a reason:{" "}
            <Link href="/withdraw">withdraw from the contract here</Link>. For
            Pro we keep only the price of the days you used; points bought for a
            stay are refunded in full if it is cancelled before check-in,
            whenever you bought them. See{" "}
            <Link href="/legal/terms#fees">section 10 of the Terms</Link>.
          </>
        ),
      },
      {
        q: "Who runs Swapyx?",
        a: (
          <>
            A small independent business in Romania. The{" "}
            <Link href="/legal/notice">Legal Notice</Link> has its details and
            every way to reach us.
          </>
        ),
      },
      {
        q: "Is Swapyx a party to my swap?",
        a: (
          <>
            No. The swap is an agreement between you and the other member;
            Swapyx provides the platform. See section 3 of the{" "}
            <Link href="/legal/terms#role">Terms of Service</Link>.
          </>
        ),
      },
    ],
  },
  {
    id: "requests",
    title: "Requests and confirmation",
    faqs: [
      {
        q: "How do I ask for a swap?",
        a: "Open a home, choose your dates and send a request with a few words about yourself and your trip. For a reciprocal swap, choose which of your homes you offer.",
      },
      {
        q: "How long does a host have to answer?",
        a: "72 hours, or until the check-in date if that is sooner. After that the request expires and you can ask someone else.",
      },
      {
        q: "Why can't I see the address or phone number?",
        a: "They appear once the host accepts. Until then, Swapyx hides phone numbers, e-mails and links in messages. Most scams start by moving the conversation elsewhere, so this protects everyone.",
      },
      {
        q: "Can two people book the same dates?",
        a: "No. Once a host accepts one request, those dates are locked, and other requests for overlapping dates close automatically.",
      },
    ],
  },
  {
    id: "points",
    title: "Points",
    faqs: [
      {
        q: "What are points?",
        a: "Credits that let you stay without hosting at the same time. You earn them by hosting and spend them on stays. They have no cash value.",
      },
      {
        q: "What if one home is worth more than the other?",
        a: "You choose together. Swap straight, without points, or settle the difference: whoever gets the better stay pays it in points. You see the exact number before you send or accept anything, and either of you can suggest leaving it out.",
      },
      {
        q: "Who decides how many points a home costs?",
        a: "Swapyx works it out from the home's place, size and features, the same way for everyone. Hosts don't set it.",
      },
      {
        q: "When are my points taken?",
        a: "Nothing is taken when you ask. When the host accepts, the points are held; at check-in they move to the other member, except the 10% service fee, which nobody receives. If the swap is cancelled before check-in, they come back in full.",
      },
      {
        q: "What if I don't have enough points?",
        a: "Ask for the stay anyway; you pay nothing yet. If the host says yes, you have 24 hours to buy just the points you're missing, and that confirms the stay. If you don't, the request closes. You can buy points for up to 30 nights in 12 months.",
      },
      {
        q: "Do points expire?",
        a: (
          <>
            Bonus points expire after 12 months, points you earned only after 24
            months without any activity, and points you bought never. We warn
            you 30 days before. See the{" "}
            <Link href="/legal/points">Points Terms</Link>.
          </>
        ),
      },
    ],
  },
  {
    id: "safety",
    title: "Safety and trust",
    faqs: [
      {
        q: "How do I know a member is real?",
        a: "Look for verification badges, reviews from completed stays, a complete profile and a clear conversation. Ask questions. If something feels off, decline.",
      },
      {
        q: "How do I verify my identity?",
        a: (
          <>
            In Account › Verification. Take a photo of your ID and a selfie on
            Stripe&apos;s page, or show your ID to a person at Swapyx in a short
            video call if you don&apos;t want a selfie. Both give the same
            badge. The{" "}
            <Link href="/legal/privacy#identity">Privacy Policy</Link> says what
            happens with the photos.
          </>
        ),
      },
      {
        q: "How do I verify my home?",
        a: (
          <>
            Open your home&apos;s editor and choose to verify it. We give you a
            code: write it on paper and take two photos with it, one in a room
            and one at the front door. A person at Swapyx compares them with
            your listing, then the photos are deleted. The badge means that the
            home is real and that you can get into it; it doesn&apos;t prove who
            owns it. See the{" "}
            <Link href="/legal/privacy#home-check">Privacy Policy</Link>.
          </>
        ),
      },
      {
        q: "Someone asked me to pay a deposit. Is that normal?",
        a: "Members never pay each other. The only payment for a stay is for points you're missing: you make it to Swapyx, from your swaps page, after the host says yes. Anyone asking you to pay, use a booking link or move to WhatsApp before confirming is very likely a scammer. Report them.",
      },
      {
        q: "What if something is damaged?",
        a: (
          <>
            Tell the host at once and agree how to fix it. Guests are
            responsible for damage they cause. Swapyx does not provide
            insurance, so check that your home insurance covers guests. See
            section 13 of the{" "}
            <Link href="/legal/terms#damage">Terms of Service</Link>.
          </>
        ),
      },
      {
        q: "What if the home isn't as described?",
        a: (
          <>
            Contact the host, take photos, and if it can&apos;t be fixed, write
            to {operator.safetyEmail} within 24 hours. See the{" "}
            <Link href="/legal/cancellations#during">Cancellation Policy</Link>.
          </>
        ),
      },
      {
        q: "Are there cameras in homes?",
        a: "Cameras and microphones inside homes are not allowed. Any camera outside, such as a doorbell, must be shown in the listing.",
      },
      {
        q: "How do I report someone?",
        a: (
          <>
            Use the report link on their profile, listing or message, or our{" "}
            <Link href="/legal/report">report form</Link>. Reports are
            confidential.
          </>
        ),
      },
    ],
  },
  {
    id: "hosting",
    title: "Hosting",
    faqs: [
      {
        q: "I rent my flat. Can I list it?",
        a: "Only with your landlord's permission, and if your lease and building rules allow guests. You must have the right to offer the home.",
      },
      {
        q: "Do I need to register or pay tax?",
        a: "It depends on where your home is. Some cities have rules for short stays, and some countries tax hosting income. Check locally; Swapyx can't give tax advice. Where the law requires, we may ask hosts for tax details to report to the tax authorities.",
      },
      {
        q: "What should I prepare for guests?",
        a: (
          <>
            A clean home, fresh bedding, the workspace you advertised, working
            smoke detectors and a short house guide. See the{" "}
            <Link href="/legal/community#hosting">Community Guidelines</Link>.
          </>
        ),
      },
    ],
  },
  {
    id: "account",
    title: "Account and privacy",
    faqs: [
      {
        q: "How do I sign in?",
        a: "With your e-mail and a password or a one-time code, with Google, Apple or LinkedIn, or with a passkey (Face ID, Touch ID, Windows Hello). We recommend turning on two-step verification.",
      },
      {
        q: "Who sees my information?",
        a: (
          <>
            Members see your public profile and homes with an approximate
            location. Your exact address and phone go only to the other member
            of a confirmed swap. See the{" "}
            <Link href="/legal/privacy">Privacy Policy</Link>.
          </>
        ),
      },
      {
        q: "How do I download or delete my data?",
        a: "In Account › Privacy. A deletion can be undone for 30 days; after that your data is deleted or anonymised.",
      },
      {
        q: "Why no cookie banner?",
        a: "We only use cookies needed to sign you in and keep your account safe. No ads or tracking, so the law doesn't require a banner.",
      },
    ],
  },
];

export default function HelpPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-12 sm:px-8 lg:py-16">
      <h1 className="text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
        Help and FAQ
      </h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        Answers to common questions. Can&apos;t find yours? Write to{" "}
        <a
          href={`mailto:${operator.supportEmail}`}
          className="font-medium text-primary hover:underline"
        >
          {operator.supportEmail}
        </a>
        .
      </p>

      <nav aria-label="Topics" className="mt-8 flex flex-wrap gap-2">
        {topics.map((topic) => (
          <a
            key={topic.id}
            href={`#${topic.id}`}
            className="rounded-full border px-3.5 py-1.5 text-sm font-medium hover:bg-secondary"
          >
            {topic.title}
          </a>
        ))}
      </nav>

      {topics.map((topic) => (
        <section key={topic.id} id={topic.id} className="mt-12 scroll-mt-24">
          <h2 className="mb-4 text-2xl font-bold tracking-[-0.02em]">
            {topic.title}
          </h2>
          <div className="divide-y overflow-hidden rounded-2xl bg-card shadow-card">
            {topic.faqs.map((faq) => (
              <details key={faq.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium hover:bg-secondary/50 [&::-webkit-details-marker]:hidden">
                  {faq.q}
                  <ChevronDown
                    className="size-4 shrink-0 text-muted-foreground transition group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <div className="px-5 pb-5 leading-relaxed text-muted-foreground [&_a]:font-medium [&_a]:text-primary [&_a:hover]:underline">
                  {faq.a}
                </div>
              </details>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
