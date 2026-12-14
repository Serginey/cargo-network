import { z } from "zod";

export const KINDS = ["truck", "load"] as const;
export const LINES = ["CMA_CGM", "PIL", "MAERSK", "MSC", "OTHER", "NONE"] as const;
export const SIZES = ["20ft", "40ft"] as const;
export const STATES = ["empty", "loaded", "none"] as const;
export const PAGE_SIZE = 20;
export const MAX_DESTINATIONS = 3;

export type Kind = (typeof KINDS)[number];

const placeCode = /^[a-z0-9_]{1,40}$/;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const pick = <T extends readonly string[]>(list: T, v: string | undefined): T[number] | undefined =>
  v && (list as readonly string[]).includes(v) ? (v as T[number]) : undefined;

export type Filters = {
  kind: Kind;
  from?: string;
  to?: string;
  line?: (typeof LINES)[number];
  size?: (typeof SIZES)[number];
  date?: string;
  cursor?: { createdAt: string; id: string };
};

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const cursorRe = /^(\d{4}-\d{2}-\d{2}T[0-9:.]+(?:Z|[+-]\d{2}:\d{2}))\|([0-9a-f-]{36})$/i;

/** Read filters from URL params. Anything invalid is ignored, never an error. */
export function parseFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const from = first(sp.from);
  const to = first(sp.to);
  const date = first(sp.date);
  const cur = cursorRe.exec(first(sp.cursor) ?? "");
  return {
    kind: pick(KINDS, first(sp.kind)) ?? "truck",
    from: from && placeCode.test(from) ? from : undefined,
    to: to && placeCode.test(to) ? to : undefined,
    line: pick(LINES, first(sp.line)),
    size: pick(SIZES, first(sp.size)),
    date: date && isoDate.test(date) && !Number.isNaN(Date.parse(date)) ? date : undefined,
    cursor: cur ? { createdAt: cur[1], id: cur[2] } : undefined,
  };
}

/**
 * A post as the form sends it. `to` is 1..3 distinct destinations ("Rwanda, Bukavu or Goma").
 * A "none" container state means loose cargo or a flatbed: sizes and lines are then dropped.
 */
export const postSchema = z.object({
  kind: z.enum(KINDS),
  from: z.string().regex(placeCode),
  to: z.array(z.string().regex(placeCode)).min(1).max(MAX_DESTINATIONS),
  lines: z.array(z.enum(LINES)).max(6),
  sizes: z.array(z.enum(SIZES)).max(2),
  state: z.enum(STATES),
  trucks: z.coerce.number().int().min(1).max(50),
  date: z.string().regex(isoDate),
  note: z
    .string()
    .trim()
    .max(140)
    .refine((v) => !/(https?:\/\/|www\.|\.(com|net|org|rw|tz|ke|ug|cd|co)\b)/i.test(v), "link")
    .refine((v) => !/\d[\d ().-]{7,}\d/.test(v), "phone"),
})
  .refine((v) => !v.to.includes(v.from), { path: ["to"], message: "same" })
  .refine((v) => new Set(v.to).size === v.to.length, { path: ["to"], message: "repeated" })
  .refine((v) => v.state === "none" || (v.sizes.length >= 1 && v.lines.length >= 1), { path: ["sizes"], message: "required" })
  .transform((v) => (v.state === "none" ? { ...v, sizes: [], lines: ["NONE" as const] } : v));

/** Today as YYYY-MM-DD in Africa/Kigali (UTC+2), the default for new posts. */
export function todayKigali(now = new Date()): string {
  return new Date(now.getTime() + 2 * 3600_000).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function formatDay(day: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${day}T00:00:00Z`));
}

/** "3 h ago" style age, using the browser-independent Intl API. */
export function formatAge(iso: string, locale: string, now = Date.now()): string {
  const secs = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  if (secs < 3600) return rtf.format(-Math.max(1, Math.floor(secs / 60)), "minute");
  if (secs < 86400) return rtf.format(-Math.floor(secs / 3600), "hour");
  return rtf.format(-Math.floor(secs / 86400), "day");
}

/** Wrapped so components can read the clock after `await io()` without tripping the purity lint. */
export const nowMs = () => Date.now();

export function daysLeft(iso: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((Date.parse(iso) - now) / 86_400_000));
}

/** Day number and short month for the calendar tile on cards. */
export function dayParts(day: string, locale: string): { d: string; m: string } {
  const date = new Date(`${day}T00:00:00Z`);
  return {
    d: String(date.getUTCDate()),
    m: new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(date),
  };
}
