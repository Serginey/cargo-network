import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AuthShell } from "@/components/AuthShell";
import { ErrorNotice } from "@/components/Notice";
import { Lock } from "@/components/Icons";
import { SubmitButton } from "@/components/SubmitButton";
import { verifyCode } from "../actions";

async function Form({ locale, searchParams }: { locale: string; searchParams: Promise<{ error?: string }> }) {
  const t = await getTranslations("auth");
  const { error } = await searchParams;
  return (
    <form action={verifyCode} className="mt-6 flex flex-col gap-5">
      <input type="hidden" name="locale" value={locale} />
      <label>
        <span className="label">{t("code")}</span>
        <input
          name="code" inputMode="numeric" autoComplete="one-time-code" autoFocus
          pattern="\d{6}" maxLength={6} required placeholder="••••••"
          className="field h-16 text-center text-3xl font-bold tracking-[0.5em] placeholder:tracking-[0.5em]"
        />
        <span className="hint">{t(process.env.AUTH_METHOD === "phone" ? "verifyHelp" : "emailVerifyHelp")}</span>
      </label>
      {error && <ErrorNotice>{t(`errors.${error}`)}</ErrorNotice>}
      <SubmitButton className="btn-orange w-full">{t("verify")}</SubmitButton>
      <Link href="/signin" className="text-center text-sm font-semibold text-brand hover:underline">{t(process.env.AUTH_METHOD === "phone" ? "changeNumber" : "changeEmail")}</Link>
    </form>
  );
}

export default async function VerifyPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("auth");
  return (
    <AuthShell title={t("verifyTitle")} subtitle={t(process.env.AUTH_METHOD === "phone" ? "verifySubtitle" : "emailVerifySubtitle")} icon={<Lock className="h-7 w-7" />}>
      <Suspense fallback={<div className="skeleton mt-6 h-56" />}>
        <Form locale={locale} searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
