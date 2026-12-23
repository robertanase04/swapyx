import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocument,
  type LegalSection,
} from "@/components/legal/legal-document";
import { operator, supervisoryAuthority } from "@/modules/legal";

export const metadata: Metadata = {
  title: "Privacy Policy · Swapyx",
  description: "What Swapyx collects, why, who sees it and your rights.",
};

const mail = (address: string) => <a href={`mailto:${address}`}>{address}</a>;

const sections: LegalSection[] = [
  {
    id: "controller",
    title: "Who is responsible for your data",
    body: (
      <>
        <p>
          {operator.legalName}, {operator.legalForm},
          {operator.professionalOffice &&
            ` with its professional office at ${operator.professionalOffice},`}{" "}
          trade register number {operator.tradeRegisterNumber} (
          <strong>Swapyx</strong>, <strong>we</strong>), is the controller of
          the personal data described here, under the EU General Data Protection
          Regulation 2016/679 (<strong>GDPR</strong>) and Romanian Law 190/2018.
        </p>
        <p>
          For anything about your data, write to {mail(operator.privacyEmail)}.
          We have not appointed a data protection officer because the law does
          not require one for us; the privacy contact handles your requests.
        </p>
      </>
    ),
  },
  {
    id: "what",
    title: "What we collect",
    body: (
      <table>
        <thead>
          <tr>
            <th>Category</th>
            <th>Examples</th>
            <th>Where it comes from</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Account</td>
            <td>
              Name, e-mail, password (stored only as a one-way hash), passkeys
              (public keys only), two-step verification settings
            </td>
            <td>You, or Google, Apple or LinkedIn if you sign in with them</td>
          </tr>
          <tr>
            <td>Public profile</td>
            <td>
              Display name, photo, bio, work, languages, places you want to
              visit, verification badges, reviews
            </td>
            <td>You and other Members</td>
          </tr>
          <tr>
            <td>Private details</td>
            <td>
              Legal name, phone, date of birth, address, emergency contact
            </td>
            <td>You</td>
          </tr>
          <tr>
            <td>Homes</td>
            <td>
              Description, photos, approximate and exact location, amenities,
              Wi-Fi speed, calendar, house rules
            </td>
            <td>You</td>
          </tr>
          <tr>
            <td>Exchanges</td>
            <td>Requests, dates, status history, cancellations and reasons</td>
            <td>You and the other Member</td>
          </tr>
          <tr>
            <td>Messages</td>
            <td>Conversations with other Members, read status</td>
            <td>You and the other Member</td>
          </tr>
          <tr>
            <td>Points and payments</td>
            <td>
              Points balance and history; your plan; for purchases, what you
              bought, the amount, date and payment reference, and the name and
              billing address on the invoice (never your full card number); a
              code from Stripe that stands for your card, so that a bonus is
              given once per card; if you withdraw from a purchase, the name,
              e-mail and details you gave, and when
            </td>
            <td>The Platform; you and Stripe, when you pay</td>
          </tr>
          <tr>
            <td>Verification</td>
            <td>
              The result of an identity check (passed or not, why not, the date,
              and whether it was done with a selfie or in a video call), and
              your consent to the selfie check; not the images. See section 7
            </td>
            <td>You, and Stripe if you do the selfie check</td>
          </tr>
          <tr>
            <td>Checks of homes</td>
            <td>
              If you ask us to verify your Home: two photos you take there, how
              far your phone was from the place on the map (not where it was),
              and our answer. See section 8
            </td>
            <td>You</td>
          </tr>
          <tr>
            <td>Tax reporting (hosts only, where required)</td>
            <td>
              Full name, date of birth, address, tax identification number,
              number of stays hosted
            </td>
            <td>You</td>
          </tr>
          <tr>
            <td>Security and device</td>
            <td>
              IP address, approximate location derived from it, browser and
              device type, sign-in times, security events
            </td>
            <td>Your device</td>
          </tr>
          <tr>
            <td>Error reports</td>
            <td>
              When something on Swapyx breaks: what went wrong, the page, the
              browser and device type, the country and the time. Not your name,
              e-mail or IP address, and not what you typed
            </td>
            <td>Your device and our servers</td>
          </tr>
          <tr>
            <td>Reports and support</td>
            <td>What you or others report, our decisions, support e-mails</td>
            <td>You, other Members, third parties</td>
          </tr>
          <tr>
            <td>Waitlist</td>
            <td>
              E-mail, name, whether you have a home and where, cities you want
              to visit, preferred stay length
            </td>
            <td>You, on our landing page</td>
          </tr>
        </tbody>
      </table>
    ),
  },
  {
    id: "why",
    title: "Why we use it, and on what legal basis",
    body: (
      <table>
        <thead>
          <tr>
            <th>Purpose</th>
            <th>Legal basis (GDPR art. 6)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              Create and run your account, show your profile and Listings, let
              you request, confirm and manage Exchanges, deliver messages, keep
              your Points balance
            </td>
            <td>Performing our contract with you (6(1)(b))</td>
          </tr>
          <tr>
            <td>Charge for paid features and keep accounting records</td>
            <td>
              Contract (6(1)(b)); legal obligation under accounting and tax law
              (6(1)(c))
            </td>
          </tr>
          <tr>
            <td>
              Keep the Platform safe: hide contact details in messages before
              confirmation, detect fraud, spam and account takeover, rate-limit
              sign-in attempts, verify identity where offered or required
            </td>
            <td>
              Our and Members&apos; legitimate interest in a safe platform
              (6(1)(f))
            </td>
          </tr>
          <tr>
            <td>
              Suggest Homes you can fly to cheaply, from the airports near your
              approximate location or your Home, or from the airport you pick.
              We don&apos;t store that location, and we ask the flight price
              service only about airports, never about you
            </td>
            <td>
              Our legitimate interest in showing trips that suit you (6(1)(f))
            </td>
          </tr>
          <tr>
            <td>Check that a Home is real, when its host asks us to</td>
            <td>
              Our and Members&apos; legitimate interest in a safe platform
              (6(1)(f))
            </td>
          </tr>
          <tr>
            <td>Find out when something breaks, and fix it</td>
            <td>
              Our and Members&apos; legitimate interest in a site that works
              (6(1)(f))
            </td>
          </tr>
          <tr>
            <td>
              Compare your face in a selfie with the photo on your ID (biometric
              data)
            </td>
            <td>
              Your explicit consent (6(1)(a) and 9(2)(a)), asked separately. A
              video call is the alternative
            </td>
          </tr>
          <tr>
            <td>
              Handle reports, moderate Content, explain decisions and handle
              appeals
            </td>
            <td>
              Legal obligation under the Digital Services Act (6(1)(c));
              legitimate interest (6(1)(f))
            </td>
          </tr>
          <tr>
            <td>Report hosting information to tax authorities (DAC7)</td>
            <td>Legal obligation (6(1)(c))</td>
          </tr>
          <tr>
            <td>
              Send service messages: requests, confirmations, reminders,
              security alerts, changes to our terms
            </td>
            <td>Contract (6(1)(b)); legitimate interest (6(1)(f))</td>
          </tr>
          <tr>
            <td>Send news and offers</td>
            <td>
              Your consent (6(1)(a)), which you can withdraw at any time with
              one click
            </td>
          </tr>
          <tr>
            <td>
              Understand how the Platform is used and improve it, using
              aggregated or pseudonymised data
            </td>
            <td>Legitimate interest (6(1)(f))</td>
          </tr>
          <tr>
            <td>Establish, exercise or defend legal claims</td>
            <td>Legitimate interest (6(1)(f))</td>
          </tr>
          <tr>
            <td>Run the waitlist and tell you when we launch</td>
            <td>Your consent (6(1)(a))</td>
          </tr>
        </tbody>
      </table>
    ),
  },
  {
    id: "automated",
    title: "Automated checks",
    body: (
      <>
        <p>
          Before an Exchange is confirmed, software automatically hides phone
          numbers, e-mail addresses, links and social media handles in messages.
          This protects Members from scams that start by moving the conversation
          elsewhere. It does not decide anything about you; you can share
          details freely once the swap is confirmed.
        </p>
        <p>
          We also use automated signals to spot spam, fake accounts and fraud.
          These signals can delay a message or flag an account for review, but a
          person decides before any account is suspended or closed. We do not
          make decisions based solely on automated processing that have legal or
          similarly significant effects on you within the meaning of article 22
          GDPR.
        </p>
      </>
    ),
  },
  {
    id: "who-sees",
    title: "Who can see your data",
    body: (
      <>
        <h3>Other Members</h3>
        <ul>
          <li>
            Your public profile, your Listings with their approximate location,
            your reviews and your verification badges are visible to Members
            and, unless you turn it off in Account › Privacy, to search engines.
          </li>
          <li>
            The other Member in a conversation sees your messages and, if you
            both allow it, when you have read them.
          </li>
          <li>
            Your phone number and the exact address of your Home are shown only
            to the other Member of a <strong>confirmed</strong> Exchange.
          </li>
        </ul>
        <h3>Our team</h3>
        <p>
          When a Member reports a conversation they take part in, the people who
          handle reports can read that conversation. For any report they see who
          sent it, who it is about and earlier reports about them. We never tell
          the reported Member who reported them, unless the law requires it.
        </p>
        <p>
          The people who verify homes and identities see what that takes: the
          photos of the check, the Listing with its address, and the name and
          e-mail of the Member. Those who run Swapyx can also open a
          Member&apos;s account details, homes, Points history and reports, to
          help them or to keep the Platform safe.
        </p>
        <h3>Companies that work for us (processors)</h3>
        <p>
          They process data only on our instructions, under a data processing
          agreement:
        </p>
        <table>
          <thead>
            <tr>
              <th>Provider</th>
              <th>What for</th>
              <th>Where</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Vercel Inc.</td>
              <td>Hosting the website and running its servers</td>
              <td>
                Servers in Frankfurt, Germany; company in the USA (see section
                6)
              </td>
            </tr>
            <tr>
              <td>Neon (Databricks, Inc.)</td>
              <td>Our database</td>
              <td>Frankfurt, Germany; company in the USA</td>
            </tr>
            <tr>
              <td>Cloudflare, Inc.</td>
              <td>
                Storing and delivering the photos of homes; checking that a
                person, not a bot, is creating an account or asking for a new
                password (Turnstile), from the IP address and technical details
                of the browser; passing on e-mails you send to our addresses
              </td>
              <td>
                Photos stored in the EU and delivered from servers near you;
                company in the USA (see section 6)
              </td>
            </tr>
            <tr>
              <td>Sentry (Functional Software, Inc.)</td>
              <td>Collecting the error reports described in section 2</td>
              <td>
                Kept in Frankfurt, Germany; company in the USA (see section 6)
              </td>
            </tr>
            <tr>
              <td>Resend (Plus Five Five, Inc.)</td>
              <td>
                Sending account and service e-mails: your address and what the
                e-mail says
              </td>
              <td>Sent from Ireland; kept in the USA (see section 6)</td>
            </tr>
            <tr>
              <td>Stripe Payments Europe, Limited</td>
              <td>
                Payments, subscriptions, invoices and working out VAT. We send
                it your e-mail and an account reference when you first buy
                something; you give it your card and billing details directly
              </td>
              <td>Ireland; group companies in the USA (see section 6)</td>
            </tr>
            <tr>
              <td>Stripe Payments Europe, Limited (Stripe Identity)</td>
              <td>
                Checking your ID and selfie, if you choose that check. We send
                it only a reference number; you give it the photos directly
              </td>
              <td>Ireland; group companies in the USA (see section 6)</td>
            </tr>
          </tbody>
        </table>
        <p>
          We update this list before we add a provider that handles your
          personal data.
        </p>
        <h3>Independent controllers</h3>
        <ul>
          <li>
            Stripe, for the part of a payment or an identity check it decides on
            itself, such as preventing fraud and meeting its own legal duties.
            See section 7 and{" "}
            <a href="https://stripe.com/privacy">stripe.com/privacy</a>.
          </li>
          <li>
            Cloudflare, for the technical details from that check that it uses
            to get better at telling bots from people. See{" "}
            <a href="https://www.cloudflare.com/turnstile-privacy-policy/">
              its Turnstile privacy notice
            </a>
            .
          </li>
          <li>
            Aviasales, if you follow a flight link to its site. We send it no
            data about you; its own privacy policy applies there.
          </li>
          <li>
            Google, Apple and LinkedIn, if you sign in with them. They tell us
            your name, e-mail and, if available, photo; their own privacy
            policies apply.
          </li>
          <li>
            Tax authorities (ANAF in Romania, which may pass it to other EU tax
            authorities), courts, police and other authorities, when the law
            requires us or when an authority orders it.
          </li>
          <li>
            Professional advisers (lawyers, accountants, auditors) bound by
            confidentiality.
          </li>
          <li>
            A business that takes over Swapyx, for example a company we set up
            to run it, which must respect this policy. We tell you beforehand.
          </li>
        </ul>
        <p>
          <strong>We do not sell your personal data</strong> and do not share it
          with advertisers.
        </p>
      </>
    ),
  },
  {
    id: "transfers",
    title: "Transfers outside the EU",
    body: (
      <p>
        We keep your data in the EU wherever we can. Some providers are US
        companies and may access data from the USA, for example for support.
        Such transfers rely on the EU-US Data Privacy Framework where the
        provider is certified, or on the European Commission&apos;s Standard
        Contractual Clauses with additional safeguards. Write to{" "}
        {mail(operator.privacyEmail)} for a copy of the safeguards.
      </p>
    ),
  },
  {
    id: "identity",
    title: "Checking your identity",
    body: (
      <>
        <p>
          Members open their homes to each other, so we offer a check of who you
          are and may require it before you publish a home or request an
          Exchange. You choose how to do it. Both ways give the same badge.
        </p>
        <h3>With your ID and a selfie</h3>
        <ul>
          <li>
            You take the photos on a page run by Stripe. Its software checks
            that the document is genuine and compares your face with the photo
            on it. The comparison uses <strong>biometric data</strong>, so we do
            it only with your explicit consent, given separately from the Terms.
          </li>
          <li>
            We receive the result and save it. We do not copy the photos, your
            document number or your personal identification number (CNP) to our
            systems. While Stripe keeps them for us, we could open them there,
            and do so only to look into a wrong result or a fraud.
          </li>
          <li>
            We have Stripe delete the photos and the details it read from them
            30 days after the check ends. This can take up to 7 more days. You
            can ask for it sooner in Account › Verification.
          </li>
          <li>
            Stripe also keeps measurements of your face for up to one year, as
            an independent controller, to prevent fraud. Our deletion does not
            cover these. Stripe may also ask, separately, to use your photos to
            improve its technology; you can say no and still be verified. To
            object or withdraw, write to{" "}
            <a href="mailto:privacy@stripe.com">privacy@stripe.com</a>. See{" "}
            <a href="https://support.stripe.com/questions/managing-your-id-verification-information">
              how Stripe handles this information
            </a>
            .
          </li>
        </ul>
        <h3>In a video call</h3>
        <p>
          You show your ID to a person at Swapyx, who compares it with you by
          eye. No software measures your face. We do not record the call, take
          pictures or write down the document number; we save only the result.
          The legal basis is our and Members&apos; legitimate interest in a safe
          platform (6(1)(f)).
        </p>
        <h3>Changing your mind</h3>
        <p>
          You can withdraw your consent at any time by deleting the photos in
          Account › Verification or by writing to us. A check that has already
          passed stays valid. If the software doesn&apos;t accept your photos,
          you can always ask for the video call, where a person decides.
        </p>
      </>
    ),
  },
  {
    id: "home-check",
    title: "Checking your home",
    body: (
      <>
        <p>
          You can ask us to verify a Home. It is optional. We give you a code,
          you write it on paper and take two photos with it, one in a room and
          one at the front door. A person at Swapyx compares them with your
          Listing. No software decides.
        </p>
        <ul>
          <li>
            Only the people at Swapyx who verify homes see these photos. They
            are never shown on your Listing. Please keep people and personal
            papers out of them.
          </li>
          <li>
            We remove the hidden details that cameras add to a photo, such as
            the place and time.
          </li>
          <li>
            You can let your phone share its location when you send the photos.
            We work out how far it is from the place on the map, keep that
            distance and do not store the location.
          </li>
          <li>
            We delete the photos as soon as we answer, or when you take your
            request back, move the Home or ask to close your account. We keep
            the answer, its date and, if it is no, the reason.
          </li>
        </ul>
        <p>
          Members see only that the Home is verified. The legal basis is our and
          Members&apos; legitimate interest in a safe platform (6(1)(f)).
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "How long we keep it",
    body: (
      <>
        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Kept for</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Account, profile, Listings, preferences</td>
              <td>
                While your account is open. After you ask to delete it, 30 days
                in which you can change your mind, then deleted or anonymised
                within a further 30 days. If a stay of yours has started or a
                report about you is open, we wait until that ends
              </td>
            </tr>
            <tr>
              <td>Messages</td>
              <td>
                While the conversation is useful to both Members, at most 3
                years after the related Exchange ends. If you delete your
                account, the other Member keeps the conversation, with your name
                replaced
              </td>
            </tr>
            <tr>
              <td>Exchange records, Points history, reviews</td>
              <td>
                5 years after the Exchange ends, to handle claims (the general
                limitation period in Romania is 3 years). If you delete your
                account, without your name, and with only the type and city of
                your Homes
              </td>
            </tr>
            <tr>
              <td>Payments, invoices and withdrawals from a purchase</td>
              <td>
                As Romanian accounting law requires, currently up to 10 years
              </td>
            </tr>
            <tr>
              <td>Card code for membership bonuses</td>
              <td>3 years after the bonus, also if you delete your account</td>
            </tr>
            <tr>
              <td>Tax reporting data (DAC7)</td>
              <td>As tax law requires, at least 5 and at most 10 years</td>
            </tr>
            <tr>
              <td>Security events and sign-in history</td>
              <td>12 months</td>
            </tr>
            <tr>
              <td>Error reports</td>
              <td>At most 90 days</td>
            </tr>
            <tr>
              <td>Reports and moderation decisions</td>
              <td>3 years after the decision</td>
            </tr>
            <tr>
              <td>Verification results, and your consent to a selfie check</td>
              <td>While your account is open</td>
            </tr>
            <tr>
              <td>Photos of your ID and selfie, at Stripe for us</td>
              <td>
                30 days after the check ends, plus up to 7 days for the
                deletion. Sooner if you ask or delete your account
              </td>
            </tr>
            <tr>
              <td>Photos for the check of a home</td>
              <td>Until we answer, or you take your request back</td>
            </tr>
            <tr>
              <td>Our answer to the check of a home, and the distance</td>
              <td>As long as the Listing</td>
            </tr>
            <tr>
              <td>Sign-in attempt counters</td>
              <td>A few minutes</td>
            </tr>
            <tr>
              <td>Waitlist</td>
              <td>
                Until you unsubscribe, or 12 months after we launch if you do
                not create an account
              </td>
            </tr>
            <tr>
              <td>Backups</td>
              <td>Overwritten within 30 days</td>
            </tr>
          </tbody>
        </table>
        <p>
          We may keep data longer if it is needed for an ongoing dispute,
          investigation or legal proceedings, and only for as long as needed.
        </p>
      </>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    body: (
      <>
        <p>Under the GDPR you have the right to:</p>
        <ul>
          <li>
            <strong>access</strong> your data and get a copy (Account › Privacy
            › Download your data);
          </li>
          <li>
            <strong>correct</strong> it (most of it directly in your account);
          </li>
          <li>
            <strong>delete</strong> it (Account › Privacy › Delete account),
            except data we must keep by law;
          </li>
          <li>
            <strong>restrict</strong> how we use it while a complaint is
            checked;
          </li>
          <li>
            <strong>take it with you</strong> in a machine-readable format
            (portability);
          </li>
          <li>
            <strong>object</strong> at any time to our use based on legitimate
            interest, and always to direct marketing;
          </li>
          <li>
            <strong>withdraw consent</strong> at any time, without affecting
            what we did before.
          </li>
        </ul>
        <p>
          Write to {mail(operator.privacyEmail)} or use your account settings.
          We answer within one month (extendable by two months for complex
          requests, in which case we tell you why). We may ask you to confirm
          your identity first. It is free unless a request is manifestly
          unfounded or excessive.
        </p>
        <p>
          You may also complain to a supervisory authority, in particular in the
          EU country where you live or work. In Romania this is the{" "}
          {supervisoryAuthority.name}, {supervisoryAuthority.address},{" "}
          <a href={supervisoryAuthority.website}>
            {supervisoryAuthority.website.replace("https://", "")}
          </a>
          .
        </p>
      </>
    ),
  },
  {
    id: "obligatory",
    title: "What you must give us",
    body: (
      <p>
        We need your name and e-mail to open an account, and your dates and Home
        details to arrange Exchanges; without them we cannot provide the
        service. Hosts must give tax reporting data where the law requires it.
        Everything else, such as a bio, photo or phone number, is optional,
        though some Members may only swap with complete or verified profiles.
      </p>
    ),
  },
  {
    id: "security",
    title: "How we protect it",
    body: (
      <ul>
        <li>
          All traffic is encrypted (HTTPS); the database is encrypted at rest.
        </li>
        <li>
          Passwords are stored only as strong one-way hashes; we support
          passkeys and two-step verification, and limit repeated sign-in
          attempts.
        </li>
        <li>
          Private details are stored apart from public profiles, and contact
          details are released only for confirmed Exchanges.
        </li>
        <li>
          Access within Swapyx is limited to people who need it, and logged.
        </li>
        <li>
          If a breach puts your rights at high risk, we tell you without undue
          delay, and we notify the supervisory authority within 72 hours where
          the law requires.
        </li>
      </ul>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: (
      <p>
        Swapyx is for adults (18+). We do not knowingly collect data from
        children. A Guest who travels with children is responsible for any
        information about them they share, such as their ages in a request.
      </p>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    body: (
      <p>
        We use only cookies that are strictly necessary to sign you in and keep
        your account secure. Stripe&apos;s payment pages set their own. See the{" "}
        <Link href="/legal/cookies">Cookie Policy</Link>.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        We update this policy when we change how we use data, for example when
        we add a provider or a feature. If a change matters to you, we tell you
        by e-mail or in the app before it applies. The date at the top shows
        when the current version took effect.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      id="privacy"
      sections={sections}
      intro={
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            We collect what we need to run your account and your swaps, and to
            keep everyone safe.
          </li>
          <li>
            Your exact address and phone number are shown only to the other
            member of a confirmed swap.
          </li>
          <li>We do not sell your data or share it with advertisers.</li>
          <li>Our servers and database are in Frankfurt, in the EU.</li>
          <li>
            You can download or delete your data from your account at any time.
          </li>
        </ul>
      }
    />
  );
}
