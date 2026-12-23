import {
  LegalDocument,
  legalMetadata,
} from "@/components/legal/legal-document";

/** The text is in packages/i18n/pages/<language>/privacy.md. */
export const generateMetadata = () => legalMetadata("privacy");

export default function PrivacyPage() {
  return <LegalDocument id="privacy" />;
}
