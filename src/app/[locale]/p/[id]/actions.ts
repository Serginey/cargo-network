"use server";

import { redirect as externalRedirect } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { describePost, getLabels, type PostRow } from "@/lib/describe";
import { getPlaces } from "@/lib/places";
import { createClient } from "@/lib/supabase/server";
import { contactUrl, postUrl } from "@/lib/whatsapp";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ids(formData: FormData) {
  const locale = String(formData.get("locale") ?? "rw");
  const id = String(formData.get("id") ?? "");
  return { locale, id, valid: UUID.test(id) };
}

/** Reveal the poster's WhatsApp number (logged, rate limited) and open the chat. */
export async function contactPoster(formData: FormData) {
  const { locale, id, valid } = ids(formData);
  if (!valid) return redirect({ href: "/", locale });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirect({ href: "/signin", locale });

  const { data: number, error } = await supabase.rpc("reveal_contact", { p_post_id: id });
  if (error || !number) {
    if (error?.code === "28000") return redirect({ href: "/welcome", locale });
    return redirect({ href: `/p/${id}?error=${error?.code === "P0003" ? "slow" : "contact"}`, locale });
  }

  const [{ data: row }, places, labels] = await Promise.all([
    supabase.from("board_posts").select("*").eq("id", id).maybeSingle(),
    getPlaces(), getLabels(locale),
  ]);
  const byCode = new Map(places.map((p) => [p.code, p]));
  const summary = row ? describePost(row as PostRow, byCode, labels, locale).summary : "";
  const text = labels.post("contactMessage", { summary, url: postUrl(locale, id) });
  return externalRedirect(contactUrl(number, text));
}

/** The owner marks their own live post as found. The database refuses anyone else. */
export async function markFound(formData: FormData) {
  const { locale, id, valid } = ids(formData);
  if (!valid) return redirect({ href: "/", locale });
  const supabase = await createClient();
  const { error } = await supabase.from("posts").update({ status: "found" }).eq("id", id);
  if (error) return redirect({ href: `/p/${id}?error=contact`, locale });
  return redirect({ href: "/", locale });
}
