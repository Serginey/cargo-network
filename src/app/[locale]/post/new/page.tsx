import { Suspense } from "react";
import { setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { LINES, MAX_DESTINATIONS, SIZES, STATES, addDays, todayKigali } from "@/lib/board";
import { getLabels } from "@/lib/describe";
import { getPlaces } from "@/lib/places";
import { createClient } from "@/lib/supabase/server";
import { ErrorNotice } from "@/components/Notice";
import { SubmitButton } from "@/components/SubmitButton";
import { createPost } from "./actions";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand">{title}</h2>
      <div className="mt-4 space-y-5">{children}</div>
    </section>
  );
}

async function Form({ locale, searchParams }: { locale: string; searchParams: Promise<{ type?: string; error?: string }> }) {
  const { type, error } = await searchParams;
  const kind = type === "load" ? "load" : "truck";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirect({ href: "/signin", locale });
  const { data: profile } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (!profile) return redirect({ href: "/welcome", locale });

  const [labels, places] = await Promise.all([getLabels(locale), getPlaces()]);
  const t = labels.post;
  // default the start point to wherever this member posted from last time
  const { data: last } = await supabase.from("posts").select("from_place")
    .eq("owner_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const today = todayKigali();
  const placeLabel = (p: (typeof places)[number]) =>
    p.kind === "other" ? labels.places("other", { country: labels.places(`countries.${p.country}`) }) : p.name;
  const options = places.map((p) => <option key={p.code} value={p.code}>{placeLabel(p)}</option>);

  return (
    <>
      <h1 className="text-2xl font-black tracking-tight text-navy sm:text-3xl">
        {kind === "load" ? t("newLoad") : t("newTruck")}<span className="text-orange">.</span>
      </h1>
      <p className="mt-1.5 text-[15px] text-muted">{kind === "load" ? t("subtitleLoad") : t("subtitleTruck")}</p>

      <form action={createPost} className="mt-6 space-y-4">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="kind" value={kind} />

        <Section title={t("sectionRoute")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="label">{t("from")}</span>
              <select name="from" required defaultValue={last?.from_place ?? ""} className="field">
                <option value="" disabled>{t("pick")}</option>{options}
              </select></label>
            <label><span className="label">{t("to")}</span>
              <select name="to" required defaultValue="" className="field">
                <option value="" disabled>{t("pick")}</option>{options}
              </select></label>
          </div>
          {/* "Rwanda, Bukavu or Goma": extra destinations are optional and share the name */}
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: MAX_DESTINATIONS - 1 }, (_, i) => (
              <label key={i}><span className="label">{t("toAlso")}</span>
                <select name="to" defaultValue="" className="field">
                  <option value="">{t("none")}</option>{options}
                </select></label>
            ))}
          </div>
          <p className="hint">{t("toHelp")}</p>
        </Section>

        <Section title={t("sectionCargo")}>
          <fieldset>
            <legend className="label">{t("state")}</legend>
            <div className="flex flex-wrap gap-2">
              {STATES.map((s) => (
                <label key={s} className="chip"><input type="radio" name="state" value={s} required defaultChecked={s === "empty"} /><span>{labels.states(s)}</span></label>
              ))}
            </div>
            <p className="hint">{t("stateHelp")}</p>
          </fieldset>
          <fieldset>
            <legend className="label">{t("lines")}</legend>
            <div className="flex flex-wrap gap-2">
              {LINES.map((l) => (
                <label key={l} className="chip"><input type="checkbox" name="lines" value={l} /><span>{labels.lines(l)}</span></label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="label">{t("sizes")}</legend>
            <div className="flex flex-wrap gap-2">
              {SIZES.map((s) => (
                <label key={s} className="chip"><input type="checkbox" name="sizes" value={s} /><span>{s}</span></label>
              ))}
            </div>
          </fieldset>
        </Section>

        <Section title={t("sectionWhen")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="label">{t("trucks")}</span>
              <input name="trucks" type="number" inputMode="numeric" min={1} max={50} defaultValue={1} required className="field" /></label>
            <label><span className="label">{t("date")}</span>
              <input name="date" type="date" required min={addDays(today, -1)} max={addDays(today, 60)} defaultValue={today} className="field" /></label>
          </div>
          <label className="block"><span className="label">{t("note")}</span>
            <input name="note" maxLength={140} className="field" />
            <span className="hint">{t("noteHelp")}</span></label>
        </Section>

        {error && <ErrorNotice>{t(`errors.${error}`)}</ErrorNotice>}
        <SubmitButton className="btn-orange w-full">{t("submit")}</SubmitButton>
      </form>
    </>
  );
}

export default async function NewPostPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ type?: string; error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="mx-auto max-w-2xl px-4 py-8 pb-12 sm:py-12">
      <Suspense fallback={<div className="space-y-4"><div className="skeleton h-10 w-2/3" /><div className="skeleton h-40" /><div className="skeleton h-64" /></div>}>
        <Form locale={locale} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
