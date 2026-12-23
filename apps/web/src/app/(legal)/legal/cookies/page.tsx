import {
  LegalDocument,
  legalMetadata,
} from "@/components/legal/legal-document";

/** The text is in packages/i18n/pages/<language>/cookies.md. */
export const generateMetadata = () => legalMetadata("cookies");

export default function CookiesPage() {
  return <LegalDocument id="cookies" />;
}
