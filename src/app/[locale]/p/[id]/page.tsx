import { Suspense } from "react";
import type { Metadata } from "next";
import { cacheLife, io } from "next/cache";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { daysLeft, formatAge, nowMs } from "@/lib/board";
import { describePost, getLabels, type PostRow } from "@/lib/describe";
import { getPlaces } from "@/lib/places";
import { createAnonClient } from "@/lib/supabase/anon";
import { createClient } from "@/lib/supabase/server";
import { postUrl, shareUrl } from "@/lib/whatsapp";
import { Avatar, KindBadge } from "@/components/Badge";
import { ArrowRight, Box, Calendar, Check, Chevron, Lock, Share, Ship, Truck, WhatsApp } from "@/components/Icons";
import { ErrorNotice } from "@/components/Notice";
import { PostCard } from "@/components/PostCard";
import { SubmitButton } from "@/components/SubmitButton";
import { contactPoster, markFound } from "./actions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getPublicPost(id: string): Promise<PostRow | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 120, expire: 600 });
  const { data } = await createAnonClient().from("board_posts").select("*").eq("id", id).maybeSingle();
  return (data as PostRow | null) ?? null;
}

/** Live posts of the other kind on the same route, closest date first. Public data, so cached. */
async function getMatches(id: string): Promise<PostRow[]> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 120, expire: 600 });
  const { data } = await createAnonClient().rpc("match_posts", { p_post_id: id, p_limit: 10 });
  return (data ?? []) as PostRow[];
}

// Preview text for WhatsApp/Open Graph: route, size, date. Never a phone number.
export async function generateMetadata(
  { params }: { params: Promise<{ locale: string; id: string }> },
): Promise<Metadata> {
  const { locale, id } = await params;
  if (!UUID.test(id)) return {};
  const post = await getPublicPost(id);
  if (!post) return {};
  const [places, labels] = await Promise.all([getPlaces(), getLabels(locale)]);
  const d = describePost(post, new Map(places.map((p) => [p.code, p])), labels, locale);
  const title = `${d.from} → ${d.to}`;
  const description = `${d.trucks} · ${d.sizes} · ${d.state} · ${d.date}`;
  return { title, description, openGraph: { title, description, type: "website" } };
}

