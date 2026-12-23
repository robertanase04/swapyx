import {
  LegalDocument,
  legalMetadata,
} from "@/components/legal/legal-document";

/** The text is in packages/i18n/pages/<language>/cancellations.md. */
export const generateMetadata = () => legalMetadata("cancellations");

export default function CancellationsPage() {
  return <LegalDocument id="cancellations" />;
}
