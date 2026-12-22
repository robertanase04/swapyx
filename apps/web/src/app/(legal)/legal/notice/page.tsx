import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalDocument,
  type LegalSection,
} from "@/components/legal/legal-document";
import { operator } from "@/modules/legal";

export const metadata: Metadata = {
  title: "Legal Notice · Swapyx",
  description: "Who runs Swapyx and how to contact us.",
};

const mail = (address: string) => <a href={`mailto:${address}`}>{address}</a>;

const sections: LegalSection[] = [
  {
    id: "operator",
    title: "Who runs Swapyx",
    body: (
      <table>
        <tbody>
          <tr>
            <th>Name</th>
            <td>{operator.legalName}</td>
          </tr>
          <tr>
            <th>Legal form</th>
            <td>Sole trader (persoană fizică autorizată, PFA), Romania</td>
          </tr>
          <tr>
            <th>Professional office</th>
            <td>{operator.professionalOffice ?? "Added here before launch"}</td>
          </tr>
          <tr>
            <th>Trade register number</th>
            <td>{operator.tradeRegisterNumber}</td>
          </tr>
          <tr>
            <th>Tax identification number</th>
            <td>{operator.taxId}</td>
          </tr>
          <tr>
            <th>VAT</th>
            <td>
              {operator.vatRegistered
                ? "Registered for VAT in Romania"
                : "Not registered for VAT"}
            </td>
          </tr>
          <tr>
            <th>E-mail</th>
            <td>{mail(operator.email)}</td>
          </tr>
        </tbody>
      </table>
    ),
  },
  {
    id: "members",
    title: "Contact point for members",
    body: (
      <>
        <p>
          Under article 12 of the EU Digital Services Act, members and other
          users can reach us directly and quickly, by electronic means and not
          only through automated tools:
        </p>
        <ul>
          <li>
            Help with your account or a swap: {mail(operator.supportEmail)}
          </li>
          <li>
            Safety concerns, urgent problems during a stay:{" "}
            {mail(operator.safetyEmail)}
          </li>
          <li>Personal data: {mail(operator.privacyEmail)}</li>
          <li>
            Legal questions, appeals against our decisions:{" "}
            {mail(operator.legalEmail)}
          </li>
          <li>
            Reporting illegal content or a member: our{" "}
            <Link href="/legal/report">report form</Link>
          </li>
        </ul>
        <p>We answer in {operator.languages.join(" or ")}.</p>
      </>
    ),
  },
  {
    id: "authorities",
    title: "Contact point for authorities",
    body: (
      <p>
        Under article 11 of the Digital Services Act, the authorities of EU
        member states, the European Commission and the European Board for
        Digital Services can contact us at {mail(operator.authoritiesEmail)}, in{" "}
        {operator.languages.join(" or ")}. Orders under articles 9 and 10 of the
        DSA can be sent to the same address.
      </p>
    ),
  },
  {
    id: "consumers",
    title: "Consumer complaints",
    body: (
      <p>
        Consumers can contact the Romanian National Authority for Consumer
        Protection (ANPC, anpc.ro) and its alternative dispute resolution
        service (SAL), or, in other EU countries, the local European Consumer
        Centre.
      </p>
    ),
  },
];

export default function NoticePage() {
  return (
    <LegalDocument
      id="notice"
      sections={sections}
      intro={
        <p>
          Who runs Swapyx and how to reach us. The fastest way to get help is{" "}
          {mail(operator.supportEmail)}.
        </p>
      }
    />
  );
}
