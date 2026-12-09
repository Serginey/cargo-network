import { Link } from "@/i18n/navigation";
import { dayParts, formatAge } from "@/lib/board";
import { describePost, type Labels, type PostRow } from "@/lib/describe";
import type { Place } from "@/lib/places";
import { Avatar } from "./Badge";
import { Box, Chevron, Ship, Truck } from "./Icons";

function Tag({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1.5 text-[13px] font-semibold text-navy ring-1 ring-line">
      <span className="text-brand">{icon}</span>{children}
    </span>
  );
}

/** One post as a "ticket": origin ── truck ── destination, with a calendar tile on the right. */
export function PostCard({ post, byCode, labels, locale, now, index = 0 }: {
  post: PostRow; byCode: Map<string, Place>; labels: Labels; locale: string; now: number; index?: number;
}) {
  const d = describePost(post, byCode, labels, locale);
  const day = dayParts(post.available_on, locale);
  const isTruck = post.kind === "truck";
  return (
    <li className="rise" style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}>
      <Link
        href={`/p/${post.id}`}
        className={`group relative block overflow-hidden rounded-2xl border border-line bg-white shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-lift`}
      >
        {/* kind stripe */}
        <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${isTruck ? "bg-leaf-bright" : "bg-brand"}`} />

        <div className="grid gap-4 p-4 pl-6 sm:grid-cols-[1fr_auto] sm:gap-6 sm:p-5 sm:pl-7">
          <div className="min-w-0">
            <p className={`text-[11px] font-extrabold uppercase tracking-[0.14em] ${isTruck ? "text-leaf" : "text-brand"}`}>
              {isTruck ? labels.post("kindTruck") : labels.post("kindLoad")}
              <span className="font-semibold normal-case tracking-normal text-muted"> · {formatAge(post.created_at, locale, now)}</span>
            </p>

            {/* route line */}
            <div className="mt-2.5 flex items-center gap-3">
              <p className="min-w-0 truncate text-lg font-black leading-tight tracking-tight text-navy sm:text-xl">{d.from}</p>
              <div className="relative h-7 min-w-14 flex-1" aria-hidden>
                <span className="absolute inset-x-1 top-1/2 border-t-2 border-dashed border-line" />
                <span className="absolute left-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 border-navy bg-white" />
                <span className="absolute right-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-orange" />
                <span className="absolute left-1/2 top-1/2 grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-orange-50 text-orange-text ring-4 ring-white transition-transform duration-500 group-hover:translate-x-[calc(-50%+10px)]">
                  <Truck className="h-4 w-4" />
                </span>
              </div>
              <p className="min-w-0 truncate text-right text-lg font-black leading-tight tracking-tight text-navy sm:text-xl">{d.to}</p>
            </div>

            <div className="mt-3.5 flex flex-wrap gap-2">
              <Tag icon={<Box className="h-4 w-4" />}>{d.sizes} · {d.state}</Tag>
              <Tag icon={<Ship className="h-4 w-4" />}>{d.lines}</Tag>
            </div>
            {post.note && <p className="mt-3 line-clamp-2 text-sm italic text-muted">“{post.note}”</p>}
          </div>

          {/* calendar tile + count */}
          <div className="flex items-center gap-3 sm:flex-col sm:items-stretch sm:justify-center">
            <div className="inline-flex items-baseline gap-1.5 rounded-xl bg-orange-50 px-3 py-1.5 sm:grid sm:min-w-16 sm:place-items-center sm:py-2 sm:text-center">
              <span className="text-xl font-black leading-none text-navy sm:text-2xl">{day.d}</span>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-orange-text sm:mt-1">{day.m}</span>
            </div>
            <p className="text-sm font-bold text-navy sm:text-center">{d.trucks}</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-dashed border-line bg-background/60 px-4 py-2.5 pl-6 sm:pl-7">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={post.owner_name} size={30} />
            <p className="truncate text-sm text-muted">
              <span className="font-bold text-navy">{post.owner_name}</span>
              {post.owner_company ? ` · ${post.owner_company}` : ""}
            </p>
          </div>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-brand ring-1 ring-line transition group-hover:bg-navy group-hover:text-white">
            <Chevron className="h-4 w-4" />
          </span>
        </div>
      </Link>
    </li>
  );
}

export function CardSkeleton() {
  return (
    <li className="overflow-hidden rounded-2xl border border-line bg-white p-5 shadow-card" aria-hidden>
      <div className="skeleton h-3 w-32" />
      <div className="skeleton mt-4 h-7 w-4/5" />
      <div className="mt-4 flex gap-2"><div className="skeleton h-8 w-28" /><div className="skeleton h-8 w-24" /></div>
      <div className="skeleton mt-5 h-8 w-1/2" />
    </li>
  );
}
