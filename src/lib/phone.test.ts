import { describe, expect, it } from "vitest";
import { normalizePhone, toWaDigits } from "./phone";

describe("normalizePhone", () => {
  it("accepts international format", () => {
    expect(normalizePhone("+250 788 123 456", "250")).toBe("+250788123456");
  });
  it("accepts 00 prefix", () => {
    expect(normalizePhone("00255712345678", "250")).toBe("+255712345678");
  });
  it("adds the default country to local numbers", () => {
    expect(normalizePhone("0788123456", "250")).toBe("+250788123456");
    expect(normalizePhone("0712345678", "254")).toBe("+254712345678");
  });
  it("accepts a local number typed without the leading 0", () => {
    expect(normalizePhone("788123456", "250")).toBe("+250788123456");
    expect(normalizePhone("712345678", "255")).toBe("+255712345678");
  });
  it("rejects other countries", () => {
    expect(normalizePhone("+14155550123", "250")).toBeNull();
    expect(normalizePhone("+27821234567", "250")).toBeNull();
  });
  it("rejects wrong length and junk", () => {
    expect(normalizePhone("+25078812345", "250")).toBeNull();
    expect(normalizePhone("hello", "250")).toBeNull();
    expect(normalizePhone("", "250")).toBeNull();
  });
});

describe("toWaDigits", () => {
  it("strips the plus", () => {
    expect(toWaDigits("+250788123456")).toBe("250788123456");
  });
});
