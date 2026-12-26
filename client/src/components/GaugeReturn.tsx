import { useMemo } from "react";
import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";
import { fmt, fmtPercent } from "@/lib/format";

interface GaugeReturnProps {
  date: string;
  previsto: number;
  realizado: number;
}

const START = 210;
const SWEEP = 240;

function polar(cx: number, cy: number, radius: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + radius * Math.cos(rad), y: cy - radius * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, radius: number, from: number, to: number) {
  const start = polar(cx, cy, radius, from);
  const end = polar(cx, cy, radius, to);
  const large = Math.abs(from - to) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${large} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function niceMax(value: number) {
  const base = Math.max(5000, value);
  const step = base > 50000 ? 10000 : 5000;
  return Math.ceil((base * 1.08) / step) * step;
}

export function GaugeReturn({ date, previsto, realizado }: GaugeReturnProps) {
  const max = useMemo(() => niceMax(Math.max(previsto, realizado)), [previsto, realizado]);
  const pct = previsto > 0 ? (realizado / previsto) * 100 : 0;
  const saldo = Math.max(0, previsto - realizado);
  const angleOf = (value: number) => START - (Math.min(value, max) / max) * SWEEP;

  const cx = 150;
  const cy = 112;
  const radius = 100;

  const ticks = useMemo(() => {
    const major = max / 5;
    const minor = major / 5;
    const items: { angle: number; major: boolean; label?: string }[] = [];
    for (let value = 0; value <= max + 0.1; value += minor) {
      const isMajor = Math.abs(value % major) < 0.01;
      items.push({
        angle: angleOf(value),
        major: isMajor,
        label: isMajor ? fmt(Math.round(value)) : undefined,
      });
    }
    return items;
  }, [max]);

  const needleAngle = angleOf(realizado);

  return (
    <Link
      href={`/remanescentes/${date}#retorno`}
      className="epr-card group flex flex-col overflow-hidden p-3 transition hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">Retorno do domingo</p>
        <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-soft transition group-hover:text-navy" />
      </div>

      <svg viewBox="0 0 300 238" className="mt-1 w-full" role="img" aria-label={`Retorno ${fmt(realizado)} de ${fmt(previsto)}`}>
        <defs>
          <linearGradient id="dial" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#152a4a" />
            <stop offset="100%" stopColor="#0b1626" />
          </linearGradient>
          <linearGradient id="progress" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#1f9d63" />
            <stop offset="100%" stopColor="#3fd08a" />
          </linearGradient>
        </defs>

        {/* mostrador */}
        <circle cx={cx} cy={cy} r={radius + 12} fill="url(#dial)" />
        <circle cx={cx} cy={cy} r={radius + 12} fill="none" stroke="#2b466f" strokeWidth="1" />

        {/* trilha e progresso */}
        <path d={arcPath(cx, cy, radius, START, START - SWEEP)} fill="none" stroke="#22385c" strokeWidth="10" strokeLinecap="round" />
        {realizado > 0 && (
          <path
            d={arcPath(cx, cy, radius, START, Math.max(needleAngle, START - 0.5))}
            fill="none"
            stroke="url(#progress)"
            strokeWidth="10"
            strokeLinecap="round"
          />
        )}
        {/* zona vermelha */}
        <path
          d={arcPath(cx, cy, radius, angleOf(max * 0.9), START - SWEEP)}
          fill="none"
          stroke="#e23b3b"
          strokeWidth="10"
          strokeLinecap="round"
          opacity="0.9"
        />

        {/* marcações */}
        {ticks.map((tick, index) => {
          const outer = polar(cx, cy, radius - 14, tick.angle);
          const inner = polar(cx, cy, radius - (tick.major ? 26 : 20), tick.angle);
          return (
            <line
              key={index}
              x1={outer.x}
              y1={outer.y}
              x2={inner.x}
              y2={inner.y}
              stroke={tick.major ? "#dbe6f5" : "#5c7599"}
              strokeWidth={tick.major ? 2.2 : 1.1}
              strokeLinecap="round"
            />
          );
        })}
        {ticks
          .filter(tick => tick.label)
          .map((tick, index) => {
            const label = polar(cx, cy, radius - 40, tick.angle);
            return (
              <text
                key={index}
                x={label.x}
                y={label.y + 3}
                textAnchor="middle"
                fontSize="9"
                fontWeight="600"
                fill="#b8c8de"
              >
                {tick.label}
              </text>
            );
          })}

        {/* agulha */}
        <g transform={`rotate(${90 - needleAngle} ${cx} ${cy})`} style={{ transition: "transform 900ms cubic-bezier(.2,.8,.2,1)" }}>
          <polygon points={`${cx - 4},${cy + 6} ${cx + 4},${cy + 6} ${cx + radius - 34},${cy}`} fill="#e23b3b" />
          <polygon points={`${cx - 4},${cy + 6} ${cx + radius - 34},${cy} ${cx + radius - 30},${cy - 2} ${cx - 2},${cy + 2}`} fill="#ff6b6b" opacity="0.7" />
        </g>
        <circle cx={cx} cy={cy} r="9" fill="#0b1626" stroke="#3b5a86" strokeWidth="2" />
        <circle cx={cx} cy={cy} r="3" fill="#ff6b6b" />

        {/* leitura digital */}
        <rect x={cx - 62} y={cy + 48} width="124" height="30" rx="6" fill="#0a1523" stroke="#2b466f" />
        <text x={cx} y={cy + 68} textAnchor="middle" fontSize="17" fontWeight="700" fill="#f3f7fc" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
          {fmt(realizado)}
        </text>
        <text x={cx} y={cy + 96} textAnchor="middle" fontSize="8.5" letterSpacing="1.4" fill="#a6b8cd">
          CONTAGIROS · VEÍCULOS
        </text>
      </svg>

      <div className="mt-auto grid grid-cols-2 gap-2 border-t border-line pt-2 text-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.12em] text-ink-soft">Previsto</p>
          <p className="num text-sm font-bold text-navy">{fmt(previsto)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-[0.12em] text-ink-soft">Retornado</p>
          <p className="num text-sm font-bold text-green-dark">
            {fmt(realizado)} <span className="text-[11px] font-semibold">· {fmtPercent(pct)}</span>
          </p>
        </div>
      </div>
      <p className="mt-1 text-center text-[11px] text-ink-soft">
        saldo para voltar <span className="num font-semibold text-navy">{fmt(saldo)}</span>
      </p>
    </Link>
  );
}
