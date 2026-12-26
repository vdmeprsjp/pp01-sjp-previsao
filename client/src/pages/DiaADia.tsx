import { useMemo } from "react";
import { Link } from "wouter";
import { CloudRain } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { fmt } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ALTA_TEMPORADA } from "@shared/altaTemporada";
import { FLOW_LEVEL_STYLE, flowLevel, type FlowLevel } from "@shared/flowLevel";
import { formatDateBR, todayISO } from "@shared/vdm";
import { WeatherStrip } from "@/components/WeatherStrip";

const SHORT_WEEKDAY: Record<string, string> = {
  SEGUNDA: "seg",
  TERCA: "ter",
  QUARTA: "qua",
  QUINTA: "qui",
  SEXTA: "sex",
  SABADO: "sáb",
  DOMINGO: "dom",
};

// Botões da tela: de 22/12 a 10/01.
const FIRST = "2026-12-22";
const LAST = "2027-01-10";

export default function DiaADia() {
  const listQuery = trpc.vdm.list.useQuery(undefined, { refetchInterval: 60_000 });
  const realizedByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of listQuery.data?.days ?? []) {
      const actual = item.stats.actualTotal;
      if (actual > 0) map.set(item.day.date, actual);
    }
    return map;
  }, [listQuery.data]);

  const today = listQuery.data?.today || todayISO();
  const seasonDays = ALTA_TEMPORADA.filter(day => day.date >= FIRST && day.date <= LAST);
  const datesKey = seasonDays.map(day => day.date).join(",");

  const weatherQuery = trpc.vdm.weatherSeason.useQuery(
    { dates: seasonDays.map(day => day.date) },
    {
      staleTime: 10 * 60 * 1000,
      refetchInterval: query => {
        const rows = query.state.data;
        if (!rows) return 5000;
        // as primeiras leituras do Open-Meteo chegam em segundo plano: tenta de novo
        // (dias além dos 16 da previsão só aparecem quando a data se aproxima)
        if (query.state.dataUpdateCount > 40) return false;
        return rows.some(row => !row.ready) ? 5000 : false;
      },
    }
  );
  const weatherByDate = useMemo(() => {
    const map = new Map<string, { pct: number; kind: "rain" | "hot_cloudy" | null; prob: number; city: string | null }>();
    for (const row of weatherQuery.data ?? []) {
      map.set(row.date, { pct: row.outlook.pct, kind: row.outlook.kind, prob: row.outlook.prob, city: row.outlook.city });
    }
    return map;
  }, [weatherQuery.data, datesKey]);

  const days = seasonDays.map(day => {
    const realized = realizedByDate.get(day.date) ?? null;
    const weather = weatherByDate.get(day.date);
    const dropPct = weather?.kind ? weather.pct : 0;
    const adjusted = realized === null && dropPct ? day.forecast * (1 - dropPct / 100) : day.forecast;
    const value = realized ?? adjusted;
    return { ...day, realized, weather, dropPct, adjusted, value, level: flowLevel(value) as FlowLevel };
  });

  const rainyDays = days.filter(day => day.dropPct > 0 && day.realized === null).length;
  const counts = days.reduce(
    (acc, day) => ({ ...acc, [day.level]: acc[day.level] + 1 }),
    { low: 0, yellow: 0, orange: 0, red: 0 } as Record<FlowLevel, number>
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">Alta temporada</p>
        <h1 className="text-xl font-bold text-navy">Previsão dia a dia · 22/12/2026 a 10/01/2027</h1>
        <p className="text-xs text-ink-soft">
          Toque no dia para abrir os velocímetros e lançar o realizado · chuva reduz o previsto em 32%
        </p>
      </div>

      <WeatherStrip date={today} />

      <div className="epr-card flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-[10px] text-ink-soft">
        {(Object.keys(FLOW_LEVEL_STYLE) as FlowLevel[]).map(level => (
          <span key={level} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: FLOW_LEVEL_STYLE[level].bg }} />
            {FLOW_LEVEL_STYLE[level].label}
            {level !== "low" && <span className="num font-semibold text-ink">{fmt(counts[level])} dias</span>}
          </span>
        ))}
        <span className="flex items-center gap-1 text-[#c62828]">
          <CloudRain className="h-3 w-3" />
          {rainyDays} com chuva
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
        {days.map(day => {
          const style = FLOW_LEVEL_STYLE[day.level];
          const isToday = day.date === today;
          const isPast = day.date < today;
          return (
            <Link
              key={day.date}
              href={`/?data=${day.date}`}
              className={cn(
                "epr-card relative flex flex-col items-center rounded-xl px-1.5 py-2 text-center transition hover:scale-[1.02] hover:shadow-lg",
                isToday && "ring-2 ring-green",
                isPast && day.realized === null && "opacity-55"
              )}
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-soft">
                {SHORT_WEEKDAY[day.weekday]} {formatDateBR(day.date).slice(0, 5)}
              </span>
              <span
                className="num mt-1 w-full rounded-lg px-1 py-1 text-sm font-bold leading-tight shadow-sm"
                style={{ backgroundColor: style.bg, color: style.fg }}
              >
                {fmt(day.value)}
              </span>
              {day.dropPct > 0 && day.realized === null && (
                <span className="mt-1 flex items-center gap-0.5 text-[9px] font-semibold leading-none text-[#c62828]">
                  <CloudRain className="h-2.5 w-2.5" />−{day.dropPct}% · {Math.round(day.weather?.prob ?? 0)}%
                </span>
              )}
              <span className="num mt-1 text-[9px] leading-none text-ink-soft">
                {day.realized !== null ? "realizado" : `25 ${fmt(day.ref2025.total)}`}
              </span>
              <span className="num mt-0.5 text-[9px] leading-none text-ink-soft/80">24 {fmt(day.ref2024Total)}</span>
            </Link>
          );
        })}
      </div>

      <p className="pb-2 text-center text-[10px] text-ink-soft">
        2026 = mesmo dia da semana de 2025 + percentual · qui +4,2% · sex +3,8% · sáb +3,7% · dom +3,9% · seg a qua +3,5%
      </p>
    </div>
  );
}
