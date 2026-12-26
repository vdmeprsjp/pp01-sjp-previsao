import { cn } from "@/lib/utils";
import { fmt } from "@/lib/format";

interface Props {
  previsto2026: number;
  realizado2026: number;
  realizado2025: number;
  label?: string;
  variant?: "light" | "dark";
  legendLabels?: { realizado2026: string; previsto2026: string; realizado2025: string };
  scaleMax?: number;
  /** Arco extra do domingo: quanto ainda falta do retorno oeste. */
  retornoOeste?: number;
  retornoOesteLabel?: string;
}

const SIZE = 232;
const CX = 116;
const CY = 112;
const R = 76;

function polar(ratio: number, radius: number) {
  const angle = Math.PI * (1 - Math.min(1, Math.max(0, ratio)));
  return { x: CX + radius * Math.cos(angle), y: CY - radius * Math.sin(angle) };
}

function arcPath(from: number, to: number, radius: number) {
  const a = polar(from, radius);
  const b = polar(to, radius);
  return `M ${a.x} ${a.y} A ${radius} ${radius} 0 0 1 ${b.x} ${b.y}`;
}

function Needle({
  ratio,
  length,
  fill,
  stroke,
  width,
  scale = 1,
}: {
  ratio: number;
  length: number;
  fill: string;
  stroke?: string;
  width: number;
  scale?: number;
}) {
  const angle = -90 + 180 * ratio;
  const tipY = CY - length - 3;
  const carStroke = stroke ?? "#0b2a45";
  return (
    <g transform={`rotate(${angle} ${CX} ${CY})`}>
      <polygon
        points={`${CX - width},${CY} ${CX + width},${CY} ${CX},${CY - length}`}
        fill={fill}
        stroke={stroke ?? "none"}
        strokeWidth={stroke ? 1.1 : 0}
      />
      <g transform={`rotate(${-angle} ${CX} ${tipY}) scale(${scale}) translate(${(CX * (1 - scale)) / scale} ${(tipY * (1 - scale)) / scale})`}>
        <path
          d={`M ${CX - 5.4} ${tipY + 0.6} L ${CX + 5.4} ${tipY + 0.6} L ${CX + 5} ${tipY + 3.4} L ${CX - 5} ${tipY + 3.4} Z`}
          fill={fill}
          stroke={carStroke}
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        <path
          d={`M ${CX - 2.8} ${tipY + 0.6} L ${CX - 1.6} ${tipY - 1.8} L ${CX + 1.4} ${tipY - 1.8} L ${CX + 2.8} ${tipY + 0.6} Z`}
          fill={fill}
          stroke={carStroke}
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
        <circle cx={CX - 2.9} cy={tipY + 3.4} r="1.25" fill="#0b2a45" />
        <circle cx={CX + 2.9} cy={tipY + 3.4} r="1.25" fill="#0b2a45" />
      </g>
    </g>
  );
}

