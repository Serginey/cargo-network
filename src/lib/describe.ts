import { getTranslations } from "next-intl/server";
import { formatDay } from "@/lib/board";
import type { Place } from "@/lib/places";

export type PostRow = {
  id: string; kind: "truck" | "load"; from_place: string; to_place: string;
  shipping_lines: string[]; sizes: string[]; container_state: "empty" | "loaded";
  trucks_count: number; available_on: string; note: string | null;
  created_at: string; expires_at: string; owner_id: string;
  owner_name: string; owner_company: string | null; owner_role: string;
};

export async function getLabels(locale: string) {
  const [board, post, places, lines, states, roles] = await Promise.all(
    ["board", "post", "places", "lines", "states", "roles"].map((namespace) =>
      getTranslations({ locale, namespace })),
  );
  return { board, post, places, lines, states, roles };
}
export type Labels = Awaited<ReturnType<typeof getLabels>>;

export function describePost(p: PostRow, byCode: Map<string, Place>, l: Labels, locale: string) {
  const name = (code: string) => {
    const pl = byCode.get(code);
    if (!pl) return code;
    return pl.kind === "other"
      ? l.places("other", { country: l.places(`countries.${pl.country}`) })
      : pl.name;
  };
  const from = name(p.from_place);
  const to = name(p.to_place);
  const trucks = l.board("trucks", { count: p.trucks_count });
  const sizes = p.sizes.join(" / ");
  const lines = p.shipping_lines.map((x) => l.lines(x)).join(", ");
  const date = formatDay(p.available_on, locale);
  const summary = l.post("summary", { from, to, trucks, sizes, lines, date });
  return { from, to, trucks, sizes, lines, date, summary, state: l.states(p.container_state) };
}
