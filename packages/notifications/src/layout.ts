import type { Words } from "./words";

/**
 * One look for every e-mail: a white card on the app's pale blue, the
 * wordmark, a heading, a few paragraphs, one button. Tables and inline
 * styles only, because that is what mail apps (Outlook above all) render
 * reliably. Every e-mail also gets a plain-text version.
 */

export type EmailContent = {
  /** Shown after the subject in the inbox list. */
  preheader: string;
  heading: string;
  /** Plain text; blank-line separated paragraphs are fine. */
  paragraphs: string[];
  /** Label and value rows, such as dates and the home. */
  details?: { label: string; value: string; url?: string }[];
  /** A quoted message or review. */
  quote?: { text: string; by: string };
  cta?: { label: string; url: string };
  /** Small print under the button. */
  footnote?: string;
};

export type Footer = {
  /** Why the member gets this e-mail, in one line. */
  reason: string;
  /** Turns this kind of e-mail off. Absent on e-mails that always go out. */
  unsubscribeUrl?: string;
  preferencesUrl: string;
};

const COLORS = {
  page: "#f3f6fc",
  card: "#ffffff",
  ink: "#131c3a",
  muted: "#505b7d",
  primary: "#2743dd",
  accent: "#ff8660",
  soft: "#e4e9ff",
  line: "#e3e8f4",
};

const FONT =
  "'Hanken Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function paragraph(text: string): string {
  return `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:${COLORS.ink}">${escapeHtml(text).replace(/\n/g, "<br>")}</p>`;
}

export function renderHtml(
  subject: string,
  content: EmailContent,
  footer: Footer,
  { t, lang }: Words,
): string {
  const details = content.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;border-collapse:collapse;background:${COLORS.page};border-radius:12px">
${content.details
  .map(
    (row) =>
      `<tr><td style="padding:10px 16px;font-size:14px;color:${COLORS.muted};width:38%;vertical-align:top">${escapeHtml(row.label)}</td><td style="padding:10px 16px;font-size:14px;font-weight:600;color:${COLORS.ink}">${row.url ? `<a href="${escapeHtml(row.url)}" style="color:${COLORS.primary}">${escapeHtml(row.value)}</a>` : escapeHtml(row.value)}</td></tr>`,
  )
  .join("\n")}
</table>`
    : "";

  const quote = content.quote
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td style="border-left:4px solid ${COLORS.accent};padding:4px 0 4px 16px">
<p style="margin:0;font-size:16px;line-height:1.55;color:${COLORS.ink};font-style:italic">${escapeHtml(content.quote.text).replace(/\n/g, "<br>")}</p>
<p style="margin:8px 0 0;font-size:13px;color:${COLORS.muted}">${escapeHtml(content.quote.by)}</p>
</td></tr></table>`
    : "";

  const cta = content.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="border-radius:12px;background:${COLORS.primary}">
<a href="${escapeHtml(content.cta.url)}" style="display:inline-block;padding:14px 24px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${escapeHtml(content.cta.label)}</a>
</td></tr></table>`
    : "";

  const footnote = content.footnote
    ? `<p style="margin:0;font-size:13px;line-height:1.5;color:${COLORS.muted}">${escapeHtml(content.footnote)}</p>`
    : "";

  const links = [
    footer.unsubscribeUrl
      ? `<a href="${escapeHtml(footer.unsubscribeUrl)}" style="color:${COLORS.muted}">${escapeHtml(t("layout.unsubscribe"))}</a>`
      : null,
    `<a href="${escapeHtml(footer.preferencesUrl)}" style="color:${COLORS.muted}">${escapeHtml(t("layout.settings"))}</a>`,
  ]
    .filter(Boolean)
    .join(" · ");

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${COLORS.page};font-family:${FONT}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(content.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page}">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 8px 20px;font-size:24px;font-weight:800;letter-spacing:-0.02em;color:${COLORS.ink}">Swapy<span style="color:${COLORS.primary}">x</span></td></tr>
<tr><td style="background:${COLORS.card};border-radius:20px;padding:32px 28px;border:1px solid ${COLORS.line}">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:800;letter-spacing:-0.02em;color:${COLORS.ink}">${escapeHtml(content.heading)}</h1>
${content.paragraphs.map(paragraph).join("\n")}
${details}
${quote}
${cta}
${footnote}
</td></tr>
<tr><td style="padding:20px 8px;font-size:12px;line-height:1.6;color:${COLORS.muted}">
${escapeHtml(footer.reason)}<br>
${links}<br>
Swapyx · ${escapeHtml(t("layout.tagline"))}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

export function renderText(
  content: EmailContent,
  footer: Footer,
  { t }: Words,
): string {
  const lines: string[] = [content.heading, ""];
  for (const text of content.paragraphs) lines.push(text, "");
  if (content.details?.length) {
    for (const row of content.details) {
      lines.push(`${row.label}: ${row.value}`);
      if (row.url) lines.push(row.url);
    }
    lines.push("");
  }
  if (content.quote) {
    lines.push(
      ...content.quote.text.split("\n").map((line) => `> ${line}`),
      `  ${content.quote.by}`,
      "",
    );
  }
  if (content.cta) lines.push(`${content.cta.label}: ${content.cta.url}`, "");
  if (content.footnote) lines.push(content.footnote, "");
  lines.push("--", footer.reason);
  if (footer.unsubscribeUrl)
    lines.push(`${t("layout.unsubscribe")}: ${footer.unsubscribeUrl}`);
  lines.push(`${t("layout.settings")}: ${footer.preferencesUrl}`);
  return lines.join("\n");
}
