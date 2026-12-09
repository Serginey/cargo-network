/** Simple wordmark: a route-loop mark in orange and green, navy name. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
      <circle cx="20" cy="20" r="17" stroke="#f58220" strokeWidth="3.5" strokeDasharray="62 45" strokeLinecap="round" transform="rotate(-30 20 20)" />
      <circle cx="20" cy="20" r="17" stroke="#3bb54a" strokeWidth="3.5" strokeDasharray="40 67" strokeLinecap="round" transform="rotate(150 20 20)" />
      <path d="M11 24l4-9h10l4 9z" fill="#0b1f45" />
      <circle cx="15.5" cy="26" r="2" fill="#0b1f45" /><circle cx="24.5" cy="26" r="2" fill="#0b1f45" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2 whitespace-nowrap sm:gap-2.5">
      <LogoMark size={32} />
      <span className="leading-none">
        <span className="block text-[17px] font-black sm:text-[19px] tracking-tight text-navy">Cargo<span className="text-leaf"> Network</span></span>
        <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.18em] text-brand">East Africa</span>
      </span>
    </span>
  );
}
