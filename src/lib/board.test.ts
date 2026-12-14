import { describe, expect, it } from "vitest";
import { addDays, parseFilters, postSchema, todayKigali } from "./board";

describe("parseFilters", () => {
  it("defaults to trucks and ignores junk", () => {
    const f = parseFilters({ kind: "banana", from: "Kigali!", line: "XYZ", size: "99ft", date: "tomorrow", cursor: "x" });
    expect(f).toEqual({ kind: "truck", from: undefined, to: undefined, line: undefined, size: undefined, date: undefined, cursor: undefined });
  });
  it("accepts valid values", () => {
    const f = parseFilters({
      kind: "load", from: "kigali", to: "dar_es_salaam", line: "PIL", size: "40ft", date: "2026-12-12",
      cursor: "2026-12-08T10:00:00.123+00:00|00000000-0000-0000-0000-0000000000a1",
    });
    expect(f.kind).toBe("load");
    expect(f.line).toBe("PIL");
    expect(f.cursor?.id).toBe("00000000-0000-0000-0000-0000000000a1");
  });
  it("takes the first of repeated params", () => {
    expect(parseFilters({ kind: ["load", "truck"] }).kind).toBe("load");
  });
});

describe("postSchema", () => {
  const ok = { kind: "truck", from: "kigali", to: ["goma"], lines: ["PIL"], sizes: ["20ft", "40ft"], state: "empty", trucks: "2", date: "2026-12-10", note: "Ready now" };
  it("accepts a good post", () => expect(postSchema.safeParse(ok).success).toBe(true));
  it("rejects same from and to", () => expect(postSchema.safeParse({ ...ok, to: ["kigali"] }).success).toBe(false));
  it("accepts up to three distinct destinations", () => {
    expect(postSchema.safeParse({ ...ok, to: ["kigali_x", "bukavu", "goma"] }).success).toBe(true);
    expect(postSchema.safeParse({ ...ok, to: ["goma", "goma"] }).success).toBe(false);
    expect(postSchema.safeParse({ ...ok, to: ["a", "b", "c", "d"] }).success).toBe(false);
    expect(postSchema.safeParse({ ...ok, to: [] }).success).toBe(false);
    expect(postSchema.safeParse({ ...ok, to: ["goma", "kigali"] }).success).toBe(false);
  });
  it("drops sizes and lines for a no-container post", () => {
    const r = postSchema.safeParse({ ...ok, state: "none", sizes: [], lines: [] });
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({ sizes: [], lines: ["NONE"] });
    const r2 = postSchema.safeParse({ ...ok, state: "none" });
    expect(r2.data).toMatchObject({ sizes: [], lines: ["NONE"] });
  });
  it("rejects links and phone numbers in the note", () => {
    expect(postSchema.safeParse({ ...ok, note: "see www.x.com" }).success).toBe(false);
    expect(postSchema.safeParse({ ...ok, note: "call 0788 123 456" }).success).toBe(false);
  });
  it("rejects empty size list for a container post and too many trucks", () => {
    expect(postSchema.safeParse({ ...ok, sizes: [] }).success).toBe(false);
    expect(postSchema.safeParse({ ...ok, lines: [] }).success).toBe(false);
    expect(postSchema.safeParse({ ...ok, trucks: "51" }).success).toBe(false);
  });
});

describe("dates", () => {
  it("uses Kigali's day", () => expect(todayKigali(new Date("2026-12-08T23:30:00Z"))).toBe("2026-12-09"));
  it("adds days across a month", () => expect(addDays("2026-12-30", 3)).toBe("2027-01-02"));
});
