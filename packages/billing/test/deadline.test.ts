import { describe, expect, it } from "vitest";
import { unusedPart, withdrawalDeadline } from "../src";

const last = (from: string) => withdrawalDeadline(new Date(from)).lastDay;

describe("the 14 days to withdraw", () => {
  it("don't count the day of the purchase", () => {
    // A Tuesday, to a Tuesday.
    expect(last("2027-02-02T10:00:00Z")).toBe("2027-02-16");
  });

  it("end when the last day is over in all of the EU", () => {
    const { endsAt } = withdrawalDeadline(new Date("2027-02-02T10:00:00Z"));
    expect(endsAt.toISOString()).toBe("2027-02-17T01:00:00.000Z");
  });

  it("move from a weekend to Monday", () => {
    expect(last("2027-02-06T10:00:00Z")).toBe("2027-02-22");
    expect(last("2027-02-07T10:00:00Z")).toBe("2027-02-22");
  });

  it("move past public holidays, fixed and around Easter", () => {
    // 25 December 2026 is a Friday, the 26th a Saturday.
    expect(last("2026-12-11T10:00:00Z")).toBe("2026-12-28");
    // 1 January 2027 is a Friday.
    expect(last("2026-12-18T10:00:00Z")).toBe("2027-01-04");
    // Orthodox Easter: 2 May 2027. Good Friday is 30 April.
    expect(last("2027-04-16T10:00:00Z")).toBe("2027-05-04");
    // Whit Monday: 21 June 2027.
    expect(last("2027-06-07T10:00:00Z")).toBe("2027-06-22");
    // 12 April 2026, and 16 April 2028.
    expect(last("2026-03-30T10:00:00Z")).toBe("2026-04-14");
    expect(last("2028-04-03T10:00:00Z")).toBe("2028-04-18");
  });

  it("are the member's day when it is past midnight in Romania", () => {
    expect(last("2027-02-01T22:30:00Z")).toBe("2027-02-16");
  });
});

describe("what goes back of a membership", () => {
  const month = {
    start: new Date("2027-02-01T12:00:00Z"),
    end: new Date("2027-03-01T12:00:00Z"),
  };
  it("is everything on the first day", () => {
    expect(unusedPart(900, month, new Date("2027-02-02T11:59:00Z"))).toBe(900);
  });
  it("leaves out whole days used, rounded for the member", () => {
    // 28 days, 5 used: 739.28…
    expect(unusedPart(900, month, new Date("2027-02-06T13:00:00Z"))).toBe(740);
  });
  it("is never less than nothing", () => {
    expect(unusedPart(900, month, new Date("2027-04-01T12:00:00Z"))).toBe(0);
  });
});
