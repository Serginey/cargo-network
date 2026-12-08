import { describe, expect, it } from "vitest";
import { otpSchema, profileSchema } from "./validators";

const ok = { full_name: "Jean Paul", company: "", role: "broker", language: "rw", consent: "on" };

describe("profileSchema", () => {
  it("accepts a valid profile and turns empty company into null", () => {
    const r = profileSchema.parse(ok);
    expect(r.company).toBeNull();
  });
  it("rejects short names, bad roles, missing consent", () => {
    expect(profileSchema.safeParse({ ...ok, full_name: "J" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, role: "admin" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...ok, consent: undefined }).success).toBe(false);
  });
});

describe("otpSchema", () => {
  it("needs exactly six digits", () => {
    expect(otpSchema.safeParse("123456").success).toBe(true);
    expect(otpSchema.safeParse("12345").success).toBe(false);
    expect(otpSchema.safeParse("12345a").success).toBe(false);
  });
});
