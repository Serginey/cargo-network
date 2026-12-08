import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { verifyCode } from "../actions";

async function Form({ locale, searchParams }: { locale: string; searchParams: Promise<{ error?: string }> }) {
  const t = await getTranslations("auth");
  const { error } = await searchParams;
  return (
    <form action={verifyCode} className="mt-6 flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <label className="flex flex-col gap-1">
        <span>{t("code")}</span>
        <input
          name="code" inputMode="numeric" autoComplete="one-time-code"
          pattern="\d{6}" maxLength={6} required
          className="rounded border p-3 text-center text-2xl tracking-widest"
        />
      </label>
      {error && <p role="alert" className="text-red-700">{t(`errors.${error}`)}</p>}
      <button className="rounded bg-foreground p-3 text-background">{t("verify")}</button>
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
    <main className="mx-auto max-w-md p-4">
      <h1 className="text-xl font-semibold">{t("verifyTitle")}</h1>
      <p className="mt-2 text-sm opacity-70">{t("verifyHelp")}</p>
      <Suspense>
        <Form locale={locale} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