/** Contagiros do remanescente com três ponteiros: 2025 realizado, 2026 previsto e 2026 realizado. */
export function GaugeRemanescente({
  previsto2026,
  realizado2026,
  realizado2025,
  label,
  variant = "light",
  legendLabels,
  scaleMax,
  retornoOeste,
  retornoOesteLabel,
}: Props) {
  const legend = legendLabels ?? {
    realizado2026: "Realizado 2026",
    previsto2026: "Previsto 2026",
    realizado2025: "Realizado 2025",
  };
  const dark = variant === "dark";
  const ink = dark ? "#ffffff" : "#0b2a45";
  const trackOpacity = dark ? 0.22 : 0.18;
  const needle2025 = "#0a0a0a";
  const needlePrevisto = "#ffd400";
  const maiorValor = Math.max(previsto2026, realizado2026, realizado2025, 0);
  const max = scaleMax ?? Math.max(45000, Math.ceil(maiorValor / 1000) * 1000);
  const clamp = (value: number) => Math.min(1, Math.max(0, value / max));
  const rPrevisto = clamp(previsto2026);
  const rRealizado = clamp(realizado2026);
  const rRef2025 = clamp(realizado2025);
  const passos = Math.round(max / 1000);
  const ticks = Array.from({ length: passos + 1 }, (_, index) => index / passos);

  return (
    <div className="flex w-full items-center justify-center gap-2">
      <svg
        viewBox={`0 ${retornoOeste !== undefined ? -10 : 0} ${SIZE} ${retornoOeste !== undefined ? 142 : 132}`}
        className="h-auto w-full min-w-0 max-w-[330px] flex-1 lg:max-w-[440px]"
        role="img"
        aria-label={label ?? "VDM total"}
      >
        <path d={arcPath(0, 1, R)} fill="none" stroke={ink} strokeOpacity={trackOpacity} strokeWidth="10" strokeLinecap="round" />
        {retornoOeste !== undefined && retornoOeste > 0 && (
          <path
            d={arcPath(0, clamp(retornoOeste), R + 10)}
            fill="none"
            stroke="#39ff14"
            strokeWidth="11"
            strokeLinecap="round"
          />
        )}
        <path d={arcPath(0, rPrevisto, R)} fill="none" stroke="#ffd400" strokeOpacity="0.9" strokeWidth="10" strokeLinecap="round" />
        <path d={arcPath(0, rRef2025, R - 19)} fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="7" strokeLinecap="round" />
        <path d={arcPath(0, rRef2025, R - 19)} fill="none" stroke="#0a0a0a" strokeWidth="5.5" strokeLinecap="round" />
        <path d={arcPath(0, rRealizado, R - 7.5)} fill="none" stroke="#7dffb0" strokeWidth="9" strokeOpacity="0.55" strokeLinecap="round" />
        <path d={arcPath(0, rRealizado, R - 7.5)} fill="none" stroke="#0a7f37" strokeWidth="7" strokeLinecap="round" />
        {ticks.map((tick, index) => {
          const major = index % 5 === 0 || index === ticks.length - 1;
          const inner = polar(tick, R - (major ? 14 : 10));
          const outer = polar(tick, R - 5);
          return (
            <line
              key={tick}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke={ink}
              strokeOpacity={major ? 0.6 : 0.35}
              strokeWidth={major ? 1.2 : 0.6}
            />
          );
        })}
        {ticks.map((tick, index) => {
          if (index === 0) return null;
          const thetaDeg = 180 * (1 - tick);
          const p = polar(tick, R + (retornoOeste !== undefined ? 20 : 12) + (index % 3) * 7);
          const rotation = thetaDeg > 90 ? 180 - thetaDeg : -thetaDeg;
          return (
            <text
              key={`label-${tick}`}
              x={p.x}
              y={p.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="4.4"
              fontWeight="700"
              fill={ink}
              fillOpacity="0.85"
              transform={`rotate(${rotation} ${p.x} ${p.y})`}
            >
              {fmt(index * 1000)}
            </text>
          );
        })}
        <text x={CX - R - 10} y={CY + 16} textAnchor="middle" fontSize="6" fontWeight="700" fill={ink} fillOpacity="0.6">
          veículos
        </text>
        <Needle ratio={rRef2025} length={R - 26} fill={needle2025} stroke="#ffffff" width={2.2} />
        <Needle ratio={rPrevisto} length={R - 18} fill={needlePrevisto} stroke="#0b2a45" width={3} />
        <Needle ratio={rRealizado} length={R - 8} fill="#00e676" stroke="#0b2a45" width={4.6} scale={1.15} />
        <circle cx={CX} cy={CY} r="7" fill="#0b2a45" />
        <circle cx={CX} cy={CY} r="3" fill="#ffffff" />
      </svg>
      <div
        className={
          dark
            ? "w-[112px] shrink-0 rounded-md bg-white/10 px-1.5 py-1 text-white ring-1 ring-white/25 shadow-[0_6px_16px_-10px_rgba(0,0,0,0.9)]"
            : "shrink-0 rounded-lg bg-white/90 px-2 py-1.5 text-navy shadow-[0_6px_16px_-10px_rgba(0,0,0,0.9)]"
        }
      >
        {retornoOeste !== undefined && (
          <div className="mb-1 rounded-md bg-[#39ff14] px-1.5 py-1 text-navy ring-1 ring-white/80 shadow-[0_4px_12px_-6px_rgba(57,255,20,0.9)]">
            <p className="text-[7px] font-extrabold uppercase leading-none tracking-[0.06em]">
              {retornoOesteLabel ?? "Falta retornar"}
            </p>
            <p className="num text-[17px] font-extrabold leading-tight">{fmt(retornoOeste)}</p>
          </div>
        )}
        <div className="flex items-center gap-1">
          <span className="inline-block h-1.5 w-2 shrink-0 rounded-full bg-[#00e676] ring-1 ring-navy" />
          <span className="text-[6.5px] font-bold uppercase leading-[1.15] tracking-[0.02em]">{legend.realizado2026}</span>
        </div>
        <p className={cn("num text-[13px] font-extrabold leading-tight", realizado2026 < 0 && "text-[#ff8a80]")}>
          {fmt(realizado2026)}
        </p>
        <div className="mt-0.5 flex items-center gap-1">
          <span className="inline-block h-1.5 w-2 shrink-0 rounded-full bg-[#ffd400] ring-1 ring-navy/60" />
          <span className="text-[6.5px] font-bold uppercase leading-[1.15] tracking-[0.02em]">{legend.previsto2026}</span>
        </div>
        <p className={cn("num text-[11px] font-bold leading-tight", previsto2026 < 0 && "text-[#ffd400]")}>
          {fmt(previsto2026)}
        </p>
        <div className="mt-0.5 flex items-center gap-1">
          <span className="inline-block h-1.5 w-2 shrink-0 rounded-full bg-[#0a0a0a] ring-1 ring-white/70" />
          <span className="text-[6.5px] font-bold uppercase leading-[1.15] tracking-[0.02em]">{legend.realizado2025}</span>
        </div>
        <p className="num text-[11px] font-bold leading-tight">{fmt(realizado2025)}</p>
      </div>
    </div>
  );
}
