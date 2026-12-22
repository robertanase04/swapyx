import { expect, it } from "vitest";
import { missingPointsPrice, stayPoints } from "./points";

it("adds a 10% fee the host doesn't get", () => {
  expect(stayPoints(500, 7)).toEqual({
    hostEarns: 3500,
    fee: 350,
    total: 3850,
  });
});

it("prices missing points in two steps", () => {
  expect(missingPointsPrice(550, 550)).toBe(4070);
  expect(missingPointsPrice(550, 110)).toBe(550);
  expect(missingPointsPrice(550, 111)).toBe(558);
  expect(missingPointsPrice(550, 1)).toBe(50);
});
