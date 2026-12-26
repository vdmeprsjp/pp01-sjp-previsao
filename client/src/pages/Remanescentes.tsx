import { Link } from "wouter";
import { SundaySwitch, toSundayOptions } from "@/components/SundaySwitch";
import { ArrowUpRight, Hourglass } from "lucide-react";
import { formatDateBR, weekdayLabel } from "@shared/vdm";
import { trpc } from "@/lib/trpc";
import { fmt, fmtPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function Remanescentes() {
  const listQuery = trpc.vdm.list.useQuery(undefined, { refetchInterval: 60_000 });
  const days = (listQuery.data?.days ?? []).filter(item => item.day.remanescente !== null);
  const total = days.reduce((sum, item) => sum + (item.day.remanescente ?? 0), 0);
  const totalForecast = days.reduce((sum, item) => sum + item.stats.forecastTotal, 0);
  const today = listQuery.data?.today ?? "";
  const nearest = days.find(item => item.day.date >= today)?.day.date ?? days[days.length - 1]?.day.date ?? null;

  return (
    <div className="space-y-4">
      <div>
        <p className="label-xs">Acompanhamento</p>
        <h1 className="mt-0.5 text-xl font-bold text-navy sm:text-2xl">Remanescentes</h1>
        <p className="mt-0.5 text-sm text-ink-soft">
          Cada domingo em evidência, com tela própria para o remanescente e o saldo de retorno.
        </p>
      </div>
      <SundaySwitch options={toSundayOptions(days)} variant="light" />


      <div className="grid gap-3 sm:grid-cols-3">
        <div className="epr-card flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy text-white">
            <Hourglass className="h-5 w-5" />
          </span>
          <div>
            <p className="label-xs">Total de remanescentes</p>
            <p className="num text-2xl font-bold text-navy">{fmt(total)}</p>
            <p className="text-[11px] text-ink-soft">soma dos domingos com remanescente</p>
          </div>
        </div>
        <div className="epr-card p-4">
          <p className="label-xs">Dias com remanescente</p>
          <p className="num mt-1 text-2xl font-bold text-navy">{days.length}</p>
          <p className="text-[11px] text-ink-soft">domingos com remanescente</p>
        </div>
        <div className="epr-card p-4">
          <p className="label-xs">VDM previsto nesses dias</p>
          <p className="num mt-1 text-2xl font-bold text-navy">{fmt(totalForecast)}</p>
          <p className="text-[11px] text-ink-soft">
            remanescente equivale a {fmtPercent(totalForecast ? (total / totalForecast) * 100 : 0)} do previsto
          </p>
        </div>
      </div>

      {listQuery.isLoading && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="h-64 animate-pulse rounded-xl bg-white" />
          <div className="h-64 animate-pulse rounded-xl bg-white" />
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {days.map(({ day, stats, totals }) => {
          const isNext = day.date === nearest;
          const [, month, dayNumber] = day.date.split("-");
          const share = total > 0 ? ((day.remanescente ?? 0) / total) * 100 : 0;
          return (
            <Link
              key={day.date}
              href={`/remanescentes/${day.date}`}
              className={cn(
                "epr-card group flex flex-col overflow-hidden transition",
                isNext
                  ? "border-green/50 ring-2 ring-green/50 shadow-md hover:shadow-lg"
                  : "opacity-80 hover:border-navy/30 hover:opacity-100 hover:shadow-md"
              )}
            >
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 flex-col items-center justify-center rounded-xl bg-navy text-white">
                    <span className="num text-base font-bold leading-none">{dayNumber}</span>
                    <span className="text-[9px] uppercase tracking-wide text-white/70">{month}/26</span>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-navy">
                      {weekdayLabel(day.date)} · {formatDateBR(day.date)}
                    </p>
                    <p className="text-[11px] uppercase tracking-wide text-ink-soft">Domingo</p>
                  </div>
                </div>
                {isNext ? (
                  <span className="flex items-center gap-1 rounded-full bg-green px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                    Próximo
                  </span>
                ) : (
                  <ArrowUpRight className="h-4 w-4 text-ink-soft transition group-hover:text-navy" />
                )}
              </div>

              <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3">
                <div className="col-span-2 bg-navy px-4 py-4 text-white sm:col-span-1">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-white/60">Remanescente 2026</p>
                  <p className="num mt-1 text-3xl font-bold leading-none">{fmt(day.remanescente)}</p>
                  <p className="mt-1 text-[11px] text-white/60">{fmtPercent(share)} do total dos domingos</p>
                </div>
                <div className="bg-white px-4 py-4">
                  <p className="label-xs">Remanescente 2025</p>
                  <p className="num mt-1 text-xl font-bold text-ink">{fmt(day.refRemanescente)}</p>
                  {day.refRemanescente && day.remanescente !== null ? (
                    <p
                      className={cn(
                        "num mt-1 text-[11px] font-semibold",
                        (day.remanescente ?? 0) >= day.refRemanescente ? "text-green-dark" : "text-[#c08a1d]"
                      )}
                    >
                      {(day.remanescente ?? 0) >= day.refRemanescente ? "+" : ""}
                      {fmtPercent((((day.remanescente ?? 0) / day.refRemanescente) - 1) * 100)}
                      <span className="ml-1 font-normal text-ink-soft">vs 2026</span>
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-ink-soft">sem valor</p>
                  )}
                </div>
                <div className="bg-white px-4 py-4">
                  <p className="label-xs">Retorno Dom</p>
                  <p className="num mt-1 text-xl font-bold text-ink">{fmt(day.retornoDom)}</p>
                  <p className="mt-1 text-[11px] text-ink-soft">
                    saldo p/ voltar{" "}
                    <span className="num font-semibold text-ink">
                      {fmt(Math.max(0, (day.retornoDom ?? 0) - totals.oeste.actual))}
                    </span>
                  </p>
                  <p className="text-[11px] text-ink-soft">2025 {fmt(day.refRetornoDom)}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 px-4 py-3 text-[12px] text-ink-soft sm:grid-cols-4">
                <div>
                  <p className="text-[10px] uppercase tracking-wide">Descida Litoral</p>
                  <p className="num font-semibold text-ink">{fmt(day.descidaLitoral)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide">Subida Curitiba</p>
                  <p className="num font-semibold text-ink">{fmt(day.subidaCuritiba)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide">PR-410</p>
                  <p className="num font-semibold text-ink">{fmt(day.fluxoPr410)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide">PR-412</p>
                  <p className="num font-semibold text-ink">{fmt(day.fluxoPr412)}</p>
                </div>
              </div>

              <div className="mt-auto border-t border-line px-4 py-2.5">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-dark">
                  Abrir tela do remanescente
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {!listQuery.isLoading && days.length === 0 && (
        <div className="epr-card px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-navy">Nenhum dia com remanescente</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Lance o indicador Remanescente em Previsão do dia para ele aparecer aqui.
          </p>
        </div>
      )}

      <p className={cn("px-1 text-[11px] text-ink-soft")}>
        O remanescente de 2026 vem do indicador lançado na planilha; o de 2025 é estimado pela participação do mesmo dia
        do ano passado e pode ser ajustado na tela do dia. O remanescente de cada período é o previsto do período menos
        o realizado já lançado.
      </p>
    </div>
  );
}
