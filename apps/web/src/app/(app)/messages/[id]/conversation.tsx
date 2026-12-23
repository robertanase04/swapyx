"use client";

import { ArrowUp, RotateCcw, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { cn } from "cn";
import { Avatar } from "@/components/app/avatar";
import { useRegion } from "@/components/app/region";
import {
  MESSAGE_MAX,
  type ThreadMessage,
  type ThreadPage,
} from "@/modules/messages";

/** How often to ask for news: often while people are writing, then less. */
const FAST_MS = 4_000;
const SLOW_MS = 20_000;
const FAST_FOR_MS = 120_000;
/** Messages this close together from one person read as one block. */
const GROUP_MS = 5 * 60_000;

type Outgoing = {
  clientId: string;
  body: string;
  sentAt: string;
  error: string | null;
};

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * `error` is a text to show, or "offline" or "general" when the server gave
 * none.
 */
async function call<T>(url: string, body?: unknown): Promise<Result<T>> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      ...(body === undefined
        ? {}
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
    });
    const json = (await response.json()) as {
      data: T;
      error?: { message: string };
    };
    return response.ok
      ? { ok: true, data: json.data }
      : { ok: false, error: json.error?.message ?? "general" };
  } catch {
    return { ok: false, error: "offline" };
  }
}

/** Adds messages that aren't there yet, in the order of the conversation. */
function merge(current: ThreadMessage[], incoming: ThreadMessage[]) {
  const known = new Set(current.map((message) => message.seq));
  const added = incoming.filter((message) => !known.has(message.seq));
  if (added.length === 0) return current;
  return [...current, ...added].sort((a, b) => a.seq - b.seq);
}

/** The zone saved in the account, else the browser's; UTC until the page
 *  runs there. */
function useTimeZone(): string | undefined {
  const { timeZone } = useRegion();
  const local = useSyncExternalStore(
    () => () => {},
    () => undefined,
    () => "UTC",
  );
  return timeZone ?? local;
}

function dayLabel(
  sentAt: string,
  timeZone: string | undefined,
  locale: string,
): string {
  const day = (date: Date) => date.toLocaleDateString("en-CA", { timeZone });
  const date = new Date(sentAt);
  const now = new Date();
  // "today" and "yesterday" in the member's language.
  const near = (days: number) =>
    new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
      days,
      "day",
    );
  if (day(date) === day(now)) return near(0);
  if (day(date) === day(new Date(now.getTime() - 86_400_000))) return near(-1);
  return date.toLocaleDateString(locale === "en" ? "en-GB" : locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
    timeZone,
  });
}

const timeLabel = (
  sentAt: string,
  timeZone: string | undefined,
  locale: string,
) =>
  new Date(sentAt).toLocaleTimeString(locale === "en" ? "en-GB" : locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });

function Bubble({
  mine,
  first,
  last,
  faded,
  children,
}: {
  mine: boolean;
  first: boolean;
  last: boolean;
  faded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <p
      className={cn(
        "w-fit max-w-full rounded-2xl px-4 py-2.5 leading-relaxed break-words whitespace-pre-wrap",
        mine
          ? "ml-auto bg-primary text-primary-foreground"
          : "bg-accent-soft text-ink",
        // Blocks from one person join on their own side.
        mine && !first && "rounded-tr-md",
        mine && !last && "rounded-br-md",
        !mine && !first && "rounded-tl-md",
        !mine && !last && "rounded-bl-md",
        faded && "opacity-60",
      )}
    >
      {children}
    </p>
  );
}

