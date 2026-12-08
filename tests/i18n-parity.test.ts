import { describe, expect, it } from "vitest";
import rw from "../messages/rw.json";
import sw from "../messages/sw.json";
import en from "../messages/en.json";

function keys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object"
      ? keys(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );
}

describe("i18n parity", () => {
  const base = keys(en).sort();
  it.each([["rw", rw], ["sw", sw]])("%s has exactly the English keys", (_n, msgs) => {
    expect(keys(msgs).sort()).toEqual(base);
  });
  it("no empty strings", () => {
    for (const m of [rw, sw, en]) {
      for (const k of keys(m)) {
        const v = k.split(".").reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], m);
        expect(String(v).trim().length).toBeGreaterThan(0);
      }
    }
  });
});
