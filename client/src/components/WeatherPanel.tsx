import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, Snowflake, Sun, Wind, Droplets, Thermometer, Undo2 } from "lucide-react";
import type { WeatherResponse } from "@shared/weather";
import { RAIN_DROP_PCT, rainOutlook, weatherInfo } from "@shared/weather";
import { fmt, timeInSP } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const ICONS = {
  sun: Sun,
  "cloud-sun": CloudSun,
  cloud: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  storm: CloudLightning,
  snow: Snowflake,
} as const;

function WeatherIcon({ code, className }: { code: number | null | undefined; className?: string }) {
  const info = weatherInfo(code);
  const Icon = ICONS[info.icon];
  return <Icon className={className} />;
}

export function WeatherPanel({
  weather,
  date,
  loading,
  rainPct = 0,
  rainBaseTotal,
  onApplyRain,
  onRemoveRain,
  rainPending,
}: {
  weather: WeatherResponse | null | undefined;
  date: string;
  loading?: boolean;
  rainPct?: number;
  rainBaseTotal?: number | null;
  onApplyRain?: () => Promise<unknown>;
  onRemoveRain?: () => Promise<unknown>;
  rainPending?: boolean;
}) {
  const [year, month, day] = date.split("-");
  const maxRain = Math.max(0.1, ...(weather?.cities.flatMap(city => city.hourly.map(hour => hour.precip ?? 0)) ?? []));
  const outlook = rainOutlook(weather);

  return (
    <section className="epr-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-navy">Previsão do tempo</h2>
          <p className="text-xs text-ink-soft">
            Matinhos, São José dos Pinhais e Morretes · {day}/{month}/{year}
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-ink-soft">
          {weather && (
            <span className="rounded-full bg-green-soft px-2 py-0.5 font-medium text-green-dark">
              atualizado às {timeInSP(weather.fetchedAt)}
            </span>
          )}
          <span className="hidden sm:inline">{weather?.source ?? "Open-Meteo"}</span>
        </div>
      </div>

      {loading && !weather && (
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          {[0, 1, 2].map(index => (
            <div key={index} className="h-32 animate-pulse rounded-xl bg-mist" />
          ))}
        </div>
      )}

      {!loading && !weather && (
        <p className="px-4 py-6 text-sm text-ink-soft">
          Clima indisponível agora. Os dados do VDM continuam funcionando normalmente.
        </p>
      )}

      {weather && (
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          {weather.cities.map(city => {
            const summary = city.summary;
            const info = weatherInfo(summary?.code);
            const rainy = (summary?.rainProb ?? 0) >= 60 || (summary?.rainSum ?? 0) >= 5;
            return (
              <div key={city.key} className="rounded-xl border border-line bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-navy">{city.name}</p>
                    <p className="text-[11px] uppercase tracking-wider text-ink-soft">{city.state}</p>
                  </div>
                  <span
                    className={cn(
                      "flex h-10 w-10 items-center justify-center rounded-xl",
                      rainy ? "bg-[#eaf2fb] text-navy" : "bg-[#fff6e5] text-orange"
                    )}
                  >
                    <WeatherIcon code={summary?.code} className="h-6 w-6" />
                  </span>
                </div>

                <p className="mt-1 text-xs font-medium text-ink">{info.label}</p>

                <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-ink-soft">
                  <span className="inline-flex items-center gap-1 text-ink">
                    <Thermometer className="h-3.5 w-3.5 text-ink-soft" />
                    <span className="num font-semibold">{fmt(summary?.tMin)}°</span>
                    <span className="text-ink-soft">/</span>
                    <span className="num font-semibold">{fmt(summary?.tMax)}°</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Droplets className="h-3.5 w-3.5" />
                    <span className="num">{fmt(summary?.rainProb)}%</span>
                    <span className="text-ink-soft/70">· {fmt(summary?.rainSum, 1)} mm</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Wind className="h-3.5 w-3.5" />
                    <span className="num">{fmt(summary?.windMax)} km/h</span>
                  </span>
                </div>

                <div className="mt-3 flex h-10 items-end gap-[2px]" aria-hidden>
                  {city.hourly.map(hour => {
                    const height = hour.precip ? Math.max(3, (hour.precip / maxRain) * 38) : 2;
                    return (
                      <div
                        key={hour.hour}
                        title={`${String(hour.hour).padStart(2, "0")}h · ${fmt(hour.precip, 1)} mm · ${fmt(hour.prob)}%`}
                        className={cn("flex-1 rounded-sm", hour.precip ? "bg-[#5b8bc9]" : "bg-navy-100")}
                        style={{ height }}
                      />
                    );
                  })}
                </div>
                <div className="mt-1 flex justify-between text-[10px] text-ink-soft/70">
                  <span>00h</span>
                  <span>12h</span>
                  <span>23h</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {weather && (onApplyRain || onRemoveRain) && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5",
            rainPct > 0 ? "bg-[#eaf2fb]" : outlook.rainy ? "bg-[#fff8ea]" : "bg-white"
          )}
        >
          <div className="flex items-start gap-2">
            <CloudRain className={cn("mt-0.5 h-4 w-4", outlook.rainy || rainPct > 0 ? "text-navy" : "text-ink-soft")} />
            <div>
              <p className="text-[13px] font-medium text-ink">
                {rainPct > 0 ? (
                  <>
                    Ajuste de chuva aplicado: previsão reduzida em {fmt(rainPct)}%
                    {rainBaseTotal ? ` (de ${fmt(rainBaseTotal)} para ${fmt(rainBaseTotal * (1 - rainPct / 100))})` : ""}
                  </>
                ) : outlook.rainy ? (
                  <>Chuva prevista — regra EPR: a previsão cai {RAIN_DROP_PCT}%</>
                ) : (
                  <>Sem chuva relevante prevista para o dia</>
                )}
              </p>
              <p className="text-[11px] text-ink-soft">
                {outlook.rainy
                  ? `Até ${fmt(outlook.prob)}% de chuva${outlook.city ? ` em ${outlook.city}` : ""} · ${fmt(outlook.mm, 1)} mm acumulados`
                  : `Máxima de ${fmt(outlook.prob)}% e ${fmt(outlook.mm, 1)} mm entre as três cidades`}
                {" · "}
                só o fluxo previsto muda; a referência de 2025 não é alterada
              </p>
            </div>
          </div>
          {rainPct > 0 ? (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 border-navy/20 bg-white text-xs"
              disabled={rainPending}
              onClick={() => onRemoveRain?.()}
            >
              <Undo2 className="h-3.5 w-3.5" />
              Remover ajuste
            </Button>
          ) : (
            <Button
              size="sm"
              className="gap-1.5 bg-navy text-xs"
              disabled={rainPending}
              onClick={() => onApplyRain?.()}
            >
              <CloudRain className="h-3.5 w-3.5" />
              Aplicar −{RAIN_DROP_PCT}%
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
