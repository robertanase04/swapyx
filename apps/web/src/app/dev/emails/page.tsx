import { emailDeliveries, getDb } from "@swapyx/db";
import {
  renderHtml,
  renderTemplate,
  templates,
  wordsIn,
  type TemplateId,
} from "@swapyx/notifications";
import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cn } from "cn";

export const metadata: Metadata = { title: "Dev mailbox · Swapyx" };
export const dynamic = "force-dynamic";

/**
 * Development only: every e-mail the app "sent" (while EMAIL_PROVIDER is
 * "log") and a preview of every template with sample data.
 */
export default async function DevMailbox({
  searchParams,
}: PageProps<"/dev/emails">) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const selectedId = typeof params.id === "string" ? params.id : undefined;
  const selectedTemplate =
    typeof params.template === "string" && params.template in templates
      ? (params.template as TemplateId)
      : undefined;

  const db = getDb();
  const rows = await db
    .select({
      id: emailDeliveries.id,
      toEmail: emailDeliveries.toEmail,
      subject: emailDeliveries.subject,
      template: emailDeliveries.template,
      status: emailDeliveries.status,
      skipReason: emailDeliveries.skipReason,
      createdAt: emailDeliveries.createdAt,
    })
    .from(emailDeliveries)
    .orderBy(desc(emailDeliveries.createdAt))
    .limit(150);

  let preview: { title: string; html: string | null } | null = null;
  if (selectedTemplate) {
    const url = (path: string) =>
      new URL(path, "http://localhost:3000").toString();
    const words = wordsIn(await getLocale());
    const { subject, content } = renderTemplate(
      selectedTemplate,
      templates[selectedTemplate].sample as never,
      url,
      words,
    );
    preview = {
      title: `${selectedTemplate}: ${subject}`,
      html: renderHtml(
        subject,
        content,
        {
          reason: words.t("reason.security"),
          unsubscribeUrl: url(
            "/api/v1/notifications/unsubscribe?token=preview",
          ),
          preferencesUrl: url("/account/notifications"),
        },
        words,
      ),
    };
  } else if (selectedId) {
    const [row] = await db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.id, selectedId));
    if (row) {
      preview = {
        title: `${row.toEmail}: ${row.subject}`,
        html: row.htmlBody,
      };
    }
  }

  return (
    <main className="grid min-h-dvh grid-cols-1 lg:grid-cols-[380px_1fr]">
      <aside className="max-h-dvh overflow-y-auto border-r bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold">Dev mailbox</h1>
          <a
            href="/api/v1/cron/tick"
            className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground"
          >
            Run jobs now
          </a>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          E-mails are logged, not sent, until an e-mail provider is set up.
          &ldquo;Run jobs now&rdquo; sends what is queued, then reload.
        </p>

        <h2 className="mt-5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Templates
        </h2>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {(Object.keys(templates) as TemplateId[]).map((id) => (
            <li key={id}>
              <Link
                href={`/dev/emails?template=${id}`}
                className={cn(
                  "block rounded-full border px-2.5 py-1 text-xs",
                  id === selectedTemplate && "border-primary bg-primary-soft",
                )}
              >
                {id}
              </Link>
            </li>
          ))}
        </ul>

        <h2 className="mt-5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Sent ({rows.length})
        </h2>
        <ul className="mt-2 divide-y">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                href={`/dev/emails?id=${row.id}`}
                className={cn(
                  "block px-2 py-2.5 text-sm hover:bg-secondary",
                  row.id === selectedId && "bg-primary-soft",
                )}
              >
                <span className="block truncate font-semibold">
                  {row.subject || row.template}
                </span>
                <span className="block truncate text-muted-foreground">
                  {row.toEmail}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {row.status}
                  {row.skipReason ? ` (${row.skipReason})` : ""} ·{" "}
                  {row.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </aside>

      <section className="flex min-h-[60dvh] flex-col bg-background">
        {preview ? (
          <>
            <p className="border-b bg-card px-4 py-3 text-sm font-medium">
              {preview.title}
            </p>
            {preview.html ? (
              <iframe
                title="E-mail preview"
                srcDoc={preview.html}
                sandbox=""
                className="w-full flex-1"
              />
            ) : (
              <p className="p-6 text-muted-foreground">
                The body of this e-mail isn&rsquo;t kept: it held a sign-in code
                or a reset link. Look in the server log.
              </p>
            )}
          </>
        ) : (
          <p className="m-auto p-6 text-muted-foreground">
            Pick an e-mail or a template.
          </p>
        )}
      </section>
    </main>
  );
}
