import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { COUNTRIES } from "@/lib/phone";
import { AuthShell } from "@/components/AuthShell";
import { ErrorNotice } from "@/components/Notice";
import { Phone } from "@/components/Icons";
import { SubmitButton } from "@/components/SubmitButton";
import { sendCode } from "./actions";

async function Form({ locale, searchParams }: { locale: string; searchParams: Promise<{ error?: string }> }) {
  const t = await getTranslations("auth");
  const { error } = await searchParams;
  const phoneMode = process.env.AUTH_METHOD === "phone";
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  return (
    <form action={sendCode} className="mt-6 flex flex-col gap-5">
      <input type="hidden" name="locale" value={locale} />
      {/* honeypot */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {phoneMode ? (
        <>
      <label>
        <span className="label">{t("country")}</span>
        <select name="dial" className="field" defaultValue="250">
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.dial}>{t(`countries.${c.code}`)} (+{c.dial})</option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">{t("phone")}</span>
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required autoFocus placeholder="788 123 456" className="field text-lg tracking-wide" />
        <span className="hint">{t("phoneHelp")}</span>
      </label>
        </>
      ) : (
        <label>
          <span className="label">{t("email")}</span>
          <input name="email" type="email" inputMode="email" autoComplete="email" required autoFocus placeholder="name@example.com" className="field text-lg" />
          <span className="hint">{t("emailHelp")}</span>
        </label>
      )}
      {siteKey && (
        <>
          <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
          <div className="cf-turnstile" data-sitekey={siteKey} />
        </>
      )}
      {error && <ErrorNotice>{t(`errors.${error}`)}</ErrorNotice>}
      <SubmitButton className="btn-orange w-full">{t("sendCode")}</SubmitButton>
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
    <AuthShell title={t("signInTitle")} subtitle={process.env.AUTH_METHOD === "phone" ? t("signInSubtitle") : t("emailSignInSubtitle")} icon={<Phone className="h-7 w-7" />}>
      <Suspense fallback={<div className="skeleton mt-6 h-64" />}>
        <Form locale={locale} searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