async function Content({ params, searchParams }: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale, id } = await params;
  const { error } = await searchParams;
  if (!UUID.test(id)) notFound();
  await io(); // age and expiry depend on the current time
  const now = nowMs();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let status = "active";
  const { data: row } = await supabase.from("board_posts").select("*").eq("id", id).maybeSingle();
  let post = row as PostRow | null;
  if (!post && user) {
    // the owner can still open their own found or expired posts
    const { data: own } = await supabase.from("posts")
      .select("id, kind, from_place, to_place, to_places, shipping_lines, sizes, container_state, trucks_count, available_on, note, created_at, expires_at, owner_id, status")
      .eq("id", id).eq("owner_id", user.id).maybeSingle();
    if (own) {
      const { data: me } = await supabase.from("public_profiles").select("full_name, company, role").eq("id", user.id).maybeSingle();
      status = own.status === "active" ? "expired" : own.status;
      post = { ...own, owner_name: me?.full_name ?? "", owner_company: me?.company ?? null, owner_role: me?.role ?? "" } as PostRow;
    }
  }
  if (!post) notFound();

  const [places, labels] = await Promise.all([getPlaces(), getLabels(locale)]);
  const byCode = new Map(places.map((p) => [p.code, p]));
  const d = describePost(post, byCode, labels, locale);
  const t = labels.post;
  const isOwner = user?.id === post.owner_id;
  const live = status === "active";

  // Matches: the other side of this route. Only live posts have them.
  const matches = live ? await getMatches(id) : [];
  let newMatches = 0;
  if (live && isOwner && matches.length) {
    // count what arrived since the owner last looked, then record this look
    const { data: seen } = await supabase.from("posts").select("matches_seen_at").eq("id", id).maybeSingle();
    const since = seen?.matches_seen_at ? Date.parse(seen.matches_seen_at) : 0;
    newMatches = matches.filter((m) => Date.parse(m.created_at) > since).length;
    if (newMatches) await supabase.rpc("mark_matches_seen", { p_post_id: id });
  }
  const boardHref = `/?kind=${post.kind === "truck" ? "load" : "truck"}&from=${post.from_place}&to=${post.to_places?.[0] ?? post.to_place}`;
  const days = daysLeft(post.expires_at, now);
  const share = shareUrl(t("shareMessage", { summary: d.summary, url: postUrl(locale, id) }));

  const fact = (icon: React.ReactNode, label: string, value: React.ReactNode) => (
    <div className="flex items-start gap-3 rounded-xl bg-background p-3.5">
      <span className="mt-0.5 text-brand">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs font-bold uppercase tracking-wide text-muted">{label}</dt>
        <dd className="mt-0.5 font-semibold text-navy">{value}</dd>
      </div>
    </div>
  );
  const ownerLine = `${post.owner_company ? `${post.owner_company} · ` : ""}${labels.roles(post.owner_role)}`;

  return (
    <>
      <section className="relative isolate overflow-hidden bg-navy text-white">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(60%_90%_at_90%_0%,rgba(26,79,181,0.5),transparent)]" />
        <div className="mx-auto max-w-3xl px-4 pb-16 pt-6 sm:pt-8">
          <Link href="/" className="inline-flex items-center gap-1 text-sm font-semibold text-white/75 hover:text-white">
            <Chevron className="h-4 w-4 rotate-180" />{t("back")}
          </Link>
          <div className="mt-5 flex items-center justify-between gap-3">
            <KindBadge kind={post.kind} label={post.kind === "truck" ? t("kindTruck") : t("kindLoad")} />
            <span className="text-sm text-white/70">{formatAge(post.created_at, locale, now)}</span>
          </div>
          <h1 className="mt-4 flex flex-wrap items-center gap-x-3 text-3xl font-black leading-tight tracking-tight sm:text-4xl">
            <span>{d.from}</span><ArrowRight className="h-7 w-7 text-orange" /><span>{d.to}</span>
          </h1>
        </div>
      </section>

      <main className="mx-auto -mt-9 max-w-3xl px-4 pb-12">
        <div className="card rise p-5 sm:p-7">
          <dl className="grid gap-3 sm:grid-cols-2">
            {fact(<Truck className="h-5 w-5" />, t("trucks"), d.trucks)}
            {fact(<Calendar className="h-5 w-5" />, t("date"), d.date)}
            {fact(<Box className="h-5 w-5" />, t("sizes"), `${d.sizes} · ${d.state}`)}
            {fact(<Ship className="h-5 w-5" />, t("lines"), d.lines)}
          </dl>
          {post.note && <p className="mt-4 rounded-xl border-l-4 border-orange bg-orange-50 p-4 text-[15px] text-navy">“{post.note}”</p>}

          <div className="mt-5 flex items-center gap-3 border-t border-line pt-5">
            <Avatar name={post.owner_name} size={48} />
            <div className="min-w-0 leading-tight">
              <p className="text-xs font-bold uppercase tracking-wide text-muted">{t("postedBy")}</p>
              <p className="truncate text-base font-extrabold text-navy">{post.owner_name}</p>
              <p className="truncate text-sm text-muted">{ownerLine}</p>
            </div>
          </div>

          {live ? (
            <p className="mt-5 text-sm font-semibold text-orange-text">
              {days === 0 ? labels.board("expiresToday") : labels.board("expiresIn", { days })}
            </p>
          ) : (
            <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-leaf-50 px-4 py-2 text-sm font-bold text-leaf">
              <Check className="h-4 w-4" />{status === "found" ? t("statusFound") : t("statusExpired")}
            </p>
          )}
          {error && <div className="mt-4"><ErrorNotice>{t(`errors.${error === "slow" ? "slow" : "contact"}`)}</ErrorNotice></div>}

          <div className="mt-6 flex flex-col gap-3">
            {live && !isOwner && (user ? (
              <form action={contactPoster}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={id} />
                <SubmitButton className="btn-wa min-h-14 w-full text-base"><WhatsApp className="h-5 w-5" />{t("contact")}</SubmitButton>
                <p className="mt-2 text-center text-xs text-muted">{t("contactHelp")}</p>
              </form>
            ) : (
              <Link href="/signin" className="btn-navy min-h-14 w-full text-base"><Lock className="h-5 w-5" />{t("signInToContact")}</Link>
            ))}
            {live && (
              <a href={share} target="_blank" rel="noopener noreferrer" className="btn-outline w-full"><Share className="h-[18px] w-[18px]" />{t("share")}</a>
            )}
            {live && isOwner && (
              <form action={markFound}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={id} />
                <SubmitButton className="btn-outline w-full border-leaf text-leaf hover:bg-leaf-50"><Check className="h-[18px] w-[18px]" />{t("found")}</SubmitButton>
                <p className="mt-2 text-center text-xs text-muted">{t("foundHelp")}</p>
              </form>
            )}
          </div>
        </div>

        {live && (
          <section id="matches" className="mt-10 scroll-mt-20">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-black tracking-tight text-navy sm:text-2xl">
                  {post.kind === "truck" ? t("matchesTruck") : t("matchesLoad")}
                  <span className="rounded-full bg-background px-2.5 py-0.5 text-sm font-extrabold text-muted ring-1 ring-line">{matches.length}</span>
                  {newMatches > 0 && (
                    <span className="rounded-full bg-orange px-2.5 py-0.5 text-xs font-extrabold text-white">{t("matchesNew", { count: newMatches })}</span>
                  )}
                </h2>
                <p className="mt-1 text-sm text-muted">{t("matchesHelp")}</p>
              </div>
              <Link href={boardHref} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">{t("matchesAll")}</Link>
            </div>
            {matches.length === 0 ? (
              <div className="card mt-4 px-6 py-10 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-brand-50 text-brand">
                  {post.kind === "truck" ? <Box className="h-6 w-6" /> : <Truck className="h-6 w-6" />}
                </span>
                <p className="mx-auto mt-3 max-w-sm text-sm text-muted">{t("matchesEmpty")}</p>
              </div>
            ) : (
              <ul className="mt-4 flex flex-col gap-3">
                {matches.map((m, i) => <PostCard key={m.id} post={m} byCode={byCode} labels={labels} locale={locale} now={now} index={i} />)}
              </ul>
            )}
          </section>
        )}
      </main>
    </>
  );
}

export default function PostPage({ params, searchParams }: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl space-y-4 px-4 py-10"><div className="skeleton h-40" /><div className="skeleton h-72" /></div>}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}
