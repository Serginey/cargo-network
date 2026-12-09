import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LogoMark } from "./Logo";

export async function Footer({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "footer" });
  const tb = await getTranslations({ locale, namespace: "board" });
  return (
    <footer className="mt-16 bg-navy text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="rounded-full bg-white p-1"><LogoMark size={34} /></span>
          <div>
            <p className="text-lg font-black tracking-tight">Cargo Network</p>
            <p className="mt-1 max-w-sm text-sm text-white/70">{t("tagline")}</p>
          </div>
        </div>
        <nav className="flex gap-5 text-sm font-semibold text-white/85">
          <Link href="/?kind=truck" className="hover:text-orange">{tb("trucksAvailable")}</Link>
          <Link href="/?kind=load" className="hover:text-orange">{tb("trucksNeeded")}</Link>
        </nav>
      </div>
      <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-white/55">{t("note")}</div>
    </footer>
  );
}
