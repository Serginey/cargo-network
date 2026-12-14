import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/[locale]/actions";
import { LangSwitcher } from "./LangSwitcher";
import { Logo } from "./Logo";
import { Plus } from "./Icons";

async function Account({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "nav" });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return <Link href="/signin" className="btn-navy min-h-10 whitespace-nowrap px-4 text-sm sm:px-5">{t("signIn")}</Link>;
  }
  // new matches on the member's live posts since they last looked
  const { data: fresh } = await supabase.rpc("my_new_matches");
  const newMatches = typeof fresh === "number" ? fresh : 0;
  return (
    <div className="flex items-center gap-2">
      <Link href="/me" className="relative inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-navy transition hover:bg-brand-50">
        {t("myPosts")}
        {newMatches > 0 && (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-orange px-1.5 text-[11px] font-extrabold text-white" aria-label={t("newMatches", { count: newMatches })}>
            {newMatches}
          </span>
        )}
      </Link>
      <Link href="/post/new?type=truck" className="btn-orange hidden min-h-10 px-4 text-sm sm:inline-flex">
        <Plus className="h-4 w-4" />{t("post")}
      </Link>
      <form action={signOut}>
        <input type="hidden" name="locale" value={locale} />
        <button className="rounded-full px-3 py-2 text-sm font-semibold text-muted transition hover:bg-brand-50 hover:text-navy">{t("signOut")}</button>
      </form>
    </div>
  );
}

export async function Header({ locale }: { locale: string }) {
  const [tn, th] = await Promise.all([
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "home" }),
  ]);
  const tb = await getTranslations({ locale, namespace: "board" });
  return (
    <>
      <div className="bg-navy px-4 py-2 text-center text-[13px] font-medium text-white">{th("badge")}</div>
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/" aria-label="Home"><Logo /></Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            <Link href="/?kind=truck" className="rounded-full px-4 py-2 text-[15px] font-medium text-muted transition hover:bg-brand-50 hover:text-navy">{tb("trucksAvailable")}</Link>
            <Link href="/?kind=load" className="rounded-full px-4 py-2 text-[15px] font-medium text-muted transition hover:bg-brand-50 hover:text-navy">{tb("trucksNeeded")}</Link>
          </nav>
          <div className="flex items-center gap-0 sm:gap-3">
            <Suspense fallback={null}><LangSwitcher /></Suspense>
            <Suspense fallback={<span className="skeleton h-10 w-20" />}><Account locale={locale} /></Suspense>
          </div>
        </div>
      </header>
      <span className="sr-only">{tn("language")}</span>
    </>
  );
}
