export function FlowingRibbon({ className = "" }: { className?: string }) {
  const lines = Array.from({ length: 18 }, (_, i) => i);
  const prismColors = ["#37b8b1", "#7660df", "#ed685f", "#d3bd55", "#56a9cb"];
  return (
    <svg
      viewBox="0 0 720 180"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {lines.map((i) => {
        const offset = i * 4.2;
        const opacity = 0.08 + (1 - Math.abs(i - 8.5) / 9) * 0.28;
        const stroke = prismColors[i % prismColors.length];
        return (
          <path
            key={i}
            d={`M-20 ${135 - offset * 0.55} C 130 ${40 + offset * 0.7}, 240 ${165 - offset * 0.6}, 390 ${70 + offset * 0.45} C 520 ${15 + offset * 0.35}, 620 ${145 - offset * 0.5}, 750 ${55 + offset * 0.3}`}
            stroke={stroke}
            strokeOpacity={opacity}
            strokeWidth="1.15"
          />
        );
      })}
    </svg>
  );
}
