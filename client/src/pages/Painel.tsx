import { Fragment, useEffect, useMemo, useState } from "react";
import { Link, useSearch } from "wouter";
import { ArrowUpRight, CalendarPlus, CalendarRange, Clock, Hourglass, PlusCircle, Users } from "lucide-react";
import {
  CATEGORIES,
  addDays,
  currentHour,
  formatDateBR,
  formatHour,
  weekdayLabel,
  isSundayDate,
  weekdayIndex,
  RETURN_FORECAST_UPLIFT,
  RETURN_CUTOFF_HOUR,
  isAltaTemporada,
  weekMonday,
  type CategoryKey,
  type HourCell,
  type DaySummary,
} from "@shared/vdm";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { fmt, fmtPercent, timeAgo, timeInSP } from "@/lib/format";
import { useOperatorContext } from "@/contexts/OperatorContext";
import { DateBar } from "@/components/DateBar";
import { nextFocusDate, periodBlock, periodLabel, periodStart, periodStarts } from "@/components/PeriodSwitch";
import { PeriodNav } from "@/components/PeriodNav";
import { SeasonDayBar } from "@/components/SeasonDayBar";
import { ALTA_TEMPORADA } from "@shared/altaTemporada";
import { HourlyPanel } from "@/components/HourlyPanel";
import { CreateDayDialog, type CreateDayInput } from "@/components/CreateDayDialog";
import { InsertVdmDialog } from "@/components/InsertVdmDialog";
import { GaugeRemanescente } from "@/components/GaugeOeste";
import { WeatherStrip } from "@/components/WeatherStrip";
import { SeasonTotalChart } from "@/components/SeasonTotalChart";
import { MonitorStaffPanel } from "@/components/MonitorStaffPanel";
import { RainStrip } from "@/components/RainStrip";
import { PeriodTable } from "@/components/PeriodTable";
import { Button } from "@/components/ui/button";

const BACKGROUND = "/hero-toll-max.jpg";

// O monitor mostra o período (bloco que termina no domingo) do dia escolhido; sem escolha, o de hoje.

function resolveDate(dates: string[], today: string, preferred: string | null) {
  if (preferred && dates.includes(preferred)) return preferred;
  if (dates.includes(today)) return today;
  const upcoming = dates.find(date => date >= today);
  return upcoming ?? dates[dates.length - 1] ?? today;
}

