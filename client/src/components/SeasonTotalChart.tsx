import { fmt } from "@/lib/format";

export interface SeasonTotalItem {
  label: string;
  sub: string;
  value: number | null;
  color: string;
}

interface SeasonTotalChartProps {
  title: string;
  items: SeasonTotalItem[];
}

/** Barras compactas: VDM total das temporadas anteriores × previsto × realizado. */
export function SeasonTotalChart({ title, items }: SeasonTotalChartProps) {
  const width = 240;
  const height = 96;
  const base = 72;
  const max = Math.max(1, ...items.map(item => item.value ?? 0)) * 1.12;
  const slot = width / items.length;
  const barW = Math.min(38, slot * 0.62);

  return (
    <div className="epr-card w-full bg-white/90 px-2 py-1.5">
      <p className="text-center text-[8px] font-bold uppercase leading-none tracking-[0.1em] text-black/70">{title}</p>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-1 h-auto w-full" role="img" aria-label={title}>
        <line x1="0" x2={width} y1={base} y2={base} stroke="#c9d1db" strokeWidth="1" />
        {items.map((item, index) => {
          const cx = slot * index + slot / 2;
          const value = item.value ?? 0;
          const h = item.value === null ? 0 : Math.max(2, (value / max) * 56);
          return (
            <g key={item.label}>
              {item.value === null ? (
                <text x={cx} y={base - 4} textAnchor="middle" fontSize="9" fill="#8a97a6" fontWeight="600">
                  —
                </text>
              ) : (
                <text x={cx} y={base - h - 4} textAnchor="middle" fontSize="10" fill={item.color} fontWeight="700">
                  {fmt(item.value)}
                </text>
              )}
              <rect x={cx - barW / 2} y={base - h} width={barW} height={h} rx="3" fill={item.color} />
              <text x={cx} y={base + 11} textAnchor="middle" fontSize="9" fill="#25303d" fontWeight="700">
                {item.label}
              </text>
              <text x={cx} y={base + 21} textAnchor="middle" fontSize="7.5" fill="#5d6b7a">
                {item.sub}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
