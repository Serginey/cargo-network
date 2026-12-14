import { Suspense } from "react";
import { io } from "next/cache";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LINES, PAGE_SIZE, SIZES, formatDay, nowMs, parseFilters, type Filters, type Kind } from "@/lib/board";
import { getLabels, type PostRow } from "@/lib/describe";
import { getPlaces, type Place } from "@/lib/places";
import { createAnonClient } from "@/lib/supabase/anon";
import { ArrowRight, Box, Plus, Search, Truck, X } from "@/components/Icons";
import { CardSkeleton, PostCard } from "@/components/PostCard";
import { RouteArt } from "@/components/RouteArt";

type SP = Record<string, string | string[] | undefined>;
const FILTER_KEYS = ["from", "to", "line", "size", "date"] as const;

function href(f: Filters, kind: Kind, over: Partial<Record<(typeof FILTER_KEYS)[number] | "cursor", string | null>> = {}) {
  const q = new URLSearchParams({ kind });
  for (const k of FILTER_KEYS) {
    const v = k in over ? over[k] : f[k];
    if (v) q.set(k, v);
  }
  if (over.cursor) q.set("cursor", over.cursor);
  return `/?${q}`;
}

async function Hero({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "home" });
  const tb = await getTranslations({ locale, namespace: "board" });
  return (
    <section className="relative isolate overflow-hidden bg-navy text-white">
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(60%_90%_at_85%_0%,rgba(26,79,181,0.6),transparent),radial-gradient(45%_70%_at_5%_100%,rgba(245,130,32,0.2),transparent)]" />
      <RouteArt />
      <div className="mx-auto max-w-6xl px-4 pb-28 pt-10 text-center sm:pb-32 sm:pt-16">
        <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-[13px] font-semibold backdrop-blur">
          <span className="h-2 w-2 rounded-full bg-leaf-bright" />{t("kicker")}
        </p>
        <h1 className="mx-auto mt-5 max-w-3xl text-[2.4rem] font-black leading-[1.05] tracking-tight sm:text-6xl">
          {t("title")}<span className="text-orange">.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">{t("subtitle")}</p>
        <div className="mx-auto mt-7 flex max-w-md flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
          <Link href="/post/new?type=truck" className="btn-orange sm:min-w-48"><Truck className="h-[18px] w-[18px]" />{tb("postTruck")}</Link>
          <Link href="/post/new?type=load" className="btn-ghost-light sm:min-w-48"><Box className="h-[18px] w-[18px]" />{tb("postLoad")}</Link>
        </div>
      </div>
    </section>
  );
}

