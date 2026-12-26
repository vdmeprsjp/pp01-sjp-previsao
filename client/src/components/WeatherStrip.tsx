import { useEffect, useRef } from "react";
import { CloudSun, Droplets, RefreshCw, Thermometer } from "lucide-react";
import { weatherInfo } from "@shared/weather";
import { trpc } from "@/lib/trpc";
import { fmt, timeInSP } from "@/lib/format";
import { cn } from "@/lib/utils";

const ICONS: Record<string, string> = {
  sun: "☀️",
  "cloud-sun": "⛅",
  cloud: "☁️",
  fog: "🌫️",
  drizzle: "🌦️",
  rain: "🌧️",
  storm: "⛈️",
  snow: "❄️",
};

export function WeatherStrip({ date }: { date: string }) {
  const utils = trpc.useUtils();
  const firstLoad = useRef(true);
  const query = trpc.vdm.weather.useQuery(
    { date },
    {
      enabled: Boolean(date),
      staleTime: 0,
      refetchOnMount: "always",
      refetchOnWindowFocus: true,
      // se a primeira consulta ainda não tiver resposta, tenta de novo em poucos segundos
      refetchInterval: query => (query.state.data ? false : 4000),
    }
  );

  // force a fresh reading on every page open, not only on first mount
  useEffect(() => {
    if (!date) return;
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    void utils.vdm.weather.invalidate({ date });
  }, [date, utils]);

  const simeparQuery = trpc.vdm.simepar.useQuery(undefined, {
    staleTime: 15 * 60 * 1000,
    refetchOnMount: "always",
  });
  const weather = query.data;
  const simepar = simeparQuery.data;

  return (
    <section className="epr-card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-1.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-soft">
          <CloudSun className="h-3.5 w-3.5 text-navy" />
          Previsão do tempo
        </p>
        <div className="flex items-center gap-2 text-[11px] text-ink-soft">
          {weather?.fetchedAt && <span>automática · atualizado às {timeInSP(weather.fetchedAt)}</span>}
          <button
            type="button"
            onClick={() => void utils.vdm.weather.invalidate({ date })}
            className="rounded p-1 text-ink-soft transition hover:bg-mist hover:text-navy"
            aria-label="Atualizar previsão do tempo"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", query.isFetching && "animate-spin")} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-px bg-line">
        {(weather?.cities ?? []).map(city => {
          const summary = city.summary;
          const info = weatherInfo(summary?.code);
          return (
            <div key={city.key} className="flex flex-col items-center gap-0.5 bg-white/10 px-1.5 py-1.5 text-center sm:flex-row sm:gap-2 sm:px-3 sm:text-left">
              <span className="text-sm leading-none sm:text-base" aria-hidden>
                {ICONS[info.icon] ?? "🌤️"}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold text-navy sm:text-[11px]">{city.name}</p>
                <p className="flex items-center justify-center gap-1.5 text-[10px] text-ink-soft sm:justify-start sm:text-[11px]">
                  <span className="inline-flex items-center gap-0.5">
                    <span className="num font-semibold text-ink">{fmt(summary?.tMin)}°</span>
                    <span className="num">{fmt(summary?.tMax)}°</span>
                  </span>
                  <span className="inline-flex items-center gap-0.5">
                    <span className="num">{fmt(summary?.rainSum)}mm</span>
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-semibold text-[#1d6fa5]">
                    <Droplets className="h-2.5 w-2.5" />
                    <span className="num">{summary?.rainProb ?? 0}%</span>
                  </span>
                </p>
              </div>
            </div>
          );
        })}
        {!weather && (
          <p className="col-span-3 bg-white/70 px-3 py-2 text-[11px] text-ink-soft">
            {query.isLoading ? "Carregando previsão do tempo…" : "Clima indisponível agora."}
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-line/70 bg-white/40 px-3 py-1 text-[9px] leading-tight text-ink-soft">
        <span className="truncate">
          leitura automática · fonte {weather?.source ?? "Open-Meteo"}
          {weather?.fetchedAt ? ` · ${timeInSP(weather.fetchedAt)}` : ""}
        </span>
        <a
          href={simepar?.url ?? "https://www.simepar.br/prognozweb/simepar/previsao_tempo"}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 font-semibold text-navy underline-offset-2 hover:underline"
        >
          Simepar ↗
        </a>
      </div>
    </section>
  );
}
