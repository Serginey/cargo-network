import { cacheLife } from "next/cache";
import { createAnonClient } from "@/lib/supabase/anon";

export type Place = { code: string; country: string; name: string; kind: string; sort: number };

/** The corridor places list. Changes rarely, so it is cached. */
export async function getPlaces(): Promise<Place[]> {
  "use cache";
  cacheLife("hours");
  const { data } = await createAnonClient()
    .from("places").select("code, country, name, kind, sort").order("sort").order("name");
  return (data ?? []) as Place[];
}