async function Board({ locale, searchParams }: { locale: string; searchParams: Promise<SP> }) {
  const f = parseFilters(await searchParams);
  await io(); // card ages depend on the current time, so render per request
  const now = nowMs();
  const [labels, places] = await Promise.all([getLabels(locale), getPlaces()]);
  const byCode = new Map<string, Place>(places.map((p) => [p.code, p]));
  const tf = await getTranslations({ locale, namespace: "board.filters" });
  const db = createAnonClient();

  const build = (kind: Kind, select: string, opts?: { count: "exact"; head: true }) => {
    let q = db.from("board_posts").select(select, opts).eq("kind", kind);
    if (f.from) q = q.eq("from_place", f.from);
    if (f.to) q = q.contains("to_places", [f.to]);
    if (f.line) q = q.contains("shipping_lines", [f.line]);
    if (f.size) q = q.contains("sizes", [f.size]);
    if (f.date) q = q.gte("available_on", f.date);
    return q;
  };

  let list = build(f.kind, "*").order("created_at", { ascending: false }).order("id", { ascending: false }).limit(PAGE_SIZE + 1);
  if (f.cursor) {
    list = list.or(`created_at.lt."${f.cursor.createdAt}",and(created_at.eq."${f.cursor.createdAt}",id.lt.${f.cursor.id})`);
  }
  const [{ data }, trucks, loads] = await Promise.all([
    list,
    build("truck", "id", { count: "exact", head: true }),
    build("load", "id", { count: "exact", head: true }),
  ]);
  const counts = { truck: trucks.count ?? 0, load: loads.count ?? 0 };
  const rows = (data ?? []) as unknown as PostRow[];
  const page = rows.slice(0, PAGE_SIZE);
  const last = page.at(-1);
  const nextHref = rows.length > PAGE_SIZE && last
    ? href(f, f.kind, { cursor: `${last.created_at}|${last.id}` }) : null;

  const placeLabel = (p: Place) =>
    p.kind === "other" ? labels.places("other", { country: labels.places(`countries.${p.country}`) }) : p.name;
  const nameOf = (code: string) => { const p = byCode.get(code); return p ? placeLabel(p) : code; };

  const pills: { key: (typeof FILTER_KEYS)[number]; text: string }[] = [];
  if (f.from) pills.push({ key: "from", text: `${tf("from")}: ${nameOf(f.from)}` });
  if (f.to) pills.push({ key: "to", text: `${tf("to")}: ${nameOf(f.to)}` });
  if (f.size) pills.push({ key: "size", text: f.size });
  if (f.line) pills.push({ key: "line", text: labels.lines(f.line) });
  if (f.date) pills.push({ key: "date", text: `${tf("date")}: ${formatDay(f.date, locale)}` });

  const tab = (kind: Kind, label: string, Icon: typeof Truck) => {
    const on = f.kind === kind;
    return (
      <Link
        href={href(f, kind)}
        scroll={false}
        aria-current={on ? "page" : undefined}
        className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-3 text-[13px] font-bold transition sm:gap-2 sm:px-3 sm:text-[15px] ${
          on ? "bg-navy text-white shadow-card" : "text-muted hover:bg-white hover:text-navy"}`}
      >
        <Icon className="hidden h-[18px] w-[18px] shrink-0 sm:block" />
        <span className="text-center leading-tight">{label}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs font-extrabold ${on ? "bg-white/20" : "bg-white text-navy ring-1 ring-line"}`}>{counts[kind]}</span>
      </Link>
    );
  };
  const options = places.map((p) => <option key={p.code} value={p.code}>{placeLabel(p)}</option>);

  return (
    <>
      <div className="card relative z-10 p-3 shadow-lift sm:p-4">
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-background p-1">
          {tab("truck", labels.board("trucksAvailable"), Truck)}
          {tab("load", labels.board("trucksNeeded"), Box)}
        </div>

        <form method="get" className="mt-4 space-y-4">
          <input type="hidden" name="kind" value={f.kind} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1fr_auto_1fr_190px_auto] lg:items-end">
            <label><span className="label">{tf("from")}</span>
              <select name="from" defaultValue={f.from ?? ""} className="field">
                <option value="">{tf("any")}</option>{options}
              </select></label>
            <span aria-hidden className="hidden h-12 place-items-center text-orange lg:grid"><ArrowRight className="h-5 w-5" /></span>
            <label><span className="label">{tf("to")}</span>
              <select name="to" defaultValue={f.to ?? ""} className="field">
                <option value="">{tf("any")}</option>{options}
              </select></label>
            <label className="col-span-2 lg:col-span-1"><span className="label">{tf("date")}</span>
              <input type="date" name="date" defaultValue={f.date ?? ""} className="field" /></label>
            <button className="btn-orange col-span-2 w-full lg:col-span-1 lg:min-w-36"><Search className="h-[18px] w-[18px]" />{labels.board("search")}</button>
          </div>

          <div className="flex flex-col gap-3 border-t border-line pt-4 lg:flex-row lg:items-center lg:gap-6">
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
              <label className="chip"><input type="radio" name="size" value="" defaultChecked={!f.size} /><span>{labels.board("anySize")}</span></label>
              {SIZES.map((s) => (
                <label key={s} className="chip"><input type="radio" name="size" value={s} defaultChecked={f.size === s} /><span>{s}</span></label>
              ))}
            </div>
            <span aria-hidden className="hidden h-6 w-px bg-line lg:block" />
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
              <label className="chip"><input type="radio" name="line" value="" defaultChecked={!f.line} /><span>{labels.board("anyLine")}</span></label>
              {LINES.map((l) => (
                <label key={l} className="chip"><input type="radio" name="line" value={l} defaultChecked={f.line === l} /><span>{labels.lines(l)}</span></label>
              ))}
            </div>
          </div>
        </form>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <p className="mr-1 text-sm font-bold text-navy">{labels.board("postsCount", { count: counts[f.kind] })}</p>
        {pills.map((p) => (
          <Link key={p.key} href={href(f, f.kind, { [p.key]: null })} scroll={false} aria-label={`${labels.board("removeFilter")}: ${p.text}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 py-1.5 pl-3 pr-2 text-[13px] font-semibold text-brand transition hover:bg-brand-100">
            {p.text}<X className="h-3.5 w-3.5" />
          </Link>
        ))}
        {pills.length > 0 && (
          <Link href={`/?kind=${f.kind}`} scroll={false} className="text-[13px] font-semibold text-muted underline-offset-4 hover:text-navy hover:underline">{tf("clear")}</Link>
        )}
        <Link href={`/post/new?type=${f.kind}`} className="btn-navy ml-auto hidden min-h-10 px-5 text-sm sm:inline-flex">
          <Plus className="h-4 w-4" />{f.kind === "truck" ? labels.board("postTruck") : labels.board("postLoad")}
        </Link>
      </div>

      {/* the other side of the same route: a truck owner looks for loads, a cargo owner for trucks */}
      {(f.from || f.to) && (
        <Link href={href(f, f.kind === "truck" ? "load" : "truck")} scroll={false}
          className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm font-semibold text-brand transition hover:bg-brand-100">
          <span>{f.kind === "truck" ? labels.board("flipToLoads") : labels.board("flipToTrucks")}</span>
          <ArrowRight className="h-4 w-4 shrink-0" />
        </Link>
      )}

      {page.length === 0 ? (
        <div className="card mt-4 px-6 py-14 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand"><Truck className="h-7 w-7" /></span>
          <h2 className="mt-4 text-lg font-extrabold text-navy">{labels.board("emptyTitle")}</h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted">{labels.board("emptyHelp")}</p>
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            {pills.length > 0 && <Link href={`/?kind=${f.kind}`} className="btn-outline">{labels.board("tryClear")}</Link>}
            <Link href={`/post/new?type=${f.kind}`} className="btn-orange">
              {f.kind === "truck" ? labels.board("postTruck") : labels.board("postLoad")}
            </Link>
          </div>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {page.map((p, i) => <PostCard key={p.id} post={p} byCode={byCode} labels={labels} locale={locale} now={now} index={i} />)}
        </ul>
      )}
      {nextHref && <Link href={nextHref} scroll={false} className="btn-outline mt-5 w-full">{labels.board("more")}</Link>}
    </>
  );
}

function BoardSkeleton() {
  return (
    <>
      <div className="card p-4 shadow-lift"><div className="skeleton h-14" /><div className="skeleton mt-4 h-24" /></div>
      <ul className="mt-6 flex flex-col gap-3"><CardSkeleton /><CardSkeleton /><CardSkeleton /></ul>
    </>
  );
}

async function HowItWorks({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "home" });
  const steps = [1, 2, 3] as const;
  return (
    <section className="mt-16">
      <h2 className="text-center text-2xl font-black tracking-tight text-navy sm:text-3xl">{t("howTitle")}<span className="text-orange">.</span></h2>
      <ol className="mt-8 grid gap-4 sm:grid-cols-3">
        {steps.map((n) => (
          <li key={n} className="card p-6">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-orange-50 text-lg font-black text-orange-text">{n}</span>
            <h3 className="mt-4 text-lg font-extrabold text-navy">{t(`step${n}Title`)}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{t(`step${n}Text`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default async function BoardPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<SP>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const tb = await getTranslations("board");
  return (
    <>
      <Hero locale={locale} />
      <main id="board" className="relative z-10 mx-auto -mt-16 max-w-4xl scroll-mt-20 px-4 sm:-mt-20">
        <h2 className="sr-only">{tb("title")}</h2>
        <Suspense fallback={<BoardSkeleton />}>
          <Board locale={locale} searchParams={searchParams} />
        </Suspense>
        <HowItWorks locale={locale} />
      </main>
      {/* quick post button for phones */}
      <Link
        href="/post/new?type=truck"
        aria-label={tb("postTruck")}
        className="btn-orange fixed bottom-5 right-4 z-20 min-h-14 px-5 shadow-lift sm:hidden"
      ><Plus className="h-5 w-5" />{tb("postTruck")}</Link>
    </>
  );
}
