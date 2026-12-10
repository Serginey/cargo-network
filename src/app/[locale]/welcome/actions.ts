"use server";

import { redirect } from "@/i18n/navigation";
import { normalizePhone } from "@/lib/phone";
import { profileSchema } from "@/lib/validators";
import { createClient } from "@/lib/supabase/server";

export async function saveProfile(formData: FormData) {
  const locale = String(formData.get("locale") ?? "rw");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirect({ href: "/signin", locale });

  const parsed = profileSchema.safeParse({
    full_name: formData.get("full_name"),
    company: formData.get("company") ?? "",
    role: formData.get("role"),
    language: formData.get("language"),
    consent: formData.get("consent") ?? undefined,
  });
  const whatsapp = normalizePhone(String(formData.get("whatsapp") ?? ""), String(formData.get("dial") ?? "250"));
  if (!parsed.success || !whatsapp) return redirect({ href: "/welcome?error=invalid", locale });

  const { full_name, company, role, language } = parsed.data;
  // Not an upsert: column grants let browsers insert id, but never update it.
  const { data: existing } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  const { error } = existing
    ? await supabase.from("profiles").update({ full_name, company, role, language }).eq("id", user.id)
    : await supabase.from("profiles").insert({ id: user.id, full_name, company, role, language });
  if (error) return redirect({ href: "/welcome?error=failed", locale });
  const { error: e2 } = await supabase.rpc("set_my_whatsapp", { p_number: whatsapp });
  if (e2) return redirect({ href: "/welcome?error=failed", locale });

  return redirect({ href: "/", locale: parsed.data.language });
}
