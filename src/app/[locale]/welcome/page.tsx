import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { ROLES } from "@/lib/validators";
import { createClient } from "@/lib/supabase/server";
import { saveProfile } from "./actions";

async function Form({ locale, searchParams }: { locale: string; searchParams: Promise<{ error?: string }> }) {
  const t = await getTranslations("welcome");
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirect({ href: "/signin", locale });
  const { data: profile } = await supabase.from("profiles").select("full_name, company, role, language").eq("id", user.id).maybeSingle();
  const { data: whatsapp } = await supabase.rpc("get_my_whatsapp");
  const input = "rounded border p-3";
  return (
    <form action={saveProfile} className="mt-6 flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <label className="flex flex-col gap-1"><span>{t("name")}</span>
        <input name="full_name" required minLength={2} maxLength={80} defaultValue={profile?.full_name ?? ""} autoComplete="name" className={input} /></label>
      <label className="flex flex-col gap-1"><span>{t("company")}</span>
        <input name="company" maxLength={80} defaultValue={profile?.company ?? ""} className={input} /></label>
      <label className="flex flex-col gap-1"><span>{t("role")}</span>
        <select name="role" required defaultValue={profile?.role ?? ""} className={input}>
          <option value="" disabled>—</option>
          {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
        </select></label>
      <label className="flex flex-col gap-1"><span>{t("whatsapp")}</span>
        <input name="whatsapp" type="tel" inputMode="tel" required defaultValue={whatsapp ?? (user.phone ? `+${user.phone}` : "")} className={input} /></label>
      <label className="flex flex-col gap-1"><span>{t("language")}</span>
        <select name="language" defaultValue={profile?.language ?? locale} className={input}>
          <option value="rw">Kinyarwanda</option><option value="sw">Kiswahili</option><option value="en">English</option>
        </select></label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" required className="mt-1" /><span>{t("consent")}</span></label>
      {error && <p role="alert" className="text-red-700">{t("error")}</p>}
      <button className="rounded bg-foreground p-3 text-background">{t("save")}</button>
    </form>
  );
}

export default async function WelcomePage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("welcome");
  return (
    <main className="mx-auto max-w-md p-4">
      <h1 className="text-xl font-semibold">{t("title")}</h1>
      <Suspense><Form locale={locale} searchParams={searchParams} /></Suspense>
    </main>
  );
}
