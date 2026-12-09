import { LogoMark } from "./Logo";

/** Centered card used by sign-in, verify and welcome. */
export function AuthShell({ title, subtitle, icon, children }: {
  title: string; subtitle?: string; icon?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex max-w-md flex-col px-4 py-8 sm:py-14">
      <div className="card rise p-6 sm:p-8">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand">
          {icon ?? <LogoMark size={34} />}
        </span>
        <h1 className="mt-5 text-2xl font-black tracking-tight text-navy sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{subtitle}</p>}
        {children}
      </div>
    </main>
  );
}
