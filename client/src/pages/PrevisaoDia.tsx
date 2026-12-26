import { useMemo, useState } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { ArrowLeft, Loader2, RefreshCw, Trash2 } from "lucide-react";
import {
  CATEGORIES,
  currentHour,
  formatDateBR,
  formatHour,
  type CategoryKey,
  type IndicatorKey,
} from "@shared/vdm";
import { trpc } from "@/lib/trpc";
import { fmt, fmtPercent } from "@/lib/format";
import { useOperatorContext } from "@/contexts/OperatorContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NumberField } from "@/components/NumberField";
import { WeatherPanel } from "@/components/WeatherPanel";
import { IndicatorsCard } from "@/components/IndicatorsCard";

export default function PrevisaoDia() {
  const [, params] = useRoute<{ date: string }>("/previsao/:date");
  const [, navigate] = useLocation();
  const date = params?.date ?? "";
  const { operator } = useOperatorContext();
  const utils = trpc.useUtils();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [fromHour, setFromHour] = useState(currentHour());

  const query = trpc.vdm.get.useQuery({ date }, { enabled: Boolean(date), refetchInterval: 60_000 });
  const invalidate = () => {
    void utils.vdm.get.invalidate({ date });
    void utils.vdm.list.invalidate();
  };
  const setHour = trpc.vdm.setHour.useMutation({ onSuccess: invalidate });
  const setDayCategory = trpc.vdm.setDayCategory.useMutation({ onSuccess: invalidate });
  const setIndicators = trpc.vdm.setIndicators.useMutation({ onSuccess: invalidate });
  const redistribute = trpc.vdm.redistribute.useMutation({ onSuccess: invalidate });
  const applyRain = trpc.vdm.applyRain.useMutation({ onSuccess: invalidate });
  const removeRain = trpc.vdm.removeRain.useMutation({ onSuccess: invalidate });
  const deleteDay = trpc.vdm.deleteDay.useMutation({
    onSuccess: async () => {
      await utils.vdm.list.invalidate();
      navigate("/previsao");
    },
  });

  const data = query.data;
  const hours = data?.hours ?? [];

  const hourlyRows = useMemo(() => {
    return Array.from({ length: 24 }, (_, hour) => {
      const cells = Object.fromEntries(
        CATEGORIES.map(category => [category.key, hours.find(h => h.hour === hour && h.category === category.key) ?? null])
      ) as Record<CategoryKey, { forecast: number; actual: number | null } | null>;
      const total = (cells.leste?.forecast ?? 0) + (cells.oeste?.forecast ?? 0);
      return { hour, cells, total };
    });
  }, [hours]);

  const dayTotals = data?.totals;
  const stats = data?.stats;

  if (query.isLoading) {
    return (
      <div className="space-y-3">
        <div className="h-16 animate-pulse rounded-xl bg-white" />
        <div className="h-64 animate-pulse rounded-xl bg-white" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="epr-card px-6 py-12 text-center">
        <h2 className="text-base font-semibold text-navy">Dia não encontrado</h2>
        <p className="mt-1 text-sm text-ink-soft">A previsão de {formatDateBR(date)} não existe mais.</p>
        <Button className="mt-4" onClick={() => navigate("/previsao")}>
          Voltar para a previsão
        </Button>
      </div>
    );
  }

  const isToday = data.day.date === new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/previsao" className="inline-flex items-center gap-1 text-xs font-medium text-ink-soft hover:text-navy">
            <ArrowLeft className="h-3.5 w-3.5" />
            Previsão por dia
          </Link>
          <h1 className="mt-1 text-xl font-bold text-navy sm:text-2xl">
            {formatDateBR(data.day.date)} · {data.day.weekday.charAt(0) + data.day.weekday.slice(1).toLowerCase()}
          </h1>
          <p className="text-sm text-ink-soft">
            Previsto <span className="num font-semibold text-ink">{fmt(stats?.forecastTotal)}</span> · realizado{" "}
            <span className="num font-semibold text-ink">{fmt(stats?.actualTotal)}</span> · {fmtPercent(stats?.percent)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={`/?data=${data.day.date}`} className="text-xs font-semibold text-green-dark hover:underline">
            Lançar no painel
          </Link>
          <Button variant="outline" size="sm" className="gap-1.5 border-line bg-white text-destructive" onClick={() => setConfirmOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" />
            Excluir
          </Button>
        </div>
      </div>

      <WeatherPanel
        weather={data.weather}
        date={data.day.date}
        loading={query.isFetching && !data.weather}
        rainPct={data.day.rainAdjustPct}
        rainBaseTotal={data.day.rainBaseTotal}
        rainPending={applyRain.isPending || removeRain.isPending}
        onApplyRain={() => applyRain.mutateAsync({ date: data.day.date, by: operator || null })}
        onRemoveRain={() => removeRain.mutateAsync({ date: data.day.date, by: operator || null })}
      />

      <section className="epr-card p-4">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-navy">Total previsto do dia</h2>
          <p className="text-xs text-ink-soft">
            Ao mudar um total, as 24 horas daquele recorte são redistribuídas na mesma proporção.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {CATEGORIES.map(category => {
            const total = dayTotals?.[category.key];
            return (
              <div key={category.key} className="rounded-xl border border-line p-3">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: category.color }} />
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{category.short}</p>
                </div>
                <NumberField
                  className="mt-2"
                  ariaLabel={`Previsão total de ${category.label}`}
                  value={total?.forecast ?? 0}
                  onCommit={value =>
                    setDayCategory.mutateAsync({
                      date: data.day.date,
                      category: category.key,
                      total: value ?? 0,
                      by: operator || null,
                    })
                  }
                />
                <p className="mt-1 text-[11px] text-ink-soft">
                  realizado <span className="num">{total?.hasActual ? fmt(total.actual) : "—"}</span>
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="epr-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-navy">Previsão hora a hora</h2>
            <p className="text-xs text-ink-soft">Edite o previsto de cada recorte; o total é Leste + Oeste</p>
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-[11px] text-ink-soft" htmlFor="from-hour">
              A partir de
            </label>
            <select
              id="from-hour"
              value={fromHour}
              onChange={event => setFromHour(Number(event.target.value))}
              className="num h-8 rounded-lg border border-line bg-white px-2 text-xs text-ink outline-none focus:border-green"
            >
              {Array.from({ length: 24 }, (_, hour) => (
                <option key={hour} value={hour}>
                  {formatHour(hour)}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 border-line bg-white text-xs"
              disabled={redistribute.isPending}
              onClick={() =>
                redistribute.mutate({ date: data.day.date, fromHour, by: operator || null })
              }
            >
              {redistribute.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Redistribuir restante
            </Button>
          </div>
        </div>

        <div className="scroll-x">
          <table className="w-full min-w-[620px] border-collapse text-sm">
            <thead className="bg-mist/95">
              <tr className="text-[10px] uppercase tracking-wider text-ink-soft">
                <th className="px-3 py-2 text-left font-semibold">Hora</th>
                {CATEGORIES.map(category => (
                  <th key={category.key} className="px-2 py-2 text-right font-semibold">
                    {category.short}
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {hourlyRows.map(row => (
                <tr key={row.hour} className={row.hour % 2 === 1 ? "bg-white" : "bg-[#fafbfc]"}>
                  <td className="num whitespace-nowrap border-t border-line/70 px-3 py-1 text-[12px] font-semibold text-ink">
                    {formatHour(row.hour)}
                  </td>
                  {CATEGORIES.map(category => (
                    <td key={category.key} className="w-[104px] border-t border-line/70 px-1.5 py-1">
                      <NumberField
                        compact
                        ariaLabel={`${category.label} ${formatHour(row.hour)}`}
                        value={row.cells[category.key]?.forecast ?? 0}
                        onCommit={value =>
                          setHour.mutateAsync({
                            date: data.day.date,
                            hour: row.hour,
                            category: category.key,
                            forecast: value ?? 0,
                            by: operator || null,
                          })
                        }
                      />
                    </td>
                  ))}
                  <td className="num border-t border-line/70 px-3 py-1 text-right text-[12px] font-semibold text-navy">
                    {fmt(row.total)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="sticky bottom-0 bg-navy text-white">
              <tr>
                <td className="px-3 py-2.5 text-xs font-semibold uppercase tracking-wide">Total</td>
                {CATEGORIES.map(category => (
                  <td key={category.key} className="num px-2 py-2.5 text-right text-[12px] font-semibold">
                    {fmt(dayTotals?.[category.key].forecast)}
                  </td>
                ))}
                <td className="num px-3 py-2.5 text-right text-[12px] font-semibold">
                  {fmt((dayTotals?.leste.forecast ?? 0) + (dayTotals?.oeste.forecast ?? 0))}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="border-t border-line px-4 py-2 text-[11px] text-ink-soft">
          {isToday
            ? "Como o dia já começou, use “Redistribuir restante” para jogar o que falta nas horas ainda não lançadas."
            : "A redistribuição usa o remanescente (previsto − realizado) e mantém a proporção das horas em aberto."}
        </p>
      </section>

      <IndicatorsCard
        day={data.day}
        onSave={(values: Partial<Record<IndicatorKey, number | null>>) =>
          setIndicators.mutateAsync({ date: data.day.date, values, by: operator || null })
        }
      />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Excluir a previsão deste dia?</DialogTitle>
            <DialogDescription>
              Remove a previsão e todo o realizado lançado em {formatDateBR(data.day.date)}. Não dá para desfazer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={deleteDay.isPending}
              onClick={() => deleteDay.mutate({ date: data.day.date })}
            >
              {deleteDay.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Excluir dia
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