export function Conversation({
  conversationId,
  initial,
  other,
  contactsOpen,
}: {
  conversationId: string;
  initial: ThreadPage;
  other: {
    id: string;
    name: string;
    initials: string;
    tone: string;
    photo: string | null;
  };
  /** The swap is confirmed: phone numbers and links are let through. */
  contactsOpen: boolean;
}) {
  const router = useRouter();
  const timeZone = useTimeZone();
  const locale = useLocale();
  const t = useTranslations("messages");
  const tErrors = useTranslations("errors");
  const tSwaps = useTranslations("swaps");
  const api = `/api/v1/conversations/${conversationId}`;

  const [messages, setMessages] = useState(initial.messages);
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const [hasOlder, setHasOlder] = useState(initial.hasMore);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [seenUpTo, setSeenUpTo] = useState(initial.seenUpTo);
  const [blocked, setBlocked] = useState(initial.blocked);
  const [draft, setDraft] = useState("");

  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  /** The reader is at the newest message, so follow new ones. */
  const atEnd = useRef(true);
  /** Height left below the reader while older messages go in above. */
  const keepBelow = useRef<number | null>(null);
  const lastActivity = useRef(0);
  const lastSeq = messages.at(-1)?.seq ?? 0;
  const lastSeqRef = useRef(lastSeq);
  const readSeq = useRef(0);

  // The server draws the page again after an answer or new dates, which
  // can bring messages with it.
  const [seenInitial, setSeenInitial] = useState(initial);
  if (initial !== seenInitial) {
    setSeenInitial(initial);
    setMessages((current) => merge(current, initial.messages));
    setSeenUpTo(initial.seenUpTo);
    setBlocked(initial.blocked);
  }

  useEffect(() => {
    lastSeqRef.current = lastSeq;
  }, [lastSeq]);

  /** Tells the server the newest message was on screen. */
  const markRead = useCallback(async () => {
    const upTo = lastSeqRef.current;
    if (upTo <= readSeq.current || document.visibilityState !== "visible") {
      return;
    }
    readSeq.current = upTo;
    const result = await call(`${api}/read`, { upTo });
    if (result.ok) router.refresh();
    else readSeq.current = 0;
  }, [api, router]);

  useEffect(() => {
    void markRead();
  }, [lastSeq, markRead]);

  // Asks for news while the window is in view.
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    lastActivity.current = Date.now();

    async function poll() {
      if (document.visibilityState === "visible") {
        const result = await call<ThreadPage>(
          `${api}/messages?after=${lastSeqRef.current}`,
        );
        if (stopped) return;
        if (result.ok) {
          if (result.data.messages.length > 0) {
            lastActivity.current = Date.now();
            setMessages((current) => merge(current, result.data.messages));
          }
          setSeenUpTo(result.data.seenUpTo);
          setBlocked(result.data.blocked);
        }
      }
      schedule();
    }
    function schedule() {
      clearTimeout(timer);
      if (stopped) return;
      const quiet = Date.now() - lastActivity.current > FAST_FOR_MS;
      timer = setTimeout(poll, quiet ? SLOW_MS : FAST_MS);
    }
    function onVisible() {
      if (document.visibilityState !== "visible") return;
      lastActivity.current = Date.now();
      void markRead();
      clearTimeout(timer);
      void poll();
    }
    schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [api, markRead]);

  // Stay at the newest message, or where the reader was when older ones
  // were added above.
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    if (keepBelow.current !== null) {
      element.scrollTop = element.scrollHeight - keepBelow.current;
      keepBelow.current = null;
    } else if (atEnd.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages, outgoing]);

  const noteActivity = useCallback(() => {
    lastActivity.current = Date.now();
  }, []);

  async function loadOlder() {
    const oldest = messages[0];
    if (!oldest) return;
    setLoadingOlder(true);
    const result = await call<ThreadPage>(
      `${api}/messages?before=${oldest.seq}`,
    );
    setLoadingOlder(false);
    if (!result.ok) return;
    const element = list.current;
    if (element) keepBelow.current = element.scrollHeight - element.scrollTop;
    setMessages((current) => merge(current, result.data.messages));
    setHasOlder(result.data.hasMore);
  }

  async function deliver(message: Outgoing) {
    noteActivity();
    const result = await call<ThreadMessage>(`${api}/messages`, {
      body: message.body,
      clientId: message.clientId,
    });
    if (result.ok) {
      setMessages((current) => merge(current, [result.data]));
      setOutgoing((current) =>
        current.filter((item) => item.clientId !== message.clientId),
      );
    } else {
      setOutgoing((current) =>
        current.map((item) =>
          item.clientId === message.clientId
            ? { ...item, error: result.error }
            : item,
        ),
      );
    }
  }

  function send() {
    const body = draft.trim();
    if (!body) return;
    const message: Outgoing = {
      clientId: crypto.randomUUID(),
      body,
      sentAt: new Date().toISOString(),
      error: null,
    };
    atEnd.current = true;
    setOutgoing((current) => [...current, message]);
    setDraft("");
    input.current?.focus();
    void deliver(message);
  }

  function retry(message: Outgoing) {
    setOutgoing((current) =>
      current.map((item) =>
        item.clientId === message.clientId ? { ...item, error: null } : item,
      ),
    );
    void deliver(message);
  }

  // A poll can bring a message back before its own request has answered.
  const arrived = new Set(messages.map((message) => message.clientId));
  const waiting = outgoing.filter((item) => !arrived.has(item.clientId));
  const lastMine = messages.findLast((message) => message.from === "mine");
  const seen =
    lastMine && seenUpTo !== null && seenUpTo >= lastMine.seq
      ? lastMine.seq
      : null;

  return (
    <>
      <div
        ref={list}
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          atEnd.current = scrollHeight - scrollTop - clientHeight < 80;
        }}
        tabIndex={0}
        role="log"
        aria-label={t("with", { name: other.name })}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset sm:px-6"
      >
        <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-end">
          {hasOlder && (
            <button
              type="button"
              onClick={loadOlder}
              disabled={loadingOlder}
              className="mx-auto mb-4 rounded-full border bg-card px-4 py-1.5 text-sm font-semibold hover:bg-secondary disabled:opacity-50"
            >
              {t(loadingOlder ? "loading" : "earlier")}
            </button>
          )}

          {messages.map((message, index) => {
            const before = messages[index - 1];
            const after = messages[index + 1];
            const day = dayLabel(message.sentAt, timeZone, locale);
            const newDay =
              !before || dayLabel(before.sentAt, timeZone, locale) !== day;
            const joins = (a: ThreadMessage, b: ThreadMessage) =>
              a.from === b.from &&
              Date.parse(b.sentAt) - Date.parse(a.sentAt) < GROUP_MS &&
              dayLabel(a.sentAt, timeZone, locale) ===
                dayLabel(b.sentAt, timeZone, locale);
            const first = !before || !joins(before, message);
            const last = !after || !joins(message, after);
            const mine = message.from === "mine";
            return (
              <Fragment key={message.id}>
                {newDay && (
                  <p className="my-4 text-center text-xs font-semibold text-muted-foreground first-letter:uppercase first:mt-0">
                    {day}
                  </p>
                )}
                {message.from === "system" ? (
                  <p className="mx-auto my-3 max-w-md rounded-2xl bg-secondary px-4 py-2 text-center text-sm text-balance text-muted-foreground">
                    {message.body}
                  </p>
                ) : (
                  <div
                    className={cn(
                      "flex items-end gap-2",
                      first ? "mt-3" : "mt-0.5",
                      mine ? "justify-end pl-12" : "pr-12",
                    )}
                  >
                    {!mine &&
                      (last ? (
                        <Avatar
                          photo={other.photo}
                          initials={other.initials}
                          tone={other.tone}
                          className="mb-5 size-8 text-xs"
                        />
                      ) : (
                        <span aria-hidden className="w-8 shrink-0" />
                      ))}
                    <div className="min-w-0">
                      <span className="sr-only">
                        {t("from", {
                          name: mine ? tSwaps("you") : other.name,
                        })}
                      </span>
                      <Bubble mine={mine} first={first} last={last}>
                        {message.body}
                      </Bubble>
                      {message.redacted && mine && (
                        <p className="mt-1 text-right text-xs text-muted-foreground">
                          {t("hidden")}
                        </p>
                      )}
                      {last && (
                        <p
                          className={cn(
                            "mt-1 px-1 text-xs text-muted-foreground tabular-nums",
                            mine && "text-right",
                          )}
                        >
                          {seen === message.seq
                            ? t("seen", {
                                time: timeLabel(
                                  message.sentAt,
                                  timeZone,
                                  locale,
                                ),
                              })
                            : timeLabel(message.sentAt, timeZone, locale)}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </Fragment>
            );
          })}

          {waiting.map((message) => (
            <div key={message.clientId} className="mt-3 pl-12">
              <Bubble mine first last faded={!message.error}>
                {message.body}
              </Bubble>
              {message.error ? (
                <p
                  role="alert"
                  className="mt-1 flex flex-wrap items-center justify-end gap-x-2 text-xs text-destructive"
                >
                  {t("notSent", {
                    reason:
                      message.error === "offline"
                        ? tErrors("connection")
                        : message.error === "general"
                          ? tErrors("general")
                          : message.error,
                  })}
                  <button
                    type="button"
                    onClick={() => retry(message)}
                    className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                  >
                    <RotateCcw className="size-3" aria-hidden /> {t("tryAgain")}
                  </button>
                </p>
              ) : (
                <p className="mt-1 px-1 text-right text-xs text-muted-foreground">
                  {t("sending")}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="border-t bg-card px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6">
        {blocked ? (
          <p className="mx-auto max-w-2xl py-2 text-center text-sm text-muted-foreground">
            {t("blocked", { name: other.name })}
          </p>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
            className="mx-auto max-w-2xl"
          >
            <div className="flex items-end gap-2 rounded-2xl border border-input bg-card p-1.5 pl-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
              <textarea
                ref={input}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  // Enter sends with a keyboard; on a touch screen it's the
                  // only way to start a new line.
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing &&
                    window.matchMedia("(pointer: fine)").matches
                  ) {
                    event.preventDefault();
                    send();
                  }
                }}
                rows={1}
                maxLength={MESSAGE_MAX}
                aria-label={t("messageTo", { name: other.name })}
                placeholder={t("writeTo", { name: other.name })}
                className="field-sizing-content max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-base leading-6 outline-none placeholder:text-muted-foreground"
              />
              <button
                type="submit"
                aria-label={t("send")}
                disabled={!draft.trim()}
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:bg-secondary disabled:text-muted-foreground"
              >
                <ArrowUp className="size-5" aria-hidden />
              </button>
            </div>
            {!contactsOpen && (
              <p className="mt-2 flex items-start justify-center gap-1.5 text-xs text-muted-foreground">
                <ShieldCheck
                  className="size-4 shrink-0 text-success"
                  aria-hidden
                />
                {t("hiddenHint")}
              </p>
            )}
          </form>
        )}
      </div>
    </>
  );
}
