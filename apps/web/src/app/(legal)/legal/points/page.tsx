import {
  LegalDocument,
  legalMetadata,
} from "@/components/legal/legal-document";

/** The text is in packages/i18n/pages/<language>/points.md. */
export const generateMetadata = () => legalMetadata("points");

export default function PointsPage() {
  return <LegalDocument id="points" />;
}
