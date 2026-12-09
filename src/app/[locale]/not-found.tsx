import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Truck } from "@/components/Icons";

export default async function NotFound() {
  const t = await getTranslations("post");
  return (
    <main className="mx-auto max-w-md px-4 py-20 text-center">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-50 text-brand"><Truck className="h-8 w-8" /></span>
      <h1 className="mt-6 text-2xl font-black tracking-tight text-navy">{t("notFound")}</h1>
      <Link href="/" className="btn-orange mt-6">{t("back")}</Link>
    </main>
  );
}
