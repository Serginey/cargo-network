import { getTranslations } from "next-intl/server";
import { formatDay } from "@/lib/board";
import type { Place } from "@/lib/places";

export type PostRow = {
  id: string; kind: "truck" | "load"; from_place: string; to_place: string; to_places: string[];
  shipping_lines: string[]; sizes: string[]; container_state: "empty" | "loaded" | "none";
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
  // older rows carry only to_place; newer ones list every destination
  const destinations = (p.to_places?.length ? p.to_places : [p.to_place]).map(name);
  const to = destinations.join(" / ");
  const trucks = l.board("trucks", { count: p.trucks_count });
  const state = l.states(p.container_state);
  // a no-container post has no sizes: show the state instead so the line is never blank
  const sizes = p.sizes.length ? p.sizes.join(" / ") : state;
  const lines = p.shipping_lines.map((x) => l.lines(x)).join(", ");
  const date = formatDay(p.available_on, locale);
  const summary = l.post("summary", { from, to, trucks, sizes, lines, date });
  return { from, to, destinations, trucks, sizes, lines, date, summary, state };
}
