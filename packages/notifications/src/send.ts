import type { Database } from "@swapyx/db";
import { sql } from "drizzle-orm";
import { v7 as uuidv7 } from "uuid";
import { renderHtml, renderText } from "./layout";
import {
  emailEnabled,
  loadRecipient,
  unsubscribeToken,
  type Recipient,
} from "./preferences";
import {
  renderTemplate,
  templates,
  type TemplateData,
  type TemplateId,
} from "./templates";
import type { EmailTransport } from "./transport";

/** What every sender needs. Built once per process (see the web app). */
export type MailContext = {
  db: Database;
  transport: EmailTransport;
  /** The site's address, such as https://swapyx.com, for links. */
  baseUrl: string;
  /** Signs unsubscribe links. BETTER_AUTH_SECRET is fine. */
  secret: string;
  /** Such as "Swapyx <hello@swapyx.com>". */
  from: string;
  /** Who runs Swapyx: gets the alarms. */
  operatorEmail: string;
  /** Keep rendered bodies for the dev mailbox. Bodies of e-mails with a
   *  code or a reset link are never kept, whatever this says. */
  keepBodies: boolean;
};

export type SendResult =
  | { status: "sent"; deliveryId: string }
  | { status: "skipped"; reason: string }
  | { status: "duplicate" };

type Target = { user: Recipient } | { email: string };

/**
 * Sends one e-mail at most once per dedupeKey.
 *
 * The delivery row is written before the provider is called. If the
 * process dies after the provider accepted the e-mail but before the row
 * says "sent", the next attempt sends again: at least once, never zero
 * times. Providers that take an idempotency key (we pass the row id)
 * drop that second copy.
 */
export async function sendTemplate<T extends TemplateId>(
  ctx: MailContext,
  input: {
    dedupeKey: string;
    to: Target;
    template: T;
    data: TemplateData<T>;
  },
): Promise<SendResult> {
  const template = templates[input.template];
  const category = template.category;
  const user = "user" in input.to ? input.to.user : null;
  const toEmail = (
    user ? user.email : (input.to as { email: string }).email
  ).toLowerCase();

  const skip = await reasonToSkip(ctx, user, toEmail, category);

  // Claim the key. A row already there means another worker or an
  // earlier run has it; only a failed one is tried again.
  const claimed = await ctx.db.execute<{ id: string; status: string }>(sql`
    insert into email_deliveries (id, dedupe_key, user_id, to_email, template, subject, status, skip_reason)
    values (${uuidv7()}::uuid, ${input.dedupeKey}, ${user?.userId ?? null}::uuid, ${toEmail},
            ${input.template}, '', ${skip ? "skipped" : "sending"}::email_status, ${skip})
    on conflict (dedupe_key) do update
      set status = excluded.status, skip_reason = excluded.skip_reason,
          error = null, updated_at = now()
      where email_deliveries.status = 'failed'
    returning id, status
  `);
  const row = claimed.rows[0];
  if (!row) return { status: "duplicate" };
  if (skip) return { status: "skipped", reason: skip };

  const url = (path: string) => new URL(path, ctx.baseUrl).toString();
  const { subject, content } = renderTemplate(input.template, input.data, url);
  const unsubscribeUrl =
    user && category !== "security"
      ? url(
          `/api/v1/notifications/unsubscribe?token=${unsubscribeToken(ctx.secret, user.userId, category)}`,
        )
      : undefined;
  const footer = {
    reason:
      "reason" in template && template.reason
        ? template.reason
        : category === "security"
          ? "You get this e-mail because of activity on your Swapyx account."
          : `You get this e-mail because ${categoryReason[category]} are on in your settings.`,
    unsubscribeUrl,
    preferencesUrl: url("/account/notifications"),
  };
  const html = renderHtml(subject, content, footer);
  const text = renderText(content, footer);
  const keep =
    ctx.keepBodies && !("sensitive" in template && template.sensitive);

  await ctx.db.execute(sql`
    update email_deliveries
    set subject = ${subject},
        text_body = ${keep ? text : null},
        html_body = ${keep ? html : null},
        provider = ${ctx.transport.name}
    where id = ${row.id}::uuid
  `);

  try {
    const { messageId } = await ctx.transport.send({
      to: toEmail,
      from: ctx.from,
      subject,
      text,
      html,
      idempotencyKey: row.id,
      headers: unsubscribeUrl
        ? {
            "List-Unsubscribe": `<${unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          }
        : undefined,
      tags: { template: input.template, category },
    });
    await ctx.db.execute(sql`
      update email_deliveries
      set status = 'sent', provider_message_id = ${messageId}, sent_at = now()
      where id = ${row.id}::uuid
    `);
    return { status: "sent", deliveryId: row.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await ctx.db.execute(sql`
      update email_deliveries set status = 'failed', error = ${message.slice(0, 500)}
      where id = ${row.id}::uuid
    `);
    throw error;
  }
}

const categoryReason: Record<string, string> = {
  swap_requests: "e-mails about swap requests",
  messages: "e-mails about messages",
  trip_reminders: "trip reminders",
  matches: "match alerts",
  reviews: "e-mails about reviews",
  points: "e-mails about points",
  news: "news e-mails",
};

async function reasonToSkip(
  ctx: MailContext,
  user: Recipient | null,
  email: string,
  category: string,
): Promise<string | null> {
  const { rows } = await ctx.db.execute<{ reason: string }>(sql`
    select reason from email_suppressions where email = ${email}
  `);
  if (rows[0]) return `suppressed:${rows[0].reason}`;
  if (!user || category === "security") return null;
  if (user.status !== "active") return `account_${user.status}`;
  if (!user.emailVerified) return "email_not_verified";
  if (!(await emailEnabled(ctx.db, user.userId, category as never))) {
    return "turned_off";
  }
  return null;
}

/** sendTemplate for a member id; skips quietly if the member is gone. */
export async function sendToUser<T extends TemplateId>(
  ctx: MailContext,
  userId: string,
  input: {
    dedupeKey: string;
    template: T;
    data: (user: Recipient) => TemplateData<T>;
  },
): Promise<SendResult> {
  const user = await loadRecipient(ctx.db, userId);
  if (!user) return { status: "skipped", reason: "no_user" };
  return sendTemplate(ctx, {
    dedupeKey: input.dedupeKey,
    to: { user },
    template: input.template,
    data: input.data(user),
  });
}

/** Deletes delivery rows (and the bodies in them) after `days`. */
export async function pruneEmailDeliveries(
  db: Database,
  days = 90,
): Promise<number> {
  const { rowCount } = await db.execute(sql`
    delete from email_deliveries
    where created_at < now() - make_interval(days => ${days}::int)
  `);
  return rowCount ?? 0;
}
