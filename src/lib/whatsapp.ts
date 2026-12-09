/** wa.me links. The number never appears in a shared link, only in a Contact redirect. */
export function contactUrl(e164: string, text: string): string {
  return `https://wa.me/${e164.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

export function shareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export function postUrl(locale: string, id: string): string {
  return `${siteUrl()}/${locale}/p/${id}`;
}
