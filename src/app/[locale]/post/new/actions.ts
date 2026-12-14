"use server";

import { redirect } from "@/i18n/navigation";
import { postSchema } from "@/lib/board";
import { createClient } from "@/lib/supabase/server";

const ERRORS: Record<string, string> = {
  P0001: "limit", P0002: "duplicate", P0003: "slow", "23514": "invalid", "22023": "invalid", "23503": "invalid",
};

export async function createPost(formData: FormData) {
  const locale = String(formData.get("locale") ?? "rw");
  const kindRaw = formData.get("kind") === "load" ? "load" : "truck";
  const back = (err: string) => redirect({ href: `/post/new?type=${kindRaw}&error=${err}`, locale });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirect({ href: "/signin", locale });

  const parsed = postSchema.safeParse({
    kind: kindRaw,
    from: formData.get("from"),
    // one required destination plus optional extra ones; blanks are the unused selects
    to: formData.getAll("to").filter((v) => v !== ""),
    lines: formData.getAll("lines"),
    sizes: formData.getAll("sizes"),
    state: formData.get("state"),
    trucks: formData.get("trucks"),
    date: formData.get("date"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return back("invalid");

  const v = parsed.data;
  const { data: id, error } = await supabase.rpc("create_post", {
    p_kind: v.kind, p_from: v.from, p_to: v.to, p_lines: v.lines, p_sizes: v.sizes,
    p_state: v.state, p_trucks: v.trucks, p_date: v.date, p_note: v.note,
  });
  if (error) {
    if (error.code === "28000") return redirect({ href: "/welcome", locale });
    return back(ERRORS[error.code] ?? "failed");
  }
  return redirect({ href: `/p/${id}`, locale });
}
