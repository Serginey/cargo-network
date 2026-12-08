import { defineRouting } from "next-intl/routing";

export const locales = ["rw", "sw", "en"] as const;
export type Locale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: "rw",
  localePrefix: "always",
});
