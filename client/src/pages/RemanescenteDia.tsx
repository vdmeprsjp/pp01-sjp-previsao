import { useMemo } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { ArrowLeft, ArrowUpRight, CornerDownRight, Hourglass } from "lucide-react";
import {
  allPeriodStats,
  currentHour,
  formatDateBR,
  formatHour,
  weekdayLabel,
  PERIODS as PERIOD_LIST,
  type IndicatorKey,
} from "@shared/vdm";
import { trpc } from "@/lib/trpc";
import { fmt, fmtPercent, timeAgo } from "@/lib/format";
import { useOperatorContext } from "@/contexts/OperatorContext";
import { NumberField } from "@/components/NumberField";
import { IndicatorsCard } from "@/components/IndicatorsCard";
import { SundaySwitch, toSundayOptions } from "@/components/SundaySwitch";
import { periodStats } from "@shared/vdm";
import { cn } from "@/lib/utils";

export default function RemanescenteDia() {
  const [, params] = useRoute<{ date: string }>("/remanescentes/:date");
  const [, navigate] = useLocation();
  const date = params?.date ?? "";
  const { operator } = useOperatorContext();
  const utils = trpc.useUtils();

  const query = trpc.vdm.get.useQuery({ date }, { enabled: Boolean(date), refetchInterval: 60_000 });
  const listQuery = trpc.vdm.list.useQuery(undefined, { refetchInterval: 60_000 });

  const invalidate = () => {
    void utils.vdm.get.invalidate({ date });
    void utils.vdm.list.invalidate();
  };
  const setIndicators = trpc.vdm.setIndicators.useMutation({ onSuccess: invalidate });
  const setReference = trpc.vdm.setReference.useMutation({ onSuccess: invalidate });
  const setHourTotal = trpc.vdm.setHourTotal.useMutation({ onSuccess: invalidate });

  const data = query.data;
  const hours = data?.hours ?? [];
  const returnTotal = data?.day.retornoDom ?? 0;
  const fluxoSerras = (data?.day.fluxoPr410 ?? 0) + (data?.day.fluxoPr412 ?? 0);
  const periods = useMemo(() => allPeriodStats(hours), [hours]);
  const returnPeriods = useMemo(() => {
    const base = PERIOD_LIST.map(period => periodStats(hours, period, "oeste"));
    const oesteTotal = base.reduce((sum, item) => sum + item.forecast, 0);
    const scale = oesteTotal > 0 ? (returnTotal / oesteTotal) : 1;
    return base.map(item => {
      const forecast = Math.round(item.forecast * scale * 100) / 100;
      return { ...item, forecast, remaining: Math.max(0, forecast - item.actual) };
    });
  }, [hours, returnTotal]);

  const allDates = (listQuery.data?.days ?? []).map(item => item.day.date).sort();
  const periodDates = useMemo(() => {
    const index = allDates.indexOf(date);
    if (index < 0) return [date];
    const result = [allDates[index]];
    for (let cursor = index - 1; cursor >= 0 && result.length < 4; cursor -= 1) {
      const prev = new Date(`${allDates[cursor]}T12:00:00`).getTime();
      const next = new Date(`${result[0]}T12:00:00`).getTime();
      if (Math.round((next - prev) / 86400000) !== 1) break;
      result.unshift(allDates[cursor]);
    }
    return result;
  }, [allDates, date]);

  const periodRem = trpc.vdm.periodRemaining.useQuery(
    { dates: periodDates, lastHour: 13 },
    { enabled: Boolean(date) && periodDates.length > 0, refetchInterval: 60_000 }
  );
  const remRow = periodRem.data?.rows.find(row => row.date === date) ?? null;
  const remPending = (periodRem.data?.rows ?? []).reduce((sum, row) => sum + (row.pending ?? 0), 0);

  const today = listQuery.data?.today ?? "";
  const siblings = (listQuery.data?.days ?? []).filter(
    item => item.day.remanescente !== null && item.day.date !== date
  );

  if (query.isLoading) {
    return (
      <div className="space-y-3">
        <div className="h-40 animate-pulse rounded-xl bg-white" />
        <div className="h-56 animate-pulse rounded-xl bg-white" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="epr-card px-6 py-12 text-center">
        <h2 className="text-base font-semibold text-navy">Dia não encontrado</h2>
        <p className="mt-1 text-sm text-ink-soft">Não há previsão para {formatDateBR(date)}.</p>
        <button
          type="button"
          onClick={() => navigate("/remanescentes")}
          className="mt-4 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white"
        >
          Voltar para Remanescentes
        </button>
      </div>
    );
  }

  const day = data.day;
  const stats = data.stats;
  const isToday = day.date === today;
  const nowHour = currentHour();
  const remainingForecast = Math.max(0, stats.forecastTotal - stats.actualTotal);
  const oesteForecast = data.totals.oeste.forecast;
  const oesteRemaining = Math.max(0, oesteForecast - data.totals.oeste.actual);
  const returnDone = data.totals.oeste.actual;
  const returnBalance = Math.max(0, (day.retornoDom ?? 0) - returnDone);
  const returnPercent = day.retornoDom ? Math.min(100, (returnDone / day.retornoDom) * 100) : 0;
  const periodRemaining = periods.reduce((sum, period) => sum + period.remaining, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/remanescentes"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-soft hover:text-navy"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Remanescentes
          </Link>
          <h1 className="mt-1 text-xl font-bold text-navy sm:text-2xl">
            Remanescente de {formatDateBR(day.date)}
          </h1>
          <p className="text-sm text-ink-soft">
            {weekdayLabel(day.date)} · atualizado {timeAgo(stats.lastUpdate)}
            {stats.lastUpdateBy ? ` por ${stats.lastUpdateBy}` : ""}
          </p>
                </div>
        <SundaySwitch options={toSundayOptions(listQuery.data?.days ?? [])} active={day.date} variant="light" />

        <Link href={`/?data=${day.date}`} className="text-xs font-semibold text-green-dark hover:underline">
          Lançar no painel
        </Link>
      </div>

      <section className="grid grid-cols-3 gap-1.5">
        <div
          className="rounded-lg border border-[#2f7d3a]/40 px-2 py-1.5"
          style={{
            background: "linear-gradient(135deg, #e6ffd6 0%, #a8f283 28%, #5fd457 55%, #9cf07a 78%, #d9ffc4 100%)",
          }}
        >
          <p className="text-[8px] font-bold uppercase leading-tight tracking-[0.08em] text-black/70">Remanescente</p>
          <p className="num text-lg font-extrabold leading-tight text-black">{fmt(remRow?.remaining ?? 0)}</p>
          <p className="text-[8px] font-medium leading-tight text-black/60">
            L−O de {formatDateBR(periodDates[0]).slice(0, 5)} ao dom 13h
          </p>
        </div>
        <div className="epr-card px-2 py-1.5">
          <p className="text-[8px] font-semibold uppercase leading-tight tracking-[0.08em] text-ink-soft">Oeste s/ lançar</p>
          <p className="num text-lg font-bold leading-tight text-navy">{fmt(remPending)}</p>
          <p className="text-[8px] leading-tight text-ink-soft">horas não monitoradas</p>
        </div>
        <div className="epr-card px-2 py-1.5">
          <p className="text-[8px] font-semibold uppercase leading-tight tracking-[0.08em] text-ink-soft">Serras</p>
          <p className="num text-lg font-bold leading-tight text-navy">{fmt(fluxoSerras)}</p>
          <p className="text-[8px] leading-tight text-ink-soft">
            Grac. {fmt(data?.day.fluxoPr410)} · Guara. {fmt(data?.day.fluxoPr412)}
          </p>
        </div>
      </section>
      <section className="epr-card grid gap-px overflow-hidden bg-line sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-navy px-4 py-4 text-white sm:px-5 sm:py-5">
          <div className="flex items-center gap-2">
            <Hourglass className="h-4 w-4 text-green" />
            <p className="text-[10px] uppercase tracking-[0.14em] text-white/60">Remanescente 2026</p>
          </div>
          <NumberField
            ariaLabel="Remanescente de 2026"
            value={day.remanescente ?? 0}
            inputClassName="mt-2 h-14 border-white/15 bg-white/[0.06] px-3 text-left text-3xl font-bold text-white placeholder:text-white/40 hover:border-white/30 focus:border-green focus:bg-white/10 focus:ring-green/30 sm:text-4xl"
            onCommit={value => setIndicators.mutateAsync({ date: day.date, values: { remanescente: value ?? 0 }, by: operator || null })}
          />
          <p className="mt-1 text-[11px] text-white/60">
            {stats.forecastTotal > 0 ? `${fmtPercent(((day.remanescente ?? 0) / stats.forecastTotal) * 100)} do previsto do dia` : "—"}
          </p>
        </div>

        <div className="bg-white px-4 py-4">
          <div className="flex items-center justify-between gap-1">
            <p className="label-xs">Remanescente 2025</p>
            <span className="rounded bg-mist px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-ink-soft">
              histórico
            </span>
          </div>
          <NumberField
            className="mt-1"
            ariaLabel="Remanescente de 2025"
            value={day.refRemanescente ?? 0}
            onCommit={value => setReference.mutateAsync({ date: day.date, refRemanescente: value ?? 0, by: operator || null })}
          />
          {day.refRemanescente ? (
            <p className="mt-1 text-[11px] text-ink-soft">
              <span
                className={cn(
                  "num font-semibold",
                  (day.remanescente ?? 0) >= day.refRemanescente ? "text-green-dark" : "text-[#c08a1d]"
                )}
              >
                {(day.remanescente ?? 0) >= day.refRemanescente ? "+" : ""}
                {fmtPercent((((day.remanescente ?? 0) / day.refRemanescente) - 1) * 100)}
              </span>{" "}
              vs 2026
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-ink-soft">lance o valor oficial de 2025</p>
          )}
        </div>

        <div className="bg-white px-4 py-4">
          <p className="label-xs">Previsto − realizado</p>
          <p className="num mt-1 text-2xl font-bold text-ink">{fmt(remainingForecast)}</p>
          <p className="mt-1 text-[11px] text-ink-soft">
            previsto {fmt(stats.forecastTotal)} · realizado {fmt(stats.actualTotal)}
          </p>
          <p className="mt-1 text-[11px] text-ink-soft">
            2025: rem {fmt(day.refRemanescente)} · previsto {fmt(day.refTotal)}
          </p>
          <p className="mt-2 text-[11px] text-ink-soft">
            soma dos períodos: <span className="num font-semibold text-ink">{fmt(periodRemaining)}</span>
          </p>
        </div>

        <div className="bg-white px-4 py-4">
          <p className="label-xs">Retorno Dom</p>
          <NumberField
            className="mt-1"
            ariaLabel="Retorno Dom"
            value={day.retornoDom ?? 0}
            onCommit={value => setIndicators.mutateAsync({ date: day.date, values: { retornoDom: value ?? 0 }, by: operator || null })}
          />
          <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-ink-soft">
            <p>
              Descida <span className="num block font-semibold text-ink">{fmt(day.descidaLitoral)}</span>
            </p>
            <p>
              Subida <span className="num block font-semibold text-ink">{fmt(day.subidaCuritiba)}</span>
            </p>
          </div>
        </div>
      </section>


      <IndicatorsCard
        day={day}
        onSave={(values: Partial<Record<IndicatorKey, number | null>>) =>
          setIndicators.mutateAsync({ date: day.date, values, by: operator || null })
        }
      />

      <section id="retorno" className="epr-card scroll-mt-20 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-soft text-green-dark">
              <CornerDownRight className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-navy">Saldo de retorno · domingo</h2>
              <p className="text-xs text-ink-soft">
                Quanto ainda falta voltar para Curitiba (VDM Oeste) até o fim do dia
              </p>
            </div>
          </div>
          <p className="text-[11px] text-ink-soft">
            retorno realizado <span className="num font-semibold text-ink">{fmt(returnDone)}</span> de{" "}
            <span className="num">{fmt(day.retornoDom)}</span>
          </p>
        </div>

        <div className="grid gap-px bg-line sm:grid-cols-3">
          <div className="bg-white px-4 py-4">
            <p className="label-xs">Retorno Dom previsto</p>
            <p className="num mt-1 text-xl font-bold text-ink">{fmt(day.retornoDom)}</p>
            <p className="mt-1 text-[11px] text-ink-soft">
              Oeste previsto do dia: <span className="num font-semibold text-ink">{fmt(oesteForecast)}</span>
            </p>
          </div>
          <div className="bg-white px-4 py-4">
            <p className="label-xs">Já retornou (Oeste realizado)</p>
            <p className="num mt-1 text-xl font-bold text-ink">{fmt(returnDone)}</p>
            <p className="mt-1 text-[11px] text-ink-soft">{fmtPercent(returnPercent)} do retorno previsto</p>
          </div>
          <div className="bg-navy px-4 py-4 text-white">
            <p className="text-[10px] uppercase tracking-[0.14em] text-white/60">Saldo de retorno</p>
            <p className="num mt-1 text-2xl font-bold leading-none">{fmt(returnBalance)}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-green" style={{ width: `${Math.min(100, returnPercent)}%` }} />
            </div>
            <p className="mt-1 text-[11px] text-white/60">
              {returnBalance > 0 ? `${fmt(returnBalance)} veículos ainda para voltar` : "retorno concluído"}
            </p>
          </div>
        </div>

        <div className="scroll-x border-t border-line">
          <table className="w-full min-w-[420px] border-collapse text-sm">
            <thead className="bg-mist/95">
              <tr className="text-[10px] uppercase tracking-wider text-ink-soft">
                <th className="px-4 py-2 text-left font-semibold">Período</th>
                <th className="px-2 py-2 text-right font-semibold">Retorno previsto</th>
                <th className="px-2 py-2 text-right font-semibold">Já retornou</th>
                <th className="px-4 py-2 text-right font-semibold">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {returnPeriods.map(item => (
                <tr key={item.period.key} className="border-t border-line/70 odd:bg-white even:bg-[#fafbfc]">
                  <td className="px-4 py-1.5">
                    <span className="text-[13px] font-medium text-ink">{item.period.label}</span>
                    <span className="ml-1 text-[11px] text-ink-soft">
                      {formatHour(item.period.from)}–{formatHour(item.period.to)}
                    </span>
                  </td>
                  <td className="num px-2 py-1.5 text-right text-[13px] text-ink-soft">{fmt(item.forecast)}</td>
                  <td className="num px-2 py-1.5 text-right text-[13px] text-ink-soft">
                    {item.hasActual ? fmt(item.actual) : "—"}
                  </td>
                  <td className="num px-4 py-1.5 text-right text-[13px] font-semibold text-navy">{fmt(item.remaining)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-navy text-white">
              <tr>
                <td className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide">Total</td>
                <td className="num px-2 py-2.5 text-right text-[13px] font-semibold">{fmt(returnTotal || oesteForecast)}</td>
                <td className="num px-2 py-2.5 text-right text-[13px] font-semibold text-green-soft">{fmt(returnDone)}</td>
                <td className="num px-4 py-2.5 text-right text-[13px] font-semibold">{fmt(returnBalance)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="border-t border-line px-4 py-2 text-[11px] text-ink-soft">
          O saldo de retorno usa o Retorno Dom previsto menos o VDM Oeste já lançado. Se o Oeste passar do Retorno Dom,
          o saldo fica zerado.
        </p>
      </section>

      <section>
        <div className="mb-2 flex items-end justify-between gap-2 px-1">
          <div>
            <h2 className="text-sm font-semibold text-navy">Remanescente por período</h2>
            <p className="text-xs text-ink-soft">Previsto do período menos o realizado já lançado</p>
          </div>
          <p className="text-[11px] text-ink-soft">
            total dos períodos <span className="num font-semibold text-ink">{fmt(periodRemaining)}</span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {periods.map(period => {
            const inProgress = isToday && nowHour >= period.period.from && nowHour <= period.period.to;
            return (
              <div
                key={period.period.key}
                className={cn(
                  "epr-card relative overflow-hidden p-4",
                  inProgress && "border-green/50 ring-1 ring-green/30"
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{period.period.label}</p>
                  {inProgress && (
                    <span className="rounded bg-green px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                      agora
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-ink-soft/80">
                  {formatHour(period.period.from)} às {formatHour(period.period.to)}
                </p>

                <p className="label-xs mt-3">Remanescente</p>
                <p className="num text-2xl font-bold leading-tight text-navy">{fmt(period.remaining)}</p>
                <p className="text-[11px] text-ink-soft">de {fmt(period.forecast)} previstos</p>

                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-navy-100">
                  <div
                    className="h-full rounded-full bg-green"
                    style={{ width: `${Math.min(100, period.percent)}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-ink-soft">
                  <span>
                    realizado <span className="num font-semibold text-ink">{period.hasActual ? fmt(period.actual) : "—"}</span>
                  </span>
                  <span className="num">{fmtPercent(period.percent, 0)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="epr-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-navy">Hora a hora</h2>
            <p className="text-xs text-ink-soft">Digite o realizado de cada hora para atualizar o remanescente</p>
          </div>
          <Link href={`/previsao/${day.date}`} className="inline-flex items-center gap-1 text-xs font-semibold text-green-dark hover:underline">
            Ajustar previsão
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="scroll-x">
          <table className="w-full min-w-[420px] border-collapse text-sm">
            <thead className="bg-mist/95">
              <tr className="text-[10px] uppercase tracking-wider text-ink-soft">
                <th className="px-3 py-2 text-left font-semibold">Hora</th>
                <th className="px-2 py-2 text-right font-semibold">Previsto</th>
                <th className="px-2 py-2 text-right font-semibold">Realizado</th>
                <th className="px-3 py-2 text-right font-semibold">Remanescente</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 24 }, (_, hour) => {
                const forecast =
                  (hours.find(h => h.hour === hour && h.category === "leste")?.forecast ?? 0) +
                  (hours.find(h => h.hour === hour && h.category === "oeste")?.forecast ?? 0);
                const lesteActual = hours.find(h => h.hour === hour && h.category === "leste")?.actual ?? null;
                const oesteActual = hours.find(h => h.hour === hour && h.category === "oeste")?.actual ?? null;
                const actual = lesteActual === null && oesteActual === null ? null : (lesteActual ?? 0) + (oesteActual ?? 0);
                const remaining = Math.max(0, forecast - (actual ?? 0));
                const isNow = isToday && hour === nowHour;
                return (
                  <tr
                    key={hour}
                    className={cn(
                      "border-t border-line/70",
                      isNow ? "bg-green-soft/70" : hour % 2 === 1 ? "bg-white" : "bg-[#fafbfc]"
                    )}
                  >
                    <td className="num whitespace-nowrap px-3 py-1.5 text-[13px] font-semibold text-ink">
                      {formatHour(hour)}
                    </td>
                    <td className="num px-2 py-1.5 text-right text-[13px] text-ink-soft">{fmt(forecast)}</td>
                    <td className="w-[104px] px-2 py-1.5">
                      <NumberField
                        compact
                        ariaLabel={`Realizado de ${formatHour(hour)}`}
                        value={actual}
                        onCommit={value =>
                          setHourTotal.mutateAsync({ date: day.date, hour, actual: value, by: operator || null })
                        }
                      />
                    </td>
                    <td className="num px-3 py-1.5 text-right text-[13px] font-semibold text-navy">{fmt(remaining)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-navy text-white">
              <tr>
                <td className="px-3 py-2.5 text-xs font-semibold uppercase tracking-wide">Total</td>
                <td className="num px-2 py-2.5 text-right text-[13px] font-semibold">{fmt(stats.forecastTotal)}</td>
                <td className="num px-2 py-2.5 text-right text-[13px] font-semibold text-green-soft">
                  {stats.hoursWithActual ? fmt(stats.actualTotal) : "—"}
                </td>
                <td className="num px-3 py-2.5 text-right text-[13px] font-semibold">{fmt(remainingForecast)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {siblings.length > 0 && (
        <section className="grid gap-3 md:grid-cols-2">
          {siblings.map(({ day: other, stats: otherStats }) => {
            const diff = (day.remanescente ?? 0) - (other.remanescente ?? 0);
            return (
              <Link
                key={other.date}
                href={`/remanescentes/${other.date}`}
                className="epr-card flex items-center justify-between gap-3 p-4 transition hover:border-navy/30"
              >
                <div>
                  <p className="label-xs">Comparar com {formatDateBR(other.date)}</p>
                  <p className="num mt-1 text-lg font-bold text-navy">{fmt(other.remanescente)}</p>
                  <p className="text-[11px] text-ink-soft">
                    retorno dom {fmt(other.retornoDom)} · previsto {fmt(otherStats.forecastTotal)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wide text-ink-soft">Diferença</p>
                  <p className={cn("num text-sm font-semibold", diff >= 0 ? "text-green-dark" : "text-[#c08a1d]")}>
                    {diff >= 0 ? "+" : ""}
                    {fmt(diff)}
                  </p>
                  <p className="text-[10px] text-ink-soft">{diff >= 0 ? "maior neste dia" : "menor neste dia"}</p>
                </div>
              </Link>
            );
          })}
        </section>
      )}

    </div>
  );
}
