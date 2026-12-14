import { Suspense } from "react";
import { io } from "next/cache";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { dayParts, formatAge, nowMs } from "@/lib/board";
import { describePost, getLabels, type PostRow } from "@/lib/describe";
import { getPlaces } from "@/lib/places";
import { createClient } from "@/lib/supabase/server";
import { KindBadge } from "@/components/Badge";
import { ArrowRight, Box, Chevron, Plus, Truck } from "@/components/Icons";

type MyPost = Omit<PostRow, "owner_name" | "owner_company" | "owner_role" | "to_place"> & {
  status: "active" | "found" | "expired" | "hidden";
  match_count: number;
  new_match_count: number;
};

async function MyPosts({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "me" });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirect({ href: "/signin", locale });
  await io(); // ages depend on the clock
  const now = nowMs();

  const [{ data }, places, labels] = await Promise.all([supabase.rpc("my_posts"), getPlaces(), getLabels(locale)]);
  const posts = (data ?? []) as MyPost[];
  const byCode = new Map(places.map((p) => [p.code, p]));

  if (posts.length === 0) {
    return (
      <div className="card px-6 py-14 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand"><Truck className="h-7 w-7" /></span>
        <p className="mx-auto mt-4 max-w-xs text-sm text-muted">{t("empty")}</p>
        <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
          <Link href="/post/new?type=truck" className="btn-orange"><Truck className="h-[18px] w-[18px]" />{labels.board("postTruck")}</Link>
          <Link href="/post/new?type=load" className="btn-outline"><Box className="h-[18px] w-[18px]" />{labels.board("postLoad")}</Link>
        </div>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {posts.map((p) => {
        // describePost wants a board row; the owner's name is not shown on their own list
        const d = describePost({ ...p, to_place: p.to_places[0]!, owner_name: "", owner_company: null, owner_role: "" }, byCode, labels, locale);
        const day = dayParts(p.available_on, locale);
        const live = p.status === "active";
        const statusClass = live ? "bg-leaf-50 text-leaf" : p.status === "found" ? "bg-brand-50 text-brand" : "bg-background text-muted ring-1 ring-line";
        return (
          <li key={p.id}>
            <Link href={live ? `/p/${p.id}#matches` : `/p/${p.id}`} className={`card group flex items-center gap-4 p-4 transition hover:shadow-lift sm:p-5 ${live ? "" : "opacity-75"}`}>
              <div className="hidden min-w-14 place-items-center rounded-xl bg-orange-50 px-3 py-2 text-center sm:grid">
                <span className="text-2xl font-black leading-none text-navy">{day.d}</span>
                <span className="mt-1 text-[11px] font-extrabold uppercase tracking-wider text-orange-text">{day.m}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <KindBadge kind={p.kind} label={p.kind === "truck" ? labels.post("kindTruck") : labels.post("kindLoad")} />
                  <span className={`badge ${statusClass}`}>{t(`status.${p.status === "hidden" ? "expired" : p.status}`)}</span>
                  <span className="text-xs text-muted">{formatAge(p.created_at, locale, now)}</span>
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-x-2 text-lg font-black leading-tight tracking-tight text-navy">
                  <span>{d.from}</span><ArrowRight className="h-4 w-4 text-orange" /><span>{d.to}</span>
                </p>
                <p className="mt-1 text-sm text-muted">{d.trucks} · {d.sizes} · {d.date}</p>
                {live && (
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-navy">
                    <span>{t("matches", { count: p.match_count })}</span>
                    {p.new_match_count > 0 && (
                      <span className="rounded-full bg-orange px-2 py-0.5 text-[11px] font-extrabold text-white">{t("new", { count: p.new_match_count })}</span>
                    )}
                  </p>
                )}
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-background text-brand ring-1 ring-line transition group-hover:bg-navy group-hover:text-white">
                <Chevron className="h-4 w-4" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default async function MePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "me" });
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-navy sm:text-3xl">{t("title")}<span className="text-orange">.</span></h1>
          <p className="mt-1.5 text-[15px] text-muted">{t("subtitle")}</p>
        </div>
        <Link href="/post/new?type=truck" className="btn-orange min-h-10 px-4 text-sm"><Plus className="h-4 w-4" />{t("post")}</Link>
      </div>
      <div className="mt-6">
        <Suspense fallback={<div className="space-y-3"><div className="skeleton h-28" /><div className="skeleton h-28" /></div>}>
          <MyPosts locale={locale} />
        </Suspense>
      </div>
    </main>
  );
}
