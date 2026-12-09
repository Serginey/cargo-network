/** Decorative corridor map for the hero: dashed routes between the main cities. */
export function RouteArt() {
  const nodes: [number, number, boolean][] = [
    [150, 190, false], [300, 150, true], [420, 90, false], [560, 160, true], [690, 250, false], [610, 300, false],
  ];
  return (
    <svg aria-hidden viewBox="0 0 840 360" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 -z-10 h-full w-full opacity-70 [mask-image:radial-gradient(ellipse_55%_60%_at_50%_45%,transparent_35%,black_80%)]">
      <g fill="none" stroke="#f58220" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="3 9" strokeLinecap="round">
        <path d="M150 190 C 200 140, 250 140, 300 150" />
        <path d="M300 150 C 340 100, 380 80, 420 90" />
        <path d="M300 150 C 400 190, 480 190, 560 160" />
        <path d="M420 90 C 480 90, 520 120, 560 160" />
        <path d="M560 160 C 640 190, 670 220, 690 250" />
        <path d="M690 250 C 670 290, 640 300, 610 300" />
        <path d="M300 150 C 380 260, 500 320, 610 300" />
      </g>
      {nodes.map(([x, y, big], i) => (
        <g key={i}>
          {big && <circle cx={x} cy={y} r="6" fill="#f58220" className="ping-soft" />}
          <circle cx={x} cy={y} r={big ? 6 : 4} fill={big ? "#f58220" : "#fff"} fillOpacity={big ? 1 : 0.85} />
        </g>
      ))}
    </svg>
  );
}
