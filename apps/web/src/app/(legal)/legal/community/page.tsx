import {
  LegalDocument,
  legalMetadata,
} from "@/components/legal/legal-document";

/** The text is in packages/i18n/pages/<language>/community.md. */
export const generateMetadata = () => legalMetadata("community");

export default function CommunityPage() {
  return <LegalDocument id="community" />;
}
