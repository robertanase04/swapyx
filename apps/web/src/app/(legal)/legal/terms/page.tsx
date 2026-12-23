import {
  LegalDocument,
  legalMetadata,
} from "@/components/legal/legal-document";

/** The text is in packages/i18n/pages/<language>/terms.md. */
export const generateMetadata = () => legalMetadata("terms");

export default function TermsPage() {
  return <LegalDocument id="terms" />;
}
