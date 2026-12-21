import { readUnsubscribeToken, setEmailEnabled } from "@swapyx/notifications";
import { getDb } from "@swapyx/db";
import { getMailContext } from "@/modules/notifications/server";

/**
 * Unsubscribe links in e-mails. GET shows a page with a button (mail
 * scanners open links, so a GET must not change anything); POST turns the
 * category off. Mail apps' own "Unsubscribe" button POSTs here directly
 * (RFC 8058 one-click), with the token in the query string.
 */

const LABELS: Record<string, string> = {
  swap_requests: "swap requests",
  messages: "new messages",
  trip_reminders: "trip reminders",
  matches: "new matches",
  reviews: "reviews",
  points: "points",
  news: "news and offers",
};

function page(title: string, body: string, status = 200) {
  return new Response(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Swapyx</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#f3f6fc;color:#131c3a;display:grid;place-items:center;min-height:100dvh;padding:24px;box-sizing:border-box}
main{background:#fff;border-radius:20px;padding:32px;max-width:440px;box-shadow:0 1px 3px #131c3a1a}
h1{font-size:24px;margin:0 0 12px}p{line-height:1.55;color:#505b7d}button,a.button{display:inline-block;margin-top:8px;border:0;border-radius:12px;background:#2743dd;color:#fff;font:600 16px system-ui;padding:12px 20px;cursor:pointer;text-decoration:none}</style></head>
<body><main>${body}</main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

function read(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  return {
    token,
    parsed: readUnsubscribeToken(getMailContext().secret, token),
  };
}

export function GET(request: Request) {
  const { token, parsed } = read(request);
  if (!parsed) {
    return page(
      "Link not valid",
      `<h1>This link doesn't work</h1><p>It may have been cut short by your mail app. You can change every e-mail setting in your account.</p><a class="button" href="/account/notifications">E-mail settings</a>`,
      400,
    );
  }
  const label = LABELS[parsed.category] ?? parsed.category;
  return page(
    "Unsubscribe",
    `<h1>Stop e-mails about ${label}?</h1><p>You'll still see them in the app, and e-mails about your account's security always reach you.</p>
<form method="post" action="?token=${encodeURIComponent(token)}"><button type="submit">Unsubscribe</button></form>`,
  );
}

export async function POST(request: Request) {
  const { parsed } = read(request);
  if (!parsed) {
    return page("Link not valid", `<h1>This link doesn't work</h1>`, 400);
  }
  await setEmailEnabled(getDb(), parsed.userId, parsed.category, false);
  console.info(
    JSON.stringify({ event: "email.unsubscribed", category: parsed.category }),
  );
  const label = LABELS[parsed.category] ?? parsed.category;
  return page(
    "Unsubscribed",
    `<h1>Done</h1><p>No more e-mails about ${label}. You can turn them back on any time.</p><a class="button" href="/account/notifications">E-mail settings</a>`,
  );
}
