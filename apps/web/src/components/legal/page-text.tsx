import { splitBlocks } from "@swapyx/i18n";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { SiteLink } from "@/i18n/site-link";

const components: Components = {
  a: ({ href = "", children }) =>
    href.startsWith("/") ? (
      <SiteLink href={href}>{children}</SiteLink>
    ) : (
      <a href={href}>{children}</a>
    ),
};

/**
 * Text from packages/i18n/pages. A `:::callout` stands out in a box; any
 * other kind of box shows only where `show` names it.
 */
export function PageText({
  markdown,
  show = [],
}: {
  markdown: string;
  show?: string[];
}) {
  return splitBlocks(markdown).map((block, index) => {
    if (block.kind && block.kind !== "callout" && !show.includes(block.kind)) {
      return null;
    }
    const text = (
      <Markdown key={index} remarkPlugins={[remarkGfm]} components={components}>
        {block.markdown}
      </Markdown>
    );
    return block.kind === "callout" ? (
      <div key={index} className="callout">
        {text}
      </div>
    ) : (
      text
    );
  });
}
