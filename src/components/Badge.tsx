export function KindBadge({ kind, label }: { kind: "truck" | "load"; label: string }) {
  return (
    <span className={`badge ${kind === "truck" ? "bg-leaf-50 text-leaf" : "bg-brand-50 text-brand"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${kind === "truck" ? "bg-leaf-bright" : "bg-brand"}`} />
      {label}
    </span>
  );
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand"
    >{initials}</span>
  );
}
