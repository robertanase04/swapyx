import {
  LegalDocument,
  legalMetadata,
} from "@/components/legal/legal-document";

/** The text is in packages/i18n/pages/<language>/notice.md. */
export const generateMetadata = () => legalMetadata("notice");

export default function NoticePage() {
  return <LegalDocument id="notice" />;
}
