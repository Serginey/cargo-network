"use server";

import { redirect } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signOut(formData: FormData) {
  const locale = String(formData.get("locale") ?? "rw");
  const supabase = await createClient();
  await supabase.auth.signOut();
  return redirect({ href: "/", locale });
}
