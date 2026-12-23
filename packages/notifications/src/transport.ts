/**
 * How an e-mail leaves Swapyx. Everything above this file builds an
 * EmailMessage; only a transport knows about a provider.
 *
 * EMAIL_PROVIDER picks it: "resend" sends for real, "log" (the default)
 * prints e-mails to the server log, and the dev mailbox at /dev/emails
 * shows them. Another provider is one more function here that maps
 * EmailMessage onto its API.
 */

export type EmailMessage = {
  to: string;
  from: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  /** Such as List-Unsubscribe; providers pass them through. */
  headers?: Record<string, string>;
  /** For the provider's dashboard and webhooks: template name, ids. */
  tags?: Record<string, string>;
  /** The provider drops a second send with the same key. */
  idempotencyKey?: string;
};

export type EmailTransport = {
  /** Stored on each delivery, such as "log" or "resend". */
  name: string;
  /** Resolves once the provider accepted the e-mail. Throws if it didn't;
   *  the caller retries later. */
  send(message: EmailMessage): Promise<{ messageId: string }>;
};

/** Prints a short version of each e-mail. Never fails. */
export function logTransport(
  print: (line: string) => void = (line) => console.info(line),
): EmailTransport {
  let counter = 0;
  return {
    name: "log",
    async send(message) {
      counter++;
      const messageId = `log-${Date.now().toString(36)}-${counter}`;
      print(
        [
          "",
          `── e-mail to ${message.to}: ${message.subject}`,
          message.text,
          "",
        ].join("\n"),
      );
      return { messageId };
    },
  };
}

/**
 * Domains that never receive mail (RFC 2606). The test members live there,
 * and every bounce would hurt how inboxes treat swapyx.com.
 */
const RESERVED =
  /@(?:.+\.)?(?:example\.(?:com|net|org)|example|test|invalid|localhost)$/i;

/** Sends through Resend (resend.com). Test addresses go to `fallback`. */
export function resendTransport(
  apiKey: string,
  fallback: EmailTransport = logTransport(),
): EmailTransport {
  return {
    name: "resend",
    async send(message) {
      if (RESERVED.test(message.to)) return fallback.send(message);

      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "User-Agent": "swapyx",
          ...(message.idempotencyKey
            ? { "Idempotency-Key": message.idempotencyKey }
            : {}),
        },
        body: JSON.stringify({
          from: message.from,
          to: [message.to],
          reply_to: message.replyTo,
          subject: message.subject,
          text: message.text,
          html: message.html,
          headers: message.headers,
          tags: Object.entries(message.tags ?? {}).map(([name, value]) => ({
            name,
            value,
          })),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const body = (await response.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };
      if (!response.ok || !body.id) {
        throw new Error(
          `Resend refused the e-mail (${response.status}): ${body.message ?? "no details"}`,
        );
      }
      return { messageId: body.id };
    },
  };
}

/** Keeps e-mails in memory, for tests. `fail` makes the next sends throw. */
export function memoryTransport() {
  const sent: EmailMessage[] = [];
  let failures = 0;
  const transport: EmailTransport & {
    sent: EmailMessage[];
    failNext(times?: number): void;
  } = {
    name: "memory",
    sent,
    failNext(times = 1) {
      failures = times;
    },
    async send(message) {
      if (failures > 0) {
        failures--;
        throw new Error("Provider unavailable (test)");
      }
      sent.push(message);
      return { messageId: `mem-${sent.length}` };
    },
  };
  return transport;
}

/**
 * The transport named by EMAIL_PROVIDER. An unknown name, or Resend without
 * its key, fails loudly at start-up rather than dropping e-mails.
 */
export function transportFromEnv(
  env: Record<string, string | undefined> = process.env,
): EmailTransport {
  const provider = (env.EMAIL_PROVIDER ?? "log").toLowerCase();
  switch (provider) {
    case "log":
      return logTransport();
    case "resend":
      if (!env.RESEND_API_KEY) {
        throw new Error("EMAIL_PROVIDER=resend needs RESEND_API_KEY.");
      }
      return resendTransport(env.RESEND_API_KEY);
    default:
      throw new Error(
        `EMAIL_PROVIDER=${provider} is not set up yet. Add it in packages/notifications/src/transport.ts.`,
      );
  }
}
