import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocument,
  type LegalSection,
} from "@/components/legal/legal-document";
import { cookieInventory, operator } from "@/modules/legal";

export const metadata: Metadata = {
  title: "Cookie Policy · Swapyx",
  description: "The cookies Swapyx uses and how to control them.",
};

const sections: LegalSection[] = [
  {
    id: "what",
    title: "What cookies are",
    body: (
      <p>
        Cookies are small files a website stores in your browser. Similar
        technologies, such as local storage, work the same way; this policy
        covers them too.
      </p>
    ),
  },
  {
    id: "ours",
    title: "The cookies we use",
    body: (
      <>
        <p>
          We use <strong>only strictly necessary cookies</strong>: without them
          you could not sign in or keep your account secure. The law (Romanian
          Law 506/2004, article 4(5), implementing the EU ePrivacy Directive)
          does not require consent for these, which is why we do not show a
          cookie banner. On secure connections their names start with{" "}
          <code>__Secure-</code>.
        </p>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Purpose</th>
              <th>Lasts</th>
            </tr>
          </thead>
          <tbody>
            {cookieInventory.map((cookie) => (
              <tr key={cookie.name}>
                <td>
                  <code>{cookie.name}</code>
                </td>
                <td>{cookie.purpose}</td>
                <td>{cookie.duration}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          We use no advertising or tracking cookies, and no third-party
          analytics. If you sign in with Google, Apple or LinkedIn, their pages
          set their own cookies under their policies. The same goes for Stripe
          when you pay or manage your plan: that happens on Stripe&apos;s site,
          not ours (see{" "}
          <a href="https://stripe.com/legal/cookies-policy">
            Stripe&apos;s cookie policy
          </a>
          ).
        </p>
      </>
    ),
  },
  {
    id: "future",
    title: "If this changes",
    body: (
      <p>
        Before we add any cookie that is not strictly necessary (for example to
        measure visits), we will update this list and ask for your consent
        first, with an option to refuse that is as easy as accepting. You will
        be able to change your choice at any time from a link at the bottom of
        every page.
      </p>
    ),
  },
  {
    id: "control",
    title: "How to control cookies",
    body: (
      <p>
        You can delete or block cookies in your browser settings. If you block
        the cookies above, you will not be able to sign in. Questions:{" "}
        <a href={`mailto:${operator.privacyEmail}`}>{operator.privacyEmail}</a>.
        More about your data in our{" "}
        <Link href="/legal/privacy">Privacy Policy</Link>.
      </p>
    ),
  },
];

export default function CookiesPage() {
  return (
    <LegalDocument
      id="cookies"
      sections={sections}
      intro={
        <p>
          We use only the cookies needed to sign you in and keep your account
          safe. No ads, no tracking, no third-party analytics, so there is no
          cookie banner to click through.
        </p>
      }
    />
  );
}
