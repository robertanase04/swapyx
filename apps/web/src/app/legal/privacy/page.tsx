import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/landing/wordmark";

export const metadata: Metadata = {
  title: "Privacy Policy · Swapyx",
  description: "What the Swapyx waitlist collects, why, and your rights.",
};

const privacyEmail = <a href="mailto:privacy@swapyx.com">privacy@swapyx.com</a>;

/** Covers the waitlist only. The app has its own, longer policy on `dev`. */
export default function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-5 pb-20 sm:px-8">
      <header className="py-5">
        <Link href="/" className="inline-block">
          <Wordmark />
        </Link>
      </header>
      <main>
        <h1 className="mt-8 text-4xl font-bold tracking-[-0.03em] sm:text-5xl">
          Privacy Policy
        </h1>
        <p className="mt-4 text-sm text-muted-foreground">
          For the Swapyx waitlist. In effect from 23 December 2026.
        </p>

        <div className="legal-prose mt-8">
          <div className="callout">
            We ask for a few answers so we can plan the launch and tell you when
            it happens. We don’t sell them or share them with advertisers, and
            we delete them when you ask.
          </div>

          <section className="mt-10">
            <h2>Who is responsible for your data</h2>
            <p>
              Tănase Robert-Eduard Persoană Fizică Autorizată, a sole trader
              registered in Romania, trade register number F2026031259000 (
              <strong>Swapyx</strong>, <strong>we</strong>), is the controller
              of your data under the EU General Data Protection Regulation
              (GDPR). For anything about your data, write to {privacyEmail}.
            </p>
          </section>

          <section>
            <h2>What we collect</h2>
            <ul>
              <li>
                <strong>Your answers:</strong> name, e-mail address, the cities
                you’d like to stay in, how long you usually stay, whether you
                have a home you could offer and, if you do, its city and
                country. We also store when you joined.
              </li>
              <li>
                <strong>Technical data:</strong> your IP address and basic
                details about your browser and the request, which any website
                receives. We use the IP address to limit repeated sign-ups and
                don’t store it with your answers.
              </li>
              <li>
                <strong>E-mails</strong> you send us.
              </li>
            </ul>
            <p>
              We need every answer in the form to add you to the waitlist.
              Joining is your choice, and this site works without it. The
              waitlist is for people aged 18 or over.
            </p>
          </section>

          <section>
            <h2>Why we use it, and on what legal basis</h2>
            <ul>
              <li>
                <strong>
                  To run the waitlist, choose which cities to open first and
                  e-mail you about Swapyx:
                </strong>{" "}
                your consent (GDPR art. 6(1)(a)), which you give by joining. You
                can withdraw it at any time by writing to {privacyEmail}. That
                doesn’t affect what we did before.
              </li>
              <li>
                <strong>To keep the site working and stop abuse:</strong> our
                legitimate interest in a safe site (GDPR art. 6(1)(f)).
              </li>
              <li>
                <strong>To answer your e-mails:</strong> our legitimate interest
                in replying to you (GDPR art. 6(1)(f)).
              </li>
            </ul>
            <p>We make no automated decisions about you.</p>
          </section>

          <section>
            <h2>Who else handles it</h2>
            <p>These companies process data for us:</p>
            <ul>
              <li>
                <strong>Vercel</strong> hosts this site, with its servers for
                the form in Frankfurt, Germany.
              </li>
              <li>
                <strong>Neon</strong> hosts our database, in Frankfurt, Germany.
              </li>
              <li>
                <strong>Resend</strong> will send our e-mails to you.
              </li>
              <li>
                <strong>Cloudflare</strong> and <strong>Google</strong> deliver
                and store the e-mails you send us.
              </li>
            </ul>
            <p>
              They are US companies or part of US groups, so some data may be
              handled in the USA. Those transfers rely on the EU-US Data Privacy
              Framework where the company is certified, or on the European
              Commission’s Standard Contractual Clauses. We may also have to
              give data to authorities when the law requires it.
            </p>
            <p>
              If a company we set up takes over Swapyx, your data moves to it
              under this policy, and we tell you beforehand.
            </p>
          </section>

          <section>
            <h2>How long we keep it</h2>
            <p>
              We keep your answers until you ask us to remove them, or for at
              most 12 months after we launch if you don’t open an account.
            </p>
          </section>

          <section>
            <h2>Your rights</h2>
            <p>
              You can ask us for a copy of your data, to correct or delete it,
              to restrict how we use it, or to receive it in a machine-readable
              format. You can also object to uses based on our legitimate
              interest. Write to {privacyEmail}. It’s free, and we answer within
              one month.
            </p>
            <p>
              You can complain to the data protection authority where you live
              or work. In Romania that is{" "}
              <a href="https://www.dataprotection.ro">ANSPDCP</a>, B-dul G-ral.
              Gheorghe Magheru 28-30, Sector 1, 010336 București.
            </p>
          </section>

          <section>
            <h2>Cookies</h2>
            <p>This site sets no cookies and has no visitor tracking.</p>
          </section>

          <section>
            <h2>Changes to this policy</h2>
            <p>
              We update this page when we change how we use your data. If the
              change matters to you, we e-mail you before it applies.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
