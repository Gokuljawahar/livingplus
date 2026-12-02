import { describe, expect, it } from "bun:test";
import {
  cleanVibeAnswers,
  isStrongPassword,
  isValidPhone,
  isValidUpiId,
  isYearMonth,
  vibeMatch,
} from "./index";

describe("@livingplus-app/shared", () => {
  it("validates phone numbers, UPI IDs, billing months, and passwords", () => {
    expect(isValidPhone("9876543210")).toBe(true);
    expect(isValidPhone("12345")).toBe(false);
    expect(isValidUpiId("sunrisepg@okicici")).toBe(true);
    expect(isValidUpiId("invalid-upi")).toBe(false);
    expect(isYearMonth("2026-12")).toBe(true);
    expect(isYearMonth("2026/12")).toBe(false);
    expect(isStrongPassword("Living@123")).toBe(true);
    expect(isStrongPassword("weak")).toBe(false);
  });

  it("cleans and scores VibeCheck answers", () => {
    const cleaned = cleanVibeAnswers({ sleep: 1, noise: 0, invalidKey: 2, outOfRange: 5 });
    expect(cleaned).toEqual({ sleep: 1, noise: 0 });

    const match = vibeMatch(cleaned!, [{ sleep: 1, noise: 0 }]);
    expect(match.score).toBe(100);
    expect(match.compared).toBe(1);
  });
});
