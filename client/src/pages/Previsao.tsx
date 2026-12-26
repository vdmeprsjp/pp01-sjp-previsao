import { useState } from "react";
import { Link } from "wouter";
import { CalendarPlus, ChevronRight, RefreshCw } from "lucide-react";
import { CATEGORIES, formatDateBR, isAltaTemporada, isSundayDate, weekdayLabel } from "@shared/vdm";
import { RAIN_DROP_PCT } from "@shared/weather";
import { trpc } from "@/lib/trpc";
import { fmt, fmtPercent } from "@/lib/format";
import { useOperatorContext } from "@/contexts/OperatorContext";
import { Button } from "@/components/ui/button";
import { CreateDayDialog, type CreateDayInput } from "@/components/CreateDayDialog";
import { PeriodSwitch, defaultPeriodFromDates, periodStart, periodStarts } from "@/components/PeriodSwitch";

export default function Previsao() {
  const { operator } = useOperatorContext();
  const [open, setOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const listQuery = trpc.vdm.list.useQuery(undefined, { refetchInterval: 60_000 });
  const utils = trpc.useUtils();
  const createDay = trpc.vdm.createDay.useMutation({ onSuccess: () => utils.vdm.list.invalidate() });

  const allDays = listQuery.data?.days ?? [];
  const dates = (listQuery.data?.dates ?? []).filter(item => !isAltaTemporada(item));
  const today = listQuery.data?.today ?? "";
  const periods = periodStarts(dates);
  const [period, setPeriod] = useState<string | null>(null);
  const activePeriod = period ?? defaultPeriodFromDates(periods, dates, today);
  const days = allDays.filter(item => periodStart(item.day.date) === activePeriod);

  const totalForecast = days.reduce((sum, item) => sum + item.stats.forecastTotal, 0);
  const totalActual = days.reduce((sum, item) => sum + item.stats.actualTotal, 0);
  const totalRef = days.reduce((sum, item) => sum + (item.day.refTotal ?? 0), 0);

  async function refreshForecast() {
    setRefreshing(true);
    try {
      await utils.vdm.simepar.invalidate();
      await Promise.all(days.map(item => utils.vdm.weather.invalidate({ date: item.day.date })));
      await utils.vdm.list.invalidate();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCreate(input: CreateDayInput) {
    await createDay.mutateAsync({ ...input, by: operator || null });
    // abre o período do dia recém-criado, sem misturar com os outros
    setPeriod(periodStart(input.date));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label-xs">Planejamento</p>
          <h1 className="mt-0.5 text-xl font-bold text-navy sm:text-2xl">Previsão por dia</h1>
          <p className="mt-0.5 text-sm text-ink-soft">
            Totais por recorte e hora a hora · ajuste e salve automaticamente
          </p>
        </div>
        <Button className="gap-2" onClick={() => setOpen(true)}>
          <CalendarPlus className="h-4 w-4" />
          Novo dia
        </Button>
      </div>

      <PeriodSwitch periods={periods} value={activePeriod} onChange={setPeriod} dates={dates} />
      {listQuery.isLoading && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map(index => (
            <div key={index} className="h-40 animate-pulse rounded-xl bg-white" />
          ))}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {days.map(({ day, totals, stats }) => {
          const [, month, dayNumber] = day.date.split("-");
          const variation = day.refTotal ? (stats.forecastTotal / day.refTotal - 1) * 100 : null;
          const rainAdjustPct = Number(day.rainAdjustPct ?? 0);
          const baseForecast = Number(day.rainBaseTotal ?? stats.forecastTotal);
          const rainForecast = Math.round(baseForecast * (1 - RAIN_DROP_PCT / 100));
          const saldoDia = Math.max(0, (totals.leste?.forecast ?? 0) - (totals.oeste?.forecast ?? 0));
          const isSunday = isSundayDate(day.date);
          // No domingo o saldo para retorno é a soma dos saldos de quinta a sábado.
          const saldoRetorno = isSunday
            ? days
                .filter(item => item.day.date < day.date)
                .reduce(
                  (sum, item) =>
                    sum + Math.max(0, (item.totals.leste?.forecast ?? 0) - (item.totals.oeste?.forecast ?? 0)),
                  0
                )
            : saldoDia;
          return (
            <Link
              key={day.date}
              href={`/previsao/${day.date}`}
              className="epr-card group flex flex-col gap-3 p-4 transition hover:border-navy/30 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 flex-col items-center justify-center rounded-xl bg-navy text-white">
                    <span className="num text-base font-bold leading-none">{dayNumber}</span>
                    <span className="text-[9px] uppercase tracking-wide text-white/70">{month}/26</span>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-navy">{weekdayLabel(day.date)}</p>
                    <p className="text-xs text-ink-soft">{formatDateBR(day.date)}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-ink-soft transition group-hover:translate-x-0.5 group-hover:text-navy" />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div className="rounded-lg bg-navy px-2 py-1.5 text-white">
                  <p className="text-[9px] uppercase tracking-[0.1em] text-white/60">Previsão sol</p>
                  <p className="num text-base font-bold leading-tight">{fmt(baseForecast)}</p>
                </div>
                <div className="rounded-lg bg-[#a8251a] px-2 py-1.5 text-white">
                  <p className="text-[9px] uppercase tracking-[0.1em] text-white/70">Previsão chuva −{fmt(RAIN_DROP_PCT)}%</p>
                  <p className="num text-base font-bold leading-tight">{fmt(rainForecast)}</p>
                </div>
              </div>

              <div className="flex items-end justify-between gap-2">
                <div>
                  <p className="label-xs">VDM previsto hoje</p>
                  <p className="num text-xl font-bold text-navy">{fmt(stats.forecastTotal)}</p>
                  {rainAdjustPct > 0 && (
                    <p className="text-[10px] font-medium text-[#a8251a]">com chuva −{fmt(rainAdjustPct)}% aplicada</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-ink-soft">2025: {fmt(day.refTotal)}</p>
                  {variation !== null && (
                    <p className={`num text-[11px] font-semibold ${variation >= 0 ? "text-green-dark" : "text-[#c08a1d]"}`}>
                      {variation >= 0 ? "+" : ""}
                      {fmtPercent(variation)}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-end justify-between gap-2 rounded-lg bg-navy px-2.5 py-1.5 text-white">
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-white/60">Saldo para retorno</p>
                  <p className="text-[9px] text-white/45">(leste − oeste)</p>
                </div>
                <div className="text-right">
                  <p className="num text-lg font-bold leading-none">
                    {fmt(saldoRetorno)}
                  </p>
                  <p className="mt-0.5 text-[9px] font-medium text-white/60">
                    saldo 2025{" "}
                    <span className="num text-white/85">
                      {fmt(day.refRemanescente ?? Math.max(0, (day.refLeste ?? 0) - (day.refOeste ?? 0)))}
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1">
                {CATEGORIES.map(category => (
                  <div key={category.key} className="rounded-md bg-mist px-1.5 py-1 text-center">
                    <p className="text-[9px] font-semibold uppercase tracking-wide text-ink-soft">{category.short}</p>
                    <p className="num text-[11px] font-semibold text-ink">{fmt(totals[category.key].forecast)}</p>
                  </div>
                ))}
              </div>

              <div>
                <div className="h-2 overflow-hidden rounded-full bg-navy-100">
                  <div className="h-full rounded-full bg-green" style={{ width: `${Math.min(100, stats.percent)}%` }} />
                </div>
                <p className="mt-1 flex items-center justify-between text-[11px] text-ink-soft">
                  <span>
                    realizado <span className="num font-semibold text-ink">{fmt(stats.actualTotal)}</span>
                  </span>
                  <span className="num font-semibold text-green-dark">{fmtPercent(stats.percent)}</span>
                </p>
              </div>
            </Link>
          );
        })}
      </div>

      {!listQuery.isLoading && days.length === 0 && (
        <div className="epr-card px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-navy">Nenhum dia cadastrado</h2>
          <p className="mt-1 text-sm text-ink-soft">Crie o primeiro dia para começar a previsão.</p>
        </div>
      )}

      <Button
        onClick={() => void refreshForecast()}
        disabled={refreshing}
        className="w-full gap-2 bg-green py-5 text-sm font-semibold text-white shadow-md hover:bg-green-dark"
      >
        <RefreshCw className={refreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
        {refreshing ? "Atualizando previsão…" : "Atualizar previsão"}
      </Button>
      <CreateDayDialog open={open} onOpenChange={setOpen} defaultDate={today} dates={dates} onCreate={handleCreate} />
    </div>
  );
}
