import { use } from "react";
import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";

export default function BoardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("board");
  return (
    <main className="mx-auto max-w-2xl p-4">
      <h1 className="text-xl font-semibold">{t("title")}</h1>
      <div className="mt-4 flex gap-2">
        <span className="rounded bg-foreground/10 px-3 py-1">{t("trucksAvailable")}</span>
        <span className="rounded bg-foreground/10 px-3 py-1">{t("trucksNeeded")}</span>
      </div>
    </main>
  );
}
