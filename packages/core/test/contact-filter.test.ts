import { describe, expect, it } from "vitest";
import { HIDDEN, redactContactInfo } from "../src/contact-filter";

describe("redactContactInfo", () => {
  it.each([
    ["Write me at ana.pop@gmail.com", "e-mail"],
    ["ana.pop (at) gmail (dot) com", "spelled-out e-mail"],
    ["Call +40 744 123 456 anytime", "phone with spaces"],
    ["my number is 0744-123-456", "phone with dashes"],
    ["(0744) 123.456", "phone with brackets and dots"],
    ["see https://example.com/flat", "link"],
    ["it's on airbnb.com too", "bare domain"],
    ["www.myflat.ro", "www link"],
    ["find me @ana_travels", "handle"],
    ["WhatsApp: 0744123456", "messaging app with number"],
    ["telegram @anapop", "messaging app with handle"],
  ])("hides %s (%s)", (text) => {
    const result = redactContactInfo(text);
    expect(result.redacted).toBe(true);
    expect(result.text).toContain(HIDDEN);
  });

  it.each([
    "Can we swap from 2027-03-01 to 2027-04-12?",
    "Dates 01.03.2027 work for me",
    "We'd come 1/3 - 12/4",
    "The flat is 85 m2, 3rd floor, Wi-Fi is 500 Mbps",
    "It costs 1200 points for 24 nights",
    "Flat 12, building B, I have 2 kids aged 7 and 10",
    "I use WhatsApp a lot but let's talk here",
    "Meet at 18:30 on 12.03",
  ])("keeps ordinary text: %s", (text) => {
    expect(redactContactInfo(text)).toEqual({ text, redacted: false });
  });

  it("hides only the contact part", () => {
    const result = redactContactInfo("Great! Mail me: a@b.io, thanks");
    expect(result.text).toBe(`Great! Mail me: ${HIDDEN}, thanks`);
  });
});
