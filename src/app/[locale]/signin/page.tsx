import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { COUNTRIES } from "@/lib/phone";
import { sendCode } from "./actions";

async function Form({ locale, searchParams }: { locale: string; searchParams: Promise<{ error?: string }> }) {
  const t = await getTranslations("auth");
  const { error } = await searchParams;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  return (
    <form action={sendCode} className="mt-6 flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      {/* honeypot */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <label className="flex flex-col gap-1">
        <span>{t("country")}</span>
        <select name="dial" className="rounded border p-3" defaultValue="250">
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.dial}>{t(`countries.${c.code}`)} (+{c.dial})</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span>{t("phone")}</span>
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required className="rounded border p-3" />
      </label>
      {siteKey && (
        <>
          <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
          <div className="cf-turnstile" data-sitekey={siteKey} />
        </>
      )}
      {error && <p role="alert" className="text-red-700">{t(`errors.${error}`)}</p>}
      <button className="rounded bg-foreground p-3 text-background">{t("sendCode")}</button>
    </form>
  );
}

export default async function SignInPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("auth");
  return (
    <main className="mx-auto max-w-md p-4">
      <h1 className="text-xl font-semibold">{t("signInTitle")}</h1>
      <Suspense>
        <Form locale={locale} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
