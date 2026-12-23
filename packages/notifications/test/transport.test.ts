import { afterEach, describe, expect, it, vi } from "vitest";
import {
  memoryTransport,
  resendTransport,
  transportFromEnv,
  type EmailMessage,
} from "../src";

const message: EmailMessage = {
  to: "ana@gmail.com",
  from: "Swapyx <hello@swapyx.com>",
  subject: "Hello",
  text: "Hi",
  html: "<p>Hi</p>",
  headers: { "List-Unsubscribe": "<https://swapyx.test/u>" },
  tags: { template: "account_email" },
  idempotencyKey: "row-1",
};

const answer = (status: number, body: unknown) =>
  vi.fn<typeof fetch>(async () => Response.json(body, { status }));

afterEach(() => vi.unstubAllGlobals());

describe("sending through Resend", () => {
  it("passes the e-mail on, with a key against sending twice", async () => {
    const fetch = answer(200, { id: "re-1" });
    vi.stubGlobal("fetch", fetch);
    expect(await resendTransport("key").send(message)).toEqual({
      messageId: "re-1",
    });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(init!.headers).toMatchObject({
      Authorization: "Bearer key",
      "Idempotency-Key": "row-1",
    });
    expect(JSON.parse(init!.body as string)).toEqual({
      from: message.from,
      to: ["ana@gmail.com"],
      subject: "Hello",
      text: "Hi",
      html: "<p>Hi</p>",
      headers: message.headers,
      tags: [{ name: "template", value: "account_email" }],
    });
  });

  it("throws when Resend refuses, so the e-mail is tried again", async () => {
    vi.stubGlobal("fetch", answer(429, { message: "Daily limit reached" }));
    await expect(resendTransport("key").send(message)).rejects.toThrow(
      "Resend refused the e-mail (429): Daily limit reached",
    );
  });

  it.each(["ana@example.com", "x@mail.example.org", "x@swapyx.test"])(
    "never sends to a test address: %s",
    async (to) => {
      const fetch = answer(200, { id: "re-1" });
      vi.stubGlobal("fetch", fetch);
      const fallback = memoryTransport();
      await resendTransport("key", fallback).send({ ...message, to });
      expect(fetch).not.toHaveBeenCalled();
      expect(fallback.sent).toHaveLength(1);
    },
  );

  it("does send to a real domain that only looks like one", async () => {
    const fetch = answer(200, { id: "re-1" });
    vi.stubGlobal("fetch", fetch);
    await resendTransport("key").send({ ...message, to: "x@myexample.com" });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("needs its key", () => {
    expect(() => transportFromEnv({ EMAIL_PROVIDER: "resend" })).toThrow(
      "RESEND_API_KEY",
    );
    expect(
      transportFromEnv({ EMAIL_PROVIDER: "resend", RESEND_API_KEY: "k" }).name,
    ).toBe("resend");
  });
});
