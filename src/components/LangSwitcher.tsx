"use client";

import { useLocale } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export function LangSwitcher() {
  const current = useLocale();
  const pathname = usePathname();
  return (
    <nav aria-label="Language" className="flex items-center gap-1">
      {routing.locales.map((l) => (
        <Link
          key={l}
          href={pathname}
          locale={l}
          aria-current={l === current ? "true" : undefined}
          className={`rounded-md px-1.5 py-2 text-[13px] sm:px-2 sm:text-sm font-semibold transition ${
            l === current
              ? "text-navy underline decoration-orange decoration-[3px] underline-offset-[10px]"
              : "text-muted hover:text-navy"
          }`}
        >
          {l.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}
