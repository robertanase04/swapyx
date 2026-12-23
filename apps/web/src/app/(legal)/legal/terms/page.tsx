import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocument,
  type LegalSection,
} from "@/components/legal/legal-document";
import { operator } from "@/modules/legal";

export const metadata: Metadata = {
  title: "Terms of Service · Swapyx",
  description: "The agreement between you and Swapyx, and between members.",
};

// Sections are numbered by position and refer to each other by number
// ("see section 17"): update the references if you add or move one.
const sections: LegalSection[] = [
  {
    id: "about",
    title: "About these terms",
    body: (
      <>
        <p>
          These Terms of Service (the <strong>Terms</strong>) are a contract
          between you and {operator.legalName}, {operator.legalForm},
          {operator.professionalOffice &&
            ` with its professional office at ${operator.professionalOffice},`}{" "}
          trade register number {operator.tradeRegisterNumber}, tax
          identification number {operator.taxId} (<strong>Swapyx</strong>,{" "}
          <strong>we</strong>, <strong>us</strong>). They apply to the website
          swapyx.com, our apps and every service we offer under the Swapyx name
          (together, the <strong>Platform</strong>).
        </p>
        <p>
          You accept these Terms when you create an account, by ticking the box
          for that purpose. If you do not accept them, do not use the Platform.
          These Terms include, by reference, our{" "}
          <Link href="/legal/community">Community Guidelines</Link>,{" "}
          <Link href="/legal/cancellations">Cancellation Policy</Link> and{" "}
          <Link href="/legal/points">Points Terms</Link>. Our{" "}
          <Link href="/legal/privacy">Privacy Policy</Link> and{" "}
          <Link href="/legal/cookies">Cookie Policy</Link> explain how we handle
          personal data; they are information, not contract terms.
        </p>
        <p>
          We keep a copy of the version you accepted, with the date and time.
          You can read, print and save the current version at any time on this
          page.
        </p>
      </>
    ),
  },
  {
    id: "definitions",
    title: "Words we use",
    body: (
      <ul>
        <li>
          <strong>Member</strong>: a person with a Swapyx account.
        </li>
        <li>
          <strong>Home</strong> or <strong>Listing</strong>: a place a Member
          offers on the Platform, with its description, photos, rules and
          calendar.
        </li>
        <li>
          <strong>Host</strong>: the Member who offers a Home for a Stay.{" "}
          <strong>Guest</strong>: the Member who stays there, together with
          anyone the Guest brings, for whom the Guest is responsible.
        </li>
        <li>
          <strong>Exchange</strong>: an arrangement between Members for one or
          more Stays. It is <strong>reciprocal</strong> when each Member stays
          at the other&apos;s Home (at the same or different dates), and a{" "}
          <strong>points stay</strong> when the Guest uses Points instead.
        </li>
        <li>
          <strong>Stay</strong>: the nights a Guest spends at a Host&apos;s
          Home, from check-in to check-out.
        </li>
        <li>
          <strong>Points</strong>: the Platform&apos;s internal credits,
          described in the <Link href="/legal/points">Points Terms</Link>. They
          are not money.
        </li>
        <li>
          <strong>Content</strong>: anything Members put on the Platform: text,
          photos, messages, reviews, profile and Listing details.
        </li>
      </ul>
    ),
  },
  {
    id: "role",
    title: "What Swapyx does, and does not do",
    body: (
      <>
        <p>
          Swapyx is an online platform that helps Members find each other, agree
          Exchanges and keep in touch. We provide software and support.
        </p>
        <div className="callout">
          <p className="!mt-0">
            <strong>Swapyx is not a party to any Exchange or Stay.</strong>{" "}
            Exchanges are agreed directly between Members. We do not own, rent,
            manage, inspect or control any Home; we are not an accommodation
            provider, travel agency, tour operator, real estate agent, insurer
            or employer of Members, and no Member acts on our behalf.
          </p>
        </div>
        <p>
          We do not check every Listing, Member or message, and we cannot
          guarantee that a Home is as described, safe, legal to offer or
          available, nor that a Member will behave as promised. Verification
          badges show only that a check we describe was passed at a point in
          time (see section 6). You decide whom you swap with and you are
          responsible for that decision.
        </p>
        <p>
          The Platform is meant for private individuals offering their own
          homes, not for businesses renting out property. Commercial operators,
          property managers and anyone offering a home mainly to earn income may
          not use the Platform without our written agreement.
        </p>
      </>
    ),
  },
  {
    id: "eligibility",
    title: "Who can use Swapyx",
    body: (
      <>
        <p>To create an account you must:</p>
        <ul>
          <li>be at least 18 years old and able to enter into contracts;</li>
          <li>use the Platform as a private individual (see section 3);</li>
          <li>
            not have had an account suspended or closed by us, unless we agree
            in writing that you may come back;
          </li>
          <li>
            not be subject to sanctions that forbid us from dealing with you.
          </li>
        </ul>
        <p>
          You may hold one account. It is personal: you may not sell, lend or
          transfer it, or let someone else use it. Guests under 18 may stay only
          with an adult Guest who is responsible for them.
        </p>
      </>
    ),
  },
  {
    id: "account",
    title: "Your account and its security",
    body: (
      <>
        <p>
          You must give accurate, current and complete information and keep it
          up to date, including your name, e-mail address and phone number.
        </p>
        <p>
          Keep your sign-in details secret. We recommend a passkey or two-step
          verification. You are responsible for what happens in your account
          unless you show it was used without your fault. Tell us at once at{" "}
          <a href={`mailto:${operator.safetyEmail}`}>{operator.safetyEmail}</a>{" "}
          if you think someone else has accessed it.
        </p>
        <p>
          We may ask you to sign in again, confirm your identity or change your
          password when we see a risk to your account or to other Members.
        </p>
      </>
    ),
  },
  {
    id: "verification",
    title: "Verification and what it means",
    body: (
      <>
        <p>
          We may offer or require checks, such as confirming your e-mail or
          phone, verifying an identity document with a specialised provider, or
          linking a professional profile. We may require a check before you can
          send or accept requests, and repeat it at any time.
        </p>
        <p>
          A check confirms only the specific fact it describes, using the
          information available when it ran. It is not an endorsement, a
          background check or a guarantee of a Member&apos;s identity, honesty,
          conduct or Home. The Privacy Policy explains the ways to verify your
          identity and what happens with your documents.
        </p>
      </>
    ),
  },
  {
    id: "listings",
    title: "Offering your home",
    body: (
      <>
        <p>When you list a Home, you confirm and promise that:</p>
        <ul>
          <li>
            you live there or otherwise have the right to offer it, and you have
            every permission you need: from the owner or landlord if you rent,
            from co-owners, and under any condominium or association rules,
            mortgage or insurance terms;
          </li>
          <li>
            offering it complies with the law where it is, including any
            registration, zoning, tax or short-stay rules; it is your job to
            find out what these are;
          </li>
          <li>
            the description, photos, amenities, Wi-Fi speed, workspace, calendar
            and rules are accurate and not misleading, and you will update them
            when they change;
          </li>
          <li>
            the Home is safe and fit to live in, with working smoke detectors,
            and carbon monoxide detectors where there are gas or fuel
            appliances, and you will tell Guests about any risks (stairs, pools,
            works, pets, animals nearby);
          </li>
          <li>
            there is no camera, microphone or other recording device inside the
            Home. Any device outside (such as a doorbell camera) must be shown
            in the Listing, and none may record a private space;
          </li>
          <li>
            you own or have permission to use every photo and text you upload.
          </li>
        </ul>
        <p>
          We may review, edit for format, reorder, hide or remove Listings, and
          ask for proof of any of the above. The exact address is shown only to
          your Guest once an Exchange is confirmed.
        </p>
      </>
    ),
  },
  {
    id: "exchanges",
    title: "Requests, confirmation and the agreement between members",
    body: (
      <>
        <h3>How an Exchange is formed</h3>
        <p>
          A Guest sends a request for specific dates through the Platform. The
          Host may accept or decline it. While a request is open, either Member
          may suggest other dates; these replace the earlier ones, and only the
          other Member can accept them. A request or suggestion with no answer
          expires after 72 hours, or at check-in if that is sooner. When a
          Member accepts the dates the other one offered, the Exchange is{" "}
          <strong>confirmed</strong> and becomes a binding agreement between the
          Members (the <strong>Member Agreement</strong>). Its terms are the
          request with the dates accepted, the Listing as it was at
          confirmation, the House Rules, anything both Members agreed in writing
          in their Swapyx conversation, and this section 8.
        </p>
        <h3>What the Host promises</h3>
        <ul>
          <li>
            to make the Home available, clean and as described for the agreed
            dates, with the agreed amenities working;
          </li>
          <li>to arrange access and keys in good time;</li>
          <li>
            to be reachable, or to name someone reachable, during the Stay for
            urgent problems;
          </li>
          <li>
            not to enter the Home during the Stay except in an emergency or with
            the Guest&apos;s agreement.
          </li>
        </ul>
        <h3>What the Guest promises</h3>
        <ul>
          <li>
            to use the Home with care, as a responsible occupant, and to follow
            the House Rules;
          </li>
          <li>
            to bring only the people and pets agreed, and to be responsible for
            them;
          </li>
          <li>
            not to sublet, rent out or let anyone else use the Home, and not to
            hold parties or events unless the Host agrees in writing;
          </li>
          <li>
            to leave on the agreed day, in the condition found, apart from
            normal wear;
          </li>
          <li>
            to tell the Host promptly about any damage, breakage or problem, and
            to make good damage caused by the Guest or their companions, as the
            law requires.
          </li>
        </ul>
        <h3>Things both Members agree</h3>
        <ul>
          <li>
            Until an Exchange is confirmed, all contact and arrangements stay on
            the Platform. Before confirmation we automatically hide phone
            numbers, e-mail addresses, links and similar details in messages, to
            protect Members from fraud.
          </li>
          <li>
            <strong>No money changes hands for a Stay.</strong> A Member who
            asks for or accepts payment, a deposit or fees for a Stay outside
            the Platform breaks these Terms. Swapyx will never ask you to pay
            another Member or to pay us by bank transfer, gift card or crypto.
          </li>
          <li>
            Members may agree a security deposit or cleaning arrangement only in
            writing in their Swapyx conversation. Any money is then handled
            directly between them, at their own risk; Swapyx does not hold,
            process or guarantee it.
          </li>
          <li>
            A Member who cannot keep an Exchange follows the{" "}
            <Link href="/legal/cancellations">Cancellation Policy</Link>.
          </li>
        </ul>
        <p>
          Swapyx is not a party to the Member Agreement and is not responsible
          for its performance. If Members disagree, they should first try to
          settle it between themselves. We may help, at our discretion and
          without taking on any obligation or liability (see section 13).
        </p>
      </>
    ),
  },
  {
    id: "points",
    title: "Points",
    body: (
      <>
        <p>
          Points let a Member stay without a reciprocal swap, or settle the
          difference between the two Stays of one. The{" "}
          <Link href="/legal/points">Points Terms</Link> set out how they work.
          In particular:
        </p>
        <ul>
          <li>
            Points have <strong>no cash value</strong>. They are not money,
            electronic money, a deposit or property of the Member; they are a
            personal, non-transferable right to use features of the Platform
            under these Terms.
          </li>
          <li>
            They cannot be sold, exchanged for money or transferred, except when
            they move from Guest to Host for a confirmed Stay.
          </li>
          <li>
            We correct Points credited by mistake or obtained through fraud,
            fake Stays or abuse, and may remove them.
          </li>
          <li>
            Points not used may expire as the Points Terms describe, after
            notice to you.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "fees",
    title: "Fees, subscriptions and your right to withdraw",
    body: (
      <>
        <p>
          Creating an account, listing a Home and agreeing Exchanges is free
          unless the Platform clearly shows a price before you commit. Paid
          features (such as Swapyx Pro or buying Points) show the final price
          before you pay, with VAT included where it is due. Nothing is added
          later.
        </p>
        <p>
          Where the Platform says so, publishing a Home and requesting a Stay
          need a subscription, whose trial is enough, and confirming an Exchange
          needs one that has been paid for. We may give free months, for example
          to the first Homes published; they end by themselves and nothing is
          charged after them. Where a subscription is needed and yours, or your
          free months, end, your public Homes are hidden until you have one
          again; confirmed Exchanges go ahead. We remind you by e-mail before
          that day.
        </p>
        <p>
          You pay on a page run by Stripe, our payment provider, under its own
          terms and security; we never see or store your full card number. The
          contract for the purchase is with us, not with Stripe. You get what
          you bought once Stripe confirms the payment, and you find your
          invoices in your account.
        </p>
        <h3>Subscriptions</h3>
        <p>
          Swapyx Pro is a subscription, paid monthly or yearly. It may start
          with a free trial, offered once per Member; its length is shown before
          you subscribe. We ask for a payment method at the start, and if you
          cancel before the trial ends you pay nothing.
        </p>
        <p>
          After the trial, or from the start if there is none, a subscription
          renews automatically for the same period until you cancel it. We
          remind you by e-mail before a trial ends and before a yearly renewal.
          You can cancel at any time under Account › Membership; cancellation
          takes effect at the end of the trial or of the period already paid,
          and you keep access until then. If a renewal payment fails, we tell
          you and try again; if it still fails, the subscription ends and you go
          back to the free plan. When you ask to close your account, the
          subscription stops renewing at once, and it ends with the account if
          it has not ended before.
        </p>
        <p>
          We may change subscription prices for the next period with at least 30
          days&apos; notice; if you do not agree, you can cancel before the
          change applies.
        </p>
        <h3>Your 14-day right of withdrawal</h3>
        <p>
          If you are a consumer, you may withdraw from a purchase within 14 days
          of the day you made it, without giving a reason, under Government
          Emergency Ordinance 34/2014 and EU consumer law. If a subscription
          starts with a free trial, we also accept a withdrawal within 14 days
          of your first payment.
        </p>
        <p>
          To withdraw online, use{" "}
          <Link href="/withdraw">Withdraw from contract here</Link>, linked at
          the bottom of every page: choose the purchase, then press “Confirm
          withdrawal”. You do not need to sign in. You can also tell us in any
          other clear way before the 14 days end, for example by e-mail to{" "}
          <a href={`mailto:${operator.supportEmail}`}>
            {operator.supportEmail}
          </a>
          . You can use this text, but you do not have to:
        </p>
        <blockquote>
          To {operator.legalName},{" "}
          {operator.professionalOffice && `${operator.professionalOffice}, `}
          {operator.supportEmail}: I withdraw from my contract for the following
          service: [Swapyx Pro or the Points for my Stay]. Ordered on: [date].
          My name, address and account e-mail: [details]. Date: [date].
        </blockquote>
        <p>
          We confirm by e-mail, without delay, what you sent us and when, and
          refund you within 14 days of receiving it, using the same payment
          method, at no cost to you. If the 14 days to withdraw end on a weekend
          or a public holiday in Romania, you have until the end of the next
          working day.
        </p>
        <ul>
          <li>
            A subscription you withdraw from ends at once. If you asked us to
            start it straight away, we deduct the part of the price for the days
            you already used. Bonus Points that came with the payment are taken
            back.
          </li>
          <li>
            Points are sold only for a Stay the Host has agreed to, and buying
            them confirms it. If you withdraw before check-in, which also
            cancels the Stay, or the Stay is cancelled before check-in by either
            Member, we refund the full price of the Points bought for it. At
            check-in the Points pass to the Host: they are then used, and can no
            longer be returned.
          </li>
        </ul>
        <p>
          When you buy, we ask you to confirm that you request immediate access
          and understand these consequences.
        </p>
        <h3>Refunds and disputed payments</h3>
        <p>
          When a purchase of Points is refunded, or your bank takes the payment
          back, we remove the matching Points from your balance. If you think a
          payment is wrong, write to us first: it is usually the fastest way to
          put it right. Your rights towards your bank stay the same.
        </p>
      </>
    ),
  },
  {
    id: "cancellations",
    title: "Cancellations",
    body: (
      <p>
        Withdrawing a request, declining a request and cancelling a confirmed
        Exchange are governed by the{" "}
        <Link href="/legal/cancellations">Cancellation Policy</Link>. Repeated
        or late cancellations can lead to the measures in section 17.
      </p>
    ),
  },
  {
    id: "conduct",
    title: "Rules of conduct",
    body: (
      <>
        <p>
          You agree to follow the{" "}
          <Link href="/legal/community">Community Guidelines</Link>. In
          particular, you must not:
        </p>
        <ul>
          <li>
            give false information, pretend to be someone else, or create more
            than one account;
          </li>
          <li>
            discriminate against anyone because of race, ethnic origin,
            nationality, religion, disability, sex, gender identity, sexual
            orientation, age or any similar characteristic;
          </li>
          <li>
            harass, threaten, defame or deceive anyone, or share their personal
            data without consent;
          </li>
          <li>
            use the Platform for anything illegal, including offering a Home you
            have no right to offer, money laundering or tax evasion;
          </li>
          <li>
            ask for, offer or take money for Stays outside the Platform, or
            steer Members away from it before confirmation;
          </li>
          <li>
            post fake, paid-for or swapped reviews, or manipulate ratings,
            Points or search;
          </li>
          <li>
            copy, scrape or harvest data from the Platform with automated tools,
            or interfere with its security or operation;
          </li>
          <li>
            send spam or advertising, or use the Platform to promote other
            services;
          </li>
          <li>
            upload malware, or Content that infringes others&apos; rights or is
            sexual, violent, hateful or otherwise illegal.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "damage",
    title: "Damage, safety and insurance",
    body: (
      <>
        <p>
          <strong>Swapyx does not provide insurance</strong> and does not
          guarantee compensation for damage, loss or injury, unless we offer a
          specific protection programme in writing; that programme then applies
          on its own terms.
        </p>
        <ul>
          <li>
            Hosts should check that their home and liability insurance covers
            guests staying without payment, and tell their insurer if needed.
            Guests should have travel and liability insurance.
          </li>
          <li>
            A Guest is responsible to the Host, under the law that applies, for
            damage caused by the Guest, their companions or pets beyond normal
            wear. Members settle such claims between themselves.
          </li>
          <li>
            Hosts should lock away valuables and anything they do not want used.
          </li>
          <li>
            In an emergency, contact the local emergency services first (112
            anywhere in the EU), then the other Member, then us.
          </li>
        </ul>
        <p>
          If Members cannot agree, we may, without being obliged to, look at the
          facts, help them communicate, and take measures under section 17.
          Anything we do to help is goodwill: it does not make us liable for the
          damage or a party to the dispute.
        </p>
      </>
    ),
  },
  {
    id: "content",
    title: "Your content and reviews",
    body: (
      <>
        <p>
          You keep the rights in Content you post. You grant Swapyx a
          non-exclusive, worldwide, royalty-free licence to host, copy, store,
          adapt for format (for example resize or translate), display and
          distribute that Content to operate, improve and promote the Platform,
          including showing Listings in search engines and our own marketing. We
          may let our service providers do the same for us. The licence ends
          when you delete the Content or your account, except for copies kept in
          backups for a limited time, Content we must keep by law, and reviews
          and messages you sent to others, which stay visible to them.
        </p>
        <p>
          You confirm that you have the rights to grant this licence and that
          your Content does not break the law or anyone&apos;s rights.
        </p>
        <h3>Reviews</h3>
        <p>
          Only Members who completed a Stay through the Platform can review it,
          within 14 days of check-out; reviews are published when both Members
          have written theirs or the period ends. We do not pay for reviews and
          do not let anyone pay to change one. Reviews must be honest and
          relevant. We remove reviews that break these Terms or the Community
          Guidelines, but not because they are negative. We do not otherwise
          check whether reviews are true.
        </p>
      </>
    ),
  },
  {
    id: "ranking",
    title: "How search results are ordered",
    body: (
      <>
        <p>
          The main things that decide the order of Homes in search results are:
          how well the Home matches your search and filters; whether its
          calendar is open for your dates; whether the Host wants to visit your
          city (for reciprocal swaps); distance from the place you searched; the
          Host&apos;s response rate and time; reviews; whether the Host is
          verified; how complete the Listing is; and how recently the Host was
          active.
        </p>
        <p>
          Nobody can pay for a higher position today. If we ever offer paid
          placement, or a paid membership affects order, we will label it
          clearly and update this section.
        </p>
      </>
    ),
  },
  {
    id: "moderation",
    title: "Moderation, reports and enforcement",
    body: (
      <>
        <p>
          We use automated tools and human review to keep the Platform safe: for
          example, we hide contact details in messages before confirmation,
          detect spam and suspicious behaviour, and check reported Content.
          Automated tools may delay or hide a message or Listing; a person
          reviews any decision to suspend or close an account.
        </p>
        <p>
          Anyone can report Content or a Member they believe is illegal or
          breaks these Terms using our{" "}
          <Link href="/legal/report">report form</Link>. We review reports
          diligently and without arbitrary decisions, and tell the reporter what
          we decided.
        </p>
        <p>
          When we restrict your Content or account, we tell you what we did and
          why, which rule or law applies, whether automated means were used, and
          how you can challenge it, unless the law forbids it or the Content is
          deceptive commercial spam. You can ask us to review the decision
          within 6 months by replying to our message or writing to{" "}
          <a href={`mailto:${operator.legalEmail}`}>{operator.legalEmail}</a>; a
          person who did not take the original decision reviews it. You may also
          turn to an out-of-court dispute settlement body certified under the EU
          Digital Services Act, or to the courts.
        </p>
        <p>
          We may suspend, for a reasonable time and after a warning, Members who
          often post manifestly illegal Content or often send manifestly
          unfounded reports.
        </p>
      </>
    ),
  },
  {
    id: "measures",
    title: "Suspension and closing accounts",
    body: (
      <>
        <p>
          You can close your account at any time in Account › Privacy. A
          confirmed Exchange is then cancelled under the Cancellation Policy;
          deletion takes effect after the grace period described there and in
          the Privacy Policy.
        </p>
        <p>
          We may, in proportion to what happened, warn you, hide or remove
          Content, limit features, hold Points, cancel requests or Exchanges,
          suspend or close your account, if:
        </p>
        <ol>
          <li>you seriously or repeatedly break these Terms;</li>
          <li>
            we reasonably suspect fraud, abuse, a risk to the safety of others,
            or illegal activity;
          </li>
          <li>
            we must do so by law or by order of an authority, or you do not give
            information the law requires us to collect (see section 22);
          </li>
          <li>your account has been inactive for more than 24 months.</li>
        </ol>
        <p>
          We give you reasons and, unless there is urgency or a legal reason not
          to, notice beforehand (30 days for closing an account for inactivity).
          If we close your account through no fault of yours, we refund unused
          Points you bought at the price you paid and the unused part of any
          subscription.
        </p>
      </>
    ),
  },
  {
    id: "third-parties",
    title: "Services from other companies",
    body: (
      <p>
        The Platform uses services from other companies, such as sign-in with
        Google, Apple or LinkedIn, maps, payments and identity checks. Their own
        terms apply to your use of them. We are not responsible for those
        services, but we choose them with care and they handle your data as the
        Privacy Policy describes.
      </p>
    ),
  },
  {
    id: "availability",
    title: "Availability and changes to the Platform",
    body: (
      <p>
        We work to keep the Platform available and secure but cannot promise it
        will always be available, uninterrupted or free of errors. We may
        change, add or remove features, for example to improve the Platform, for
        security or to follow the law. If a change significantly reduces a paid
        feature you are using, we tell you in advance and you may cancel and
        receive a refund for the unused period.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Our liability",
    body: (
      <>
        <p>
          We are responsible for providing the Platform with reasonable skill
          and care. To the extent the law allows:
        </p>
        <ol>
          <li>
            we are not liable for what Members do or fail to do, for the state
            of any Home, or for loss, damage, injury, theft or disputes arising
            from an Exchange or Stay, since we are not a party to it;
          </li>
          <li>
            we are not liable for loss that was not reasonably foreseeable when
            you accepted these Terms, or for lost profits, business, income or
            opportunity, or for indirect loss;
          </li>
          <li>
            we are not liable for delays or failures caused by events beyond our
            reasonable control (force majeure, under article 1351 of the
            Romanian Civil Code), such as natural disasters, pandemics, failures
            of networks or providers, war or acts of authorities;
          </li>
          <li>
            our total liability to you for all claims in any 12 months is
            limited to the greater of the amounts you paid us in those 12 months
            and 100 euros.
          </li>
        </ol>
        <p>
          <strong>Nothing in these Terms limits or excludes:</strong> liability
          for harm we cause intentionally or through gross negligence; liability
          for death or personal injury we cause; liability for damage to
          property caused intentionally or through gross negligence (article
          1355 of the Romanian Civil Code); or any right you have as a consumer
          that cannot be limited by contract.
        </p>
      </>
    ),
  },
  {
    id: "indemnity",
    title: "Claims caused by you",
    body: (
      <p>
        If a third party (including another Member or an authority) makes a
        claim against Swapyx because of your breach of these Terms, your Listing
        or Content, your Stay or your breach of the law, you will compensate us
        for the resulting loss and reasonable costs, to the extent the claim
        results from your fault. We will tell you about the claim promptly and
        let you take part in the defence.
      </p>
    ),
  },
  {
    id: "taxes",
    title: "Taxes and information we must report",
    body: (
      <>
        <p>
          You are responsible for any taxes, local fees or declarations linked
          to your use of the Platform, including any tax on hosting and any
          tourist tax where you live. Nothing we say is tax or legal advice.
        </p>
        <p>
          EU law (Directive 2021/514, known as DAC7) and Romanian tax law may
          require platform operators to collect information about Members who
          host, such as full name, date of birth, address, tax identification
          number and the number of stays, and to report it to the tax
          authorities. If this applies to you, we will ask for this information.
          If you do not provide it after two reminders, we may suspend hosting
          on your account until you do, as the law requires.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes to these Terms",
    body: (
      <>
        <p>
          We may change these Terms to reflect changes to the Platform, the law,
          or how we run Swapyx. We tell you about important changes by e-mail
          and in the app at least 30 days before they apply, unless a shorter
          time is needed for legal reasons or to deal with an unforeseen danger.
          Exchanges already confirmed stay under the Terms in force when they
          were confirmed.
        </p>
        <p>
          If you do not agree with a change, you may close your account before
          it applies, free of charge, and we refund the unused part of any
          subscription. For changes that need your agreement, we ask you to
          accept them before you continue using the Platform.
        </p>
      </>
    ),
  },
  {
    id: "law",
    title: "Applicable law, complaints and disputes",
    body: (
      <>
        <p>
          These Terms are governed by Romanian law. If you are a consumer living
          in another EU country, you also keep the protection of the mandatory
          consumer laws of that country.
        </p>
        <p>
          Please tell us first about any problem at{" "}
          <a href={`mailto:${operator.supportEmail}`}>
            {operator.supportEmail}
          </a>
          ; we answer within 15 working days, and usually much sooner.
        </p>
        <p>
          If you are a consumer, you may also contact the Romanian National
          Authority for Consumer Protection (ANPC, anpc.ro), use an alternative
          dispute resolution entity (SAL), or, if you live in another EU
          country, ask the European Consumer Centre there for help. You may
          bring a claim before the courts of the place where you live. For
          everyone else, the competent courts are those of the place of our
          registered office.
        </p>
      </>
    ),
  },
  {
    id: "general",
    title: "General",
    body: (
      <ul>
        <li>
          These Terms, with the documents they refer to and the Member
          Agreement, are the whole agreement between you and us about the
          Platform.
        </li>
        <li>
          If a court finds part of these Terms invalid, the rest still applies,
          and the invalid part is replaced by the valid rule closest to its
          purpose.
        </li>
        <li>
          If we do not enforce a right straight away, we do not give it up.
        </li>
        <li>
          We may transfer this contract to a business that takes over the
          Platform, for example a company we set up to run it, provided your
          rights are not reduced. We tell you at least 30 days beforehand, and
          you can close your account if you do not agree. You may not transfer
          your rights or obligations.
        </li>
        <li>
          We contact you by e-mail or in the app, and you can contact us at the
          addresses in the <Link href="/legal/notice">Legal Notice</Link>.
        </li>
        <li>
          These Terms are written in English. Where we publish a translation and
          the law requires it, the version in your language prevails.
        </li>
      </ul>
    ),
  },
  {
    id: "express-acceptance",
    title: "Clauses you accept expressly",
    body: (
      <>
        <p>
          Under article 1203 of the Romanian Civil Code, some standard clauses
          take effect only if you accept them expressly. At sign-up we ask you
          to accept them with a separate tick box. They are:
        </p>
        <ul>
          <li>the limits of our liability (sections 3, 8, 13 and 20);</li>
          <li>
            our right to suspend or close accounts, cancel Exchanges, hold or
            remove Points and restrict Content (sections 9, 16, 17 and 22);
          </li>
          <li>the expiry and correction of Points (section 9);</li>
          <li>
            our right to change the Platform and these Terms (sections 19 and
            23);
          </li>
          <li>your obligation to compensate us (section 21);</li>
          <li>the applicable law and the competent courts (section 24).</li>
        </ul>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        {operator.legalName}
        {operator.professionalOffice && `, ${operator.professionalOffice}`}.
        E-mail: <a href={`mailto:${operator.email}`}>{operator.email}</a>.
        Questions about these Terms:{" "}
        <a href={`mailto:${operator.legalEmail}`}>{operator.legalEmail}</a>.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalDocument
      id="terms"
      sections={sections}
      intro={
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Swapyx connects members who swap homes. Each swap is an agreement
            between the two members; Swapyx is not a party to it.
          </li>
          <li>
            You must be 18 or over, use your real details and only offer a home
            you have the right to offer.
          </li>
          <li>
            No money changes hands for a stay. Keep everything on Swapyx until
            your swap is confirmed.
          </li>
          <li>
            Points have no cash value. Swapyx does not provide insurance, so
            check your own.
          </li>
          <li>
            Paid plans renew until you cancel; consumers have 14 days to
            withdraw from a purchase.
          </li>
          <li>
            We can act on reports and rule breaks, always telling you why and
            how to appeal.
          </li>
        </ul>
      }
    />
  );
}
