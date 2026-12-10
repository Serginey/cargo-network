import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { ROLES } from "@/lib/validators";
import { COUNTRIES } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { AuthShell } from "@/components/AuthShell";
import { ErrorNotice } from "@/components/Notice";
import { User } from "@/components/Icons";
import { SubmitButton } from "@/components/SubmitButton";
import { saveProfile } from "./actions";

async function Form({ locale, searchParams }: { locale: string; searchParams: Promise<{ error?: string }> }) {
  const t = await getTranslations("welcome");
  const ta = await getTranslations("auth");
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirect({ href: "/signin", locale });
  const { data: profile } = await supabase.from("profiles").select("full_name, company, role, language").eq("id", user.id).maybeSingle();
  const { data: whatsapp } = await supabase.rpc("get_my_whatsapp");
  const current = profile?.role ?? "";
  // Split a saved number (+250788123456) into its country and the local part.
  const saved = (whatsapp ?? (user.phone ? `+${user.phone}` : "")).replace(/\D/g, "");
  const country = COUNTRIES.find((c) => saved.startsWith(c.dial));
  const dial = country?.dial ?? "250";
  const local = country ? saved.slice(country.dial.length) : saved;
  return (
    <form action={saveProfile} className="mt-6 flex flex-col gap-5">
      <input type="hidden" name="locale" value={locale} />
      <label><span className="label">{t("name")}</span>
        <input name="full_name" required minLength={2} maxLength={80} defaultValue={profile?.full_name ?? ""} autoComplete="name" className="field" /></label>
      <label><span className="label">{t("company")}</span>
        <input name="company" maxLength={80} defaultValue={profile?.company ?? ""} className="field" /></label>
      <fieldset>
        <legend className="label">{t("role")}</legend>
        <div className="flex flex-wrap gap-2">
          {ROLES.map((r) => (
            <label key={r} className="chip">
              <input type="radio" name="role" value={r} required defaultChecked={current === r} />
              <span>{t(`roles.${r}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <span className="label">{t("whatsapp")}</span>
        <div className="flex gap-2">
          <select name="dial" aria-label={ta("country")} defaultValue={dial} className="field w-auto shrink-0">
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.dial}>{ta(`countries.${c.code}`)} (+{c.dial})</option>
            ))}
          </select>
          <input name="whatsapp" type="tel" inputMode="tel" autoComplete="tel-national" required placeholder="788 123 456" defaultValue={local} className="field min-w-0 flex-1" />
        </div>
      </div>
      <label><span className="label">{t("language")}</span>
        <select name="language" defaultValue={profile?.language ?? locale} className="field">
          <option value="rw">Kinyarwanda</option><option value="sw">Kiswahili</option><option value="en">English</option>
        </select></label>
      <label className="flex items-start gap-3 rounded-xl bg-brand-50 p-3.5 text-sm leading-relaxed text-navy">
        <input type="checkbox" name="consent" required className="mt-0.5 h-5 w-5 shrink-0 accent-navy" /><span>{t("consent")}</span></label>
      {error && <ErrorNotice>{t("error")}</ErrorNotice>}
      <SubmitButton className="btn-orange w-full">{t("save")}</SubmitButton>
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
    <AuthShell title={t("title")} subtitle={t("subtitle")} icon={<User className="h-7 w-7" />}>
      <Suspense fallback={<div className="skeleton mt-6 h-96" />}>
        <Form locale={locale} searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