export default function Painel() {
  const search = useSearch();
  const urlDate = new URLSearchParams(search).get("data");
  const [date, setDateState] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [vdmOpen, setVdmOpen] = useState(() => new URLSearchParams(window.location.search).get("vdm") === "1");
  const [dialogDate, setDialogDate] = useState(addDays(new Date().toISOString().slice(0, 10), 0));
  const { operator } = useOperatorContext();

  const listQuery = trpc.vdm.list.useQuery(undefined, { refetchInterval: 60_000 });
  const allDates = listQuery.data?.dates ?? [];
  const today = listQuery.data?.today ?? "";
  // Sem escolha: abre no próximo dia com dados (o próximo período, não o que já passou).
  const defaultDate = useMemo(
    () => nextFocusDate(allDates, today),
    [allDates, today]
  );
  // Na alta temporada a navegação segue a semana (segunda a domingo); nos períodos normais,
  // o bloco que fecha na segunda do retorno.
  const seasonAnchor = isAltaTemporada(date) ? date : isAltaTemporada(defaultDate) ? defaultDate : null;
  const seasonWeek = seasonAnchor ? weekMonday(seasonAnchor) : null;
  // Os dias da alta temporada não entram nos períodos normais (21/12 abre a alta temporada,
  // não é a segunda do retorno de 17–20/12).
  const regularDates = useMemo(() => allDates.filter(item => !isAltaTemporada(item)), [allDates]);
  const dates = useMemo(
    () =>
      seasonWeek
        ? allDates.filter(item => item >= seasonWeek && item <= addDays(seasonWeek, 6))
        : periodBlock(regularDates, date || defaultDate || today || "2026-11-19"),
    [allDates, regularDates, date, defaultDate, today, seasonWeek]
  );
  const season = isAltaTemporada(date);
  const periods = useMemo(() => periodStarts(regularDates), [regularDates]);
  const allDays: DaySummary[] = listQuery.data?.days ?? [];

  useEffect(() => {
    if (!listQuery.data) return;
    if (urlDate && allDates.includes(urlDate)) {
      if (date !== urlDate) setDateState(urlDate);
      return;
    }
    if (date && (dates.includes(date) || date === today)) return;
    setDateState(defaultDate || resolveDate(dates.length ? dates : allDates, today, urlDate));
  }, [listQuery.data, dates, allDates, date, today, urlDate, defaultDate]);

  function setDate(next: string) {
    setDateState(next);
    const params = new URLSearchParams(window.location.search);
    params.set("data", next);
    window.history.replaceState(null, "", `/?${params.toString()}`);
  }

  function setPeriod(period: string) {
    const block = periodBlock(regularDates, period);
    if (block.length) setDate(block[0]);
  }

  // Navegação: semanas da alta temporada ou os períodos normais.
  const seasonKeys = useMemo(
    () =>
      Array.from(new Set(allDates.filter(item => isAltaTemporada(item)).map(item => weekMonday(item)))).sort(),
    [allDates]
  );
  // Alta temporada: todos os dias na barra do monitor.
  const seasonDates = useMemo(() => allDates.filter(item => isAltaTemporada(item)), [allDates]);
  const seasonForecasts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of allDays) {
      const total = (item.totals.leste?.forecast ?? 0) + (item.totals.oeste?.forecast ?? 0);
      map.set(item.day.date, total);
    }
    return map;
  }, [allDays]);
  // Alta temporada: o saldo para retorno (leste − oeste) acumula na semana e fecha no domingo.
  // O que não voltou no domingo entra na soma da semana seguinte, até 10/01/2027.
  const seasonSaldo = useMemo(() => {
    const out = new Map<string, { previsto: number; realizado: number }>();
    if (!season) return out;
    const rows = allDays
      .filter(item => isAltaTemporada(item.day.date))
      .sort((a, b) => a.day.date.localeCompare(b.day.date));
    let carryPrev = 0;
    let carryReal = 0;
    let weekPrev = 0;
    let weekReal = 0;
    for (const item of rows) {
      const fSaldo = (item.totals.leste?.forecast ?? 0) - (item.totals.oeste?.forecast ?? 0);
      const aSaldo = (item.totals.leste?.actual ?? 0) - (item.totals.oeste?.actual ?? 0);
      weekPrev += fSaldo;
      weekReal += aSaldo;
      out.set(item.day.date, { previsto: carryPrev + weekPrev, realizado: carryReal + weekReal });
      if (isSundayDate(item.day.date)) {
        // fluxo de retorno do domingo (oeste − leste) abate o saldo; a sobra vai para a semana seguinte
        const fRetorno = Math.max(0, (item.totals.oeste?.forecast ?? 0) - (item.totals.leste?.forecast ?? 0));
        const aRetorno = Math.max(0, (item.totals.oeste?.actual ?? 0) - (item.totals.leste?.actual ?? 0));
        carryPrev = Math.max(0, carryPrev + weekPrev - fRetorno);
        carryReal = Math.max(0, carryReal + weekReal - aRetorno);
        weekPrev = 0;
        weekReal = 0;
      }
    }
    return out;
  }, [season, allDays]);
  const navKeys = seasonWeek ? seasonKeys : periods;
  const navCurrent = seasonWeek ?? (date ? periodStart(date) : null);
  const navLabel = seasonWeek
    ? `Alta temporada · seg ${formatDateBR(seasonWeek).slice(0, 5)} a dom ${formatDateBR(addDays(seasonWeek, 6)).slice(0, 5)}`
    : navCurrent
      ? `Período · ${periodLabel(navCurrent, periodBlock(regularDates, navCurrent))}`
      : "";
  function onNavChange(key: string) {
    if (isAltaTemporada(key)) setDate(key);
    else setPeriod(key);
  }

  const dayQuery = trpc.vdm.get.useQuery({ date: date ?? today }, { enabled: Boolean(date), refetchInterval: 60_000 });
  const staffQuery = trpc.staff.get.useQuery({ date: date ?? today }, { enabled: Boolean(date), refetchInterval: 60_000 });
  const utils = trpc.useUtils();

  const invalidate = () => {
    if (date) void utils.vdm.get.invalidate({ date });
    void utils.vdm.list.invalidate();
  };

  const setHour = trpc.vdm.setHour.useMutation({ onSuccess: invalidate });
  const setHourTotal = trpc.vdm.setHourTotal.useMutation({ onSuccess: invalidate });
  const setIndicators = trpc.vdm.setIndicators.useMutation({ onSuccess: invalidate });
  const createDay = trpc.vdm.createDay.useMutation({
    onSuccess: async created => {
      await utils.vdm.list.invalidate();
      setDate(created.date);
    },
  });

  const summary: DaySummary | undefined = useMemo(
    () => listQuery.data?.days.find(item => item.day.date === date),
    [listQuery.data, date]
  );

  const data = dayQuery.data;
  const stats = data?.stats ?? summary?.stats;
  const totals = data?.totals ?? summary?.totals;

  // Fechamento do período: o domingo (saldo para retorno) e a segunda seguinte,
  // cujo fluxo de retorno conta até as 10h.
  const blockSunday = useMemo(() => dates.find(item => isSundayDate(item)) ?? null, [dates]);
  const blockMonday = blockSunday ? addDays(blockSunday, 1) : null;
  const sundayQuery = trpc.vdm.get.useQuery(
    { date: blockSunday ?? "" },
    { enabled: Boolean(blockSunday) && blockSunday !== date, refetchInterval: 60_000 }
  );
  const mondayQuery = trpc.vdm.get.useQuery(
    { date: blockMonday ?? "" },
    { enabled: Boolean(blockMonday) && blockMonday !== date, refetchInterval: 60_000 }
  );
  const sundayData = blockSunday && blockSunday === date ? data : sundayQuery.data;
  const mondayData = blockMonday && blockMonday === date ? data : mondayQuery.data;
  const isReturnView = Boolean(blockSunday) && (date === blockSunday || (!season && date === blockMonday));

  const periodDays = useMemo(() => {
    const byDate = new Map(allDays.map(item => [item.day.date, item]));
    return dates.map(item => byDate.get(item)).filter(Boolean) as typeof allDays;
  }, [allDays, dates]);

  const remDays = useMemo(
    () =>
      allDays
        .filter(item => item.day.remanescente !== null)
        .sort((a, b) => a.day.date.localeCompare(b.day.date)),
    [allDays]
  );

  const nearestSunday = useMemo(() => {
    // O domingo em evidência é o do período aberto (o bloco termina na segunda do retorno).
    const doPeriodo = dates.find(item => isSundayDate(item));
    if (doPeriodo) return doPeriodo;
    const upcoming = remDays.find(item => item.day.date >= today);
    return upcoming?.day.date ?? remDays[remDays.length - 1]?.day.date ?? null;
  }, [dates, remDays, today]);

  const periodDates = useMemo(
    () => (nearestSunday ? dates.filter(item => item <= nearestSunday) : []),
    [dates, nearestSunday]
  );

  const periodActual = trpc.vdm.sumOesteActual.useQuery(
    { dates: periodDates.length ? periodDates : [nearestSunday ?? today], lastDate: nearestSunday ?? today, lastHour: 13 },
    { enabled: Boolean(nearestSunday), refetchInterval: 60000 }
  );
  const realizadoPeriodo = periodActual.data?.actual ?? 0;

  const periodRem = trpc.vdm.periodRemaining.useQuery(
    { dates: periodDates, lastHour: 13 },
    { enabled: periodDates.length > 0, refetchInterval: 60000 }
  );
  const remRowSelected = periodRem.data?.rows.find(item => item.date === date) ?? null;
  const remLastRow = periodRem.data?.rows[periodRem.data.rows.length - 1] ?? null;
  const remPrevRow = periodRem.data?.rows[periodRem.data.rows.length - 2] ?? null;
  const remPending = (periodRem.data?.rows ?? []).reduce((sum, row) => sum + (row.pending ?? 0), 0);
  const remRainDays = (periodRem.data?.rows ?? []).filter(row => (row.rainPct ?? 0) > 0);

  const featuredReturn = remDays.find(item => item.day.date === nearestSunday) ?? remDays[0] ?? null;
  const fluxoDia = (data?.day.fluxoPr410 ?? 0) + (data?.day.fluxoPr412 ?? 0);
  const fluxoRetorno =
    ((remDays.find(item => item.day.date === nearestSunday) ?? remDays[0])?.day.fluxoPr410 ?? 0) +
    ((remDays.find(item => item.day.date === nearestSunday) ?? remDays[0])?.day.fluxoPr412 ?? 0);
  const fluxoSerras = fluxoDia > 0 ? fluxoDia : fluxoRetorno;
  const remanescenteOeste =
    remRowSelected?.remaining ?? Math.max(0, (totals?.oeste.forecast ?? 0) - (totals?.oeste.actual ?? 0));
  const oestePrevistoPeriodo = (periodRem.data?.rows ?? []).reduce((sum, row) => sum + (row.oesteForecast ?? 0), 0);
  const oesteRealizadoPeriodo = (periodRem.data?.rows ?? []).reduce((sum, row) => sum + (row.oesteActual ?? 0), 0);
  const faltaOeste = (periodRem.data?.rows ?? []).reduce(
    (sum, row) => sum + Math.max(0, (row.oesteForecast ?? 0) - (row.oesteActual ?? 0)),
    0
  );
  const naoMonitoradas = (featuredReturn?.day.fluxoPr410 ?? 0) + (featuredReturn?.day.fluxoPr412 ?? 0);
  const lestePrevistoPeriodo = (periodRem.data?.rows ?? []).reduce((sum, row) => sum + (row.lesteForecast ?? 0), 0);
  const lesteRealizadoPeriodo = (periodRem.data?.rows ?? []).reduce((sum, row) => sum + (row.lesteActual ?? 0), 0);
  const remanescentePrevisto = Math.max(0, lestePrevistoPeriodo - oestePrevistoPeriodo);
  const remanescenteRealizado = Math.max(0, lesteRealizadoPeriodo - oesteRealizadoPeriodo);
  const gaugeRows = periodRem.data?.rows ?? [];
  const gaugeIndex = remRowSelected ? gaugeRows.findIndex(row => row.date === remRowSelected.date) : -1;
  // O VDM total do dia considera o dia inteiro, até 23:59, inclusive no domingo.
  const gaugePrevisto = (data?.totals.leste?.forecast ?? 0) + (data?.totals.oeste?.forecast ?? 0);
  const gaugeRealizado = (data?.totals.leste?.actual ?? 0) + (data?.totals.oeste?.actual ?? 0);
  const sundayRow = periodRem.data?.rows.find(row => row.date === featuredReturn?.day.date) ?? null;
  const sundayPrevisto = (sundayRow?.lesteForecast ?? 0) + (sundayRow?.oesteForecast ?? 0);
  const sundayRealizado = (sundayRow?.lesteActual ?? 0) + (sundayRow?.oesteActual ?? 0);
  // Saldo para retorno do dia (leste − oeste); no fechamento é a soma dos saldos de quinta a sábado.
  const diasAnteriores = periodDays.filter(item => !!blockSunday && item.day.date < blockSunday);
  const retorno2025 = data?.day.refRemanescente ?? Math.max(0, (data?.day.refLeste ?? 0) - (data?.day.refOeste ?? 0));
  // Quinta: o previsto acompanha 2025 com 15% a mais. No domingo continua a soma dos dias anteriores.
  const usaUplift = Boolean(date) && !season && !isReturnView && weekdayIndex(date ?? "") === 4;
  const seasonRow = season && date ? seasonSaldo.get(date) : undefined;
  const seasonDay = season && date ? ALTA_TEMPORADA.find(item => item.date === date) ?? null : null;
  const retornoPrevisto = seasonRow
    ? seasonRow.previsto
    : usaUplift
    ? retorno2025 > 0
      ? Math.round(retorno2025 * (1 + RETURN_FORECAST_UPLIFT))
      : // Sem base de 2025 (ex.: 17/12): saldo do próprio dia (leste − oeste previsto).
        Math.max(0, (data?.totals.leste?.forecast ?? 0) - (data?.totals.oeste?.forecast ?? 0))
    : isReturnView
      ? diasAnteriores.reduce(
          (sum, item) => sum + Math.max(0, (item.totals.leste?.forecast ?? 0) - (item.totals.oeste?.forecast ?? 0)),
          0
        )
      : (data?.totals.leste?.forecast ?? 0) - (data?.totals.oeste?.forecast ?? 0);
  const retornoRealizado = seasonRow
    ? seasonRow.realizado
    : isReturnView
    ? diasAnteriores.reduce(
        (sum, item) => sum + Math.max(0, (item.totals.leste?.actual ?? 0) - (item.totals.oeste?.actual ?? 0)),
        0
      ) +
      // Saldo das serras (Graciosa + Guaratuba) também precisa voltar no domingo.
      (sundayData?.day.fluxoPr410 ?? 0) +
      (sundayData?.day.fluxoPr412 ?? 0)
    : (data?.totals.leste?.actual ?? 0) - (data?.totals.oeste?.actual ?? 0);
  // Retorno oeste: parte do saldo para retorno realizado (verde do azul) e diminui conforme
  // o fluxo de retorno (oeste − leste) é lançado — domingo inteiro e segunda até as 10h.
  const somaHoras = (rows: HourCell[] | undefined, category: CategoryKey, maxHour = 23) =>
    (rows ?? [])
      .filter(row => row.category === category && row.hour <= maxHour)
      .reduce((sum, row) => sum + (row.actual ?? 0), 0);
  const fluxoDomingo = Math.max(0, somaHoras(sundayData?.hours, "oeste") - somaHoras(sundayData?.hours, "leste"));
  // Na alta temporada a segunda seguinte é dia normal (não é retorno).
  const fluxoSegunda = season
    ? 0
    : Math.max(
        0,
        somaHoras(mondayData?.hours, "oeste", RETURN_CUTOFF_HOUR) - somaHoras(mondayData?.hours, "leste", RETURN_CUTOFF_HOUR)
      );
  const fluxoRetornoDomingo = fluxoDomingo + fluxoSegunda;
  const retornoOesteRestante = season
    ? isReturnView
      ? Math.max(0, retornoRealizado - fluxoDomingo)
      : undefined
    : isReturnView
      ? Math.max(0, retornoRealizado - fluxoRetornoDomingo)
      : undefined;
  const remanescenteDia = remRowSelected
    ? (remRowSelected.dayBalance ?? 0) + (data?.day.fluxoPr410 ?? 0) + (data?.day.fluxoPr412 ?? 0)
    : null;

  const dateLabel = date ? `${weekdayLabel(date)}, ${formatDateBR(date)}` : "—";

  function openCreate(forDate: string) {
    setDialogDate(forDate);
    setDialogOpen(true);
  }

  async function handleCreate(input: CreateDayInput) {
    await createDay.mutateAsync({ ...input, by: operator || null });
  }

  return (
    <div className="monitor-surface relative">
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0">
        <img src={BACKGROUND} alt="" className="h-full w-full object-cover object-[50%_58%]" />
        <div className="absolute inset-0 bg-gradient-to-b from-navy/80 via-navy/25 to-navy/85" />
      </div>

      <div className="relative z-10 space-y-3">
        <header className="flex flex-wrap items-end justify-between gap-2 text-white [text-shadow:0_1px_12px_rgba(9,18,35,0.65)]">
          <div>
            <h1 className="mt-0.5 text-[15px] font-bold leading-tight text-balance sm:text-2xl">PP01 São José dos Pinhais - Previsão on-line</h1>
            <p className="mt-0.5 text-xs text-white/75">
              {dateLabel}
              {stats?.lastUpdate ? (
                <>
                  {" · "}
                  <span className="font-semibold text-green">
                    atualizado {stats.lastUpdateBy ? `por ${stats.lastUpdateBy} ` : ""}às {timeInSP(stats.lastUpdate)}
                  </span>{" "}
                  <span className="text-white/55">({timeAgo(stats.lastUpdate)})</span>
                </>
              ) : (
                " · sem lançamentos ainda"
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/dia-a-dia"
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-2.5 py-2 text-xs font-semibold text-white shadow-md ring-1 ring-white/25 transition hover:bg-navy/85"
            >
              <CalendarRange className="h-4 w-4 text-green" />
              Alta temporada
            </Link>
            <Link
              href="/equipe"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-2.5 py-2 text-xs font-semibold text-navy shadow-md ring-1 ring-white/40 transition hover:bg-white"
            >
              <Users className="h-4 w-4 text-green-dark" />
              Programação de extra
            </Link>
            <Button
              className="gap-2 bg-green text-white shadow-md hover:bg-green-dark"
              onClick={() => setVdmOpen(true)}
              disabled={!data}
            >
              <PlusCircle className="h-4 w-4" />
              Inserir VDM
            </Button>
          </div>
        </header>


        {season ? (
          <SeasonDayBar dates={seasonDates} value={date} today={today} forecasts={seasonForecasts} onChange={setDate} />
        ) : (
          <>
            <PeriodNav keys={navKeys} current={navCurrent} label={navLabel} onChange={onNavChange} />
            <DateBar dates={dates} value={date} today={today} onChange={setDate} onNew={openCreate} minimal />
          </>
        )}

        <WeatherStrip date={date ?? ""} />

        {data && <RainStrip date={data.day.date} rainAdjustPct={data.day.rainAdjustPct ?? null} />}

        {data && (
          <div className="grid gap-2 lg:grid-cols-2">
          <div className="relative overflow-hidden rounded-xl bg-navy/90 text-white shadow-[0_24px_60px_-32px_rgba(0,0,0,0.95)] ring-2 ring-green/70 backdrop-blur-sm">
            <div className="absolute inset-x-0 top-0 h-0.5 bg-green" />
            <div className="flex items-center justify-between gap-2 px-3 pt-2.5">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/70">
                <Hourglass className="h-3.5 w-3.5 text-green" />
                Saldo para retorno · {weekdayLabel(data.day.date)} {formatDateBR(data.day.date)}
              </p>
              <Link href={`/remanescentes/${data.day.date}#retorno`} className="text-white/50 transition hover:text-white">
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="px-1.5 pb-2 pt-1">
              <GaugeRemanescente
                previsto2026={retornoPrevisto}
                realizado2026={retornoRealizado}
                realizado2025={retorno2025}
                variant="dark"
                scaleMax={Math.max(5000, Math.ceil(Math.max(retornoPrevisto, retornoRealizado, retorno2025) / 5000) * 5000)}
                retornoOeste={retornoOesteRestante}
                retornoOesteLabel="Falta retornar"
                legendLabels={{
                  realizado2026: "Saldo retorno realizado 2026",
                  previsto2026: "Saldo de retorno previsto 2026",
                  realizado2025: "Saldo de retorno 2025",
                }}
              />
            </div>
          </div>
        <div className="flex flex-col items-center rounded-lg border border-[#28986a]/50 bg-green px-2 py-1 text-black shadow-[0_10px_24px_-18px_rgba(0,0,0,0.8)]">
          {(() => {
            return (
              <>
                <p className="text-[8px] font-bold uppercase leading-none tracking-[0.1em] text-black/70">
                  VDM total · {data ? `${weekdayLabel(data.day.date)} ${formatDateBR(data.day.date)}` : "dia selecionado"} · 00h às 23:59
                </p>
                <GaugeRemanescente
                  previsto2026={gaugePrevisto}
                  realizado2026={gaugeRealizado}
                  realizado2025={data?.day.refTotal ?? 0}
                />
              </>
            );
          })()}
          </div>
          </div>
        )}

        {data && (
          <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
            <MonitorStaffPanel
              dayShift={staffQuery.data?.dayShift}
              nightShift={staffQuery.data?.nightShift}
              extraDay={staffQuery.data?.extraDay ?? []}
              extraNight={staffQuery.data?.extraNight ?? []}
            />
            <SeasonTotalChart
              title={`VDM total · 2024 · 2025 · previsto · realizado · ${weekdayLabel(data.day.date)} ${formatDateBR(data.day.date)}`}
              items={[
                { label: "2024", sub: "realizado", value: seasonDay?.ref2024Total ?? null, color: "#9aa6b5" },
                { label: "2025", sub: "realizado", value: seasonDay?.ref2025.total ?? data.day.refTotal ?? null, color: "#25303d" },
                { label: "Previsto", sub: "2026", value: gaugePrevisto, color: "#f5a623" },
                { label: "Realizado", sub: "2026", value: gaugeRealizado, color: "#28986a" },
              ]}
            />
          </div>
        )}

        {data && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl bg-navy px-2.5 py-2 text-white shadow-sm">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/60">Previsto</p>
                {(data.day.rainAdjustPct ?? 0) > 0 && (
                  <span className="rounded-full bg-white/15 px-1.5 text-[9px] font-semibold text-white">−{fmt(data.day.rainAdjustPct)}%</span>
                )}
              </div>
              <p className="num text-base font-bold leading-tight text-white">{fmt(stats?.forecastTotal)}</p>
              <p className="text-[9px] text-white/60">Leste + Oeste</p>
            </div>
            <div className="rounded-xl bg-navy px-2.5 py-2 text-white shadow-sm">
              <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/60">Realizado</p>
              <p className="num text-base font-bold leading-tight text-green">{fmt(stats?.actualTotal)}</p>
              <p className="text-[9px] text-white/60">{stats?.hoursWithActual ?? 0}/24 h lançadas</p>
            </div>
            <div className="rounded-xl bg-navy px-2.5 py-2 text-white shadow-sm">
              <p className="whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.06em] text-white/60">
                Graciosa + Guaratuba
              </p>
              <p className="num text-base font-bold leading-tight text-white">{fmt(fluxoSerras)}</p>
              <p className="text-[9px] text-white/60">2,7% + 1,5% do leste realizado</p>
            </div>
            <div className="rounded-xl bg-navy px-2.5 py-2 text-white shadow-sm">
              <div className="flex items-baseline justify-between gap-1">
                <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/60">Atingido</p>
                <p className="num text-[11px] font-semibold text-green">{fmtPercent(stats?.percent)}</p>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-green transition-all"
                  style={{ width: `${Math.min(100, stats?.percent ?? 0)}%` }}
                />
              </div>
              <p className="mt-0.5 text-[9px] text-white/60">
                hora atual <span className="num font-semibold text-white">{formatHour(currentHour())}</span>
              </p>
            </div>
          </div>
        )}



        {listQuery.isLoading && (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {[0, 1, 2, 3, 4].map(index => (
              <div key={index} className="h-20 animate-pulse rounded-xl bg-white/80" />
            ))}
          </div>
        )}

        {!listQuery.isLoading && date && !dayQuery.isLoading && !data && (
          <section className="epr-card flex flex-col items-center gap-3 px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-green-soft text-green-dark">
              <CalendarPlus className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-navy">Sem previsão para {formatDateBR(date)}</h2>
              <p className="mt-1 max-w-md text-sm text-ink-soft">
                Crie o dia com o perfil médio dos dias cadastrados e ajuste os valores em Previsão. A partir daí você já
                pode lançar o VDM realizado de cada hora.
              </p>
            </div>
            <Button onClick={() => openCreate(date)}>Criar previsão deste dia</Button>
          </section>
        )}

        {data && (
          <>
            <PeriodTable items={periodDays} />

            <HourlyPanel
              date={date ?? ""}
              today={today}
              hours={data.hours}
              operator={operator}
              onSetHour={(category: CategoryKey, hour, actual) =>
                setHour.mutateAsync({ date: date ?? "", hour, category, actual, by: operator || null })
              }
              onSetTotal={(hour, actual) =>
                setHourTotal.mutateAsync({ date: date ?? "", hour, actual, by: operator || null })
              }
              chartOnly
              refHourly={data.day.refHourly}
            />

            <section className="epr-card flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 text-[11px] text-ink-soft">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                Equipe <span className="num font-semibold text-ink">{fmt(staffQuery.data?.dayShift)}</span> diurno ·{" "}
                <span className="num font-semibold text-ink">{fmt(staffQuery.data?.nightShift)}</span> noturno ·{" "}
                <span className="num font-semibold text-ink">{fmt(staffQuery.data?.overtimeHours)}</span> h extra ·{" "}
                <span className="num font-semibold text-ink">{fmt(staffQuery.data?.absences)}</span> falta(s)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Última atualização{" "}
                <span className="font-semibold text-ink">{stats?.lastUpdateBy ?? "—"}</span>
                {stats?.lastUpdate ? ` às ${timeInSP(stats.lastUpdate)}` : ""}
              </span>
              <span className="ml-auto flex items-center gap-3">
                <span className="hidden text-white/70 sm:inline">
                  Coordenação de Operações · <span className="font-semibold text-white">Edenise Guzatti</span>
                </span>
                <Link href="/equipe" className="font-semibold text-green-dark hover:underline">
                  Equipe
                </Link>
                <Link href={`/previsao/${date}`} className="font-semibold text-green-dark hover:underline">
                  Previsão
                </Link>
              </span>
            </section>
          </>
        )}

        {dayQuery.isLoading && !data && (
          <div className="space-y-3">
            <div className="h-20 animate-pulse rounded-xl bg-white/80" />
            <div className="h-72 animate-pulse rounded-xl bg-white/80" />
          </div>
        )}

        {dayQuery.error && (
          <div className="epr-card p-4 text-sm text-destructive">
            Não foi possível carregar o dia: {dayQuery.error.message}
          </div>
        )}

        {data && (
          <InsertVdmDialog
            open={vdmOpen}
            onOpenChange={setVdmOpen}
            date={date ?? ""}
            today={today}
            hours={data.hours}
            operator={operator}
            onSave={async (hour, entry) => {
              const by = entry.supervisor || operator || null;
              const pairs: [CategoryKey, number | null][] = [
                ["leste", entry.leste],
                ["oeste", entry.oeste],
                ["atm", entry.atm],
                ["avi", entry.avi],
                ["manual", entry.manual],
              ];
              await Promise.all(
                pairs
                  .filter(([, value]) => value !== null)
                  .map(([category, value]) =>
                    setHour.mutateAsync({ date: date ?? "", hour, category, actual: value, by })
                  )
              );
            }}
          />
        )}

        <CreateDayDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          defaultDate={dialogDate}
          dates={dates}
          onCreate={handleCreate}
        />
      </div>
    </div>
  );
}
