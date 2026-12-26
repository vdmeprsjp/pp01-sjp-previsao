import { Download } from "lucide-react";
import { Link } from "wouter";
import { formatDateBR, weekdayLabel } from "@shared/vdm";
import { trpc } from "@/lib/trpc";
import { fmt, fmtPercent, fmtSigned } from "@/lib/format";
import { Button } from "@/components/ui/button";

function csvValue(value: number | null | undefined) {
  if (value === null || value === undefined) return "";
  return String(Math.round(value * 100) / 100).replace(".", ",");
}

export default function Historico() {
  const listQuery = trpc.vdm.list.useQuery(undefined, { refetchInterval: 60_000 });
  const days = listQuery.data?.days ?? [];

  const launched = days.filter(item => item.stats.actualTotal > 0);
  const forecastLaunched = launched.reduce((sum, item) => sum + item.stats.forecastTotal, 0);
  const actualLaunched = launched.reduce((sum, item) => sum + item.stats.actualTotal, 0);
  const adherence = forecastLaunched ? (actualLaunched / forecastLaunched) * 100 : 0;

  function exportCsv() {
    const header = [
      "Data",
      "Dia da semana",
      "VDM previsto",
      "VDM realizado",
      "Diferenca",
      "% atingido",
      "Leste previsto",
      "Leste realizado",
      "Oeste previsto",
      "Oeste realizado",
      "Manual previsto",
      "Manual realizado",
      "AVI previsto",
      "AVI realizado",
      "ATM previsto",
      "ATM realizado",
      "Referencia 2025",
    ];
    const lines = days.map(({ day, totals, stats }) =>
      [
        formatDateBR(day.date),
        weekdayLabel(day.date),
        csvValue(stats.forecastTotal),
        csvValue(stats.actualTotal),
        csvValue(stats.actualTotal - stats.forecastTotal),
        csvValue(stats.percent),
        csvValue(totals.leste.forecast),
        csvValue(totals.leste.actual),
        csvValue(totals.oeste.forecast),
        csvValue(totals.oeste.actual),
        csvValue(totals.manual.forecast),
        csvValue(totals.manual.actual),
        csvValue(totals.avi.forecast),
        csvValue(totals.avi.actual),
        csvValue(totals.atm.forecast),
        csvValue(totals.atm.actual),
        csvValue(day.refTotal),
      ].join(";")
    );
    const content = `\uFEFF${[header.join(";"), ...lines].join("\r\n")}`;
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "vdm-epr-historico.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label-xs">Acompanhamento</p>
          <h1 className="mt-0.5 text-xl font-bold text-navy sm:text-2xl">Histórico e aderência</h1>
          <p className="mt-0.5 text-sm text-ink-soft">Previsto x realizado por dia e por recorte, com referência de 2025</p>
        </div>
        <Button variant="outline" className="gap-2 border-line bg-white" onClick={exportCsv} disabled={days.length === 0}>
          <Download className="h-4 w-4" />
          Exportar CSV
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="epr-card p-4">
          <p className="label-xs">Dias com lançamento</p>
          <p className="num mt-1 text-2xl font-bold text-navy">
            {launched.length}
            <span className="text-sm font-medium text-ink-soft"> / {days.length}</span>
          </p>
        </div>
        <div className="epr-card p-4">
          <p className="label-xs">Previsto (dias lançados)</p>
          <p className="num mt-1 text-2xl font-bold text-navy">{fmt(forecastLaunched)}</p>
        </div>
        <div className="epr-card p-4">
          <p className="label-xs">Realizado</p>
          <p className="num mt-1 text-2xl font-bold text-green-dark">{fmt(actualLaunched)}</p>
        </div>
        <div className="epr-card p-4">
          <p className="label-xs">Aderência</p>
          <p className="num mt-1 text-2xl font-bold text-navy">{launched.length ? fmtPercent(adherence) : "—"}</p>
          <p className="text-xs text-ink-soft">realizado ÷ previsto</p>
        </div>
      </div>

      <section className="epr-card overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-navy">Dias cadastrados</h2>
          <p className="text-xs text-ink-soft">Toque no dia para abrir a previsão e ajustar</p>
        </div>

        {listQuery.isLoading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3, 4].map(index => (
              <div key={index} className="h-10 animate-pulse rounded-lg bg-mist" />
            ))}
          </div>
        ) : days.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-ink-soft">Nenhum dia cadastrado ainda.</p>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead className="bg-mist/95">
                <tr className="text-[10px] uppercase tracking-wider text-ink-soft">
                  <th className="px-4 py-2 text-left font-semibold">Data</th>
                  <th className="px-2 py-2 text-right font-semibold">Previsto</th>
                  <th className="px-2 py-2 text-right font-semibold">Realizado</th>
                  <th className="px-2 py-2 text-right font-semibold">Diferença</th>
                  <th className="px-2 py-2 text-right font-semibold">%</th>
                  <th className="px-2 py-2 text-right font-semibold">Leste</th>
                  <th className="px-2 py-2 text-right font-semibold">Oeste</th>
                  <th className="px-2 py-2 text-right font-semibold">Manual</th>
                  <th className="px-2 py-2 text-right font-semibold">AVI</th>
                  <th className="px-2 py-2 text-right font-semibold">ATM</th>
                  <th className="px-4 py-2 text-right font-semibold">2025</th>
                </tr>
              </thead>
              <tbody>
                {days.map(({ day, totals, stats }) => {
                  const diff = stats.actualTotal - stats.forecastTotal;
                  return (
                    <tr key={day.date} className="border-t border-line/70 odd:bg-white even:bg-[#fafbfc]">
                      <td className="px-4 py-2">
                        <Link href={`/previsao/${day.date}`} className="group inline-flex flex-col">
                          <span className="num text-[13px] font-semibold text-navy group-hover:text-green-dark">
                            {formatDateBR(day.date)}
                          </span>
                          <span className="text-[11px] text-ink-soft">{weekdayLabel(day.date)}</span>
                        </Link>
                      </td>
                      <td className="num px-2 py-2 text-right text-[13px] font-semibold text-ink">{fmt(stats.forecastTotal)}</td>
                      <td className="num px-2 py-2 text-right text-[13px] font-semibold text-green-dark">
                        {stats.actualTotal > 0 ? fmt(stats.actualTotal) : "—"}
                      </td>
                      <td className="num px-2 py-2 text-right text-[12px] text-ink-soft">
                        {stats.actualTotal > 0 ? fmtSigned(diff) : "—"}
                      </td>
                      <td className="num px-2 py-2 text-right text-[12px] text-ink-soft">
                        {stats.actualTotal > 0 ? fmtPercent(stats.percent, 0) : "—"}
                      </td>
                      {(["leste", "oeste", "manual", "avi", "atm"] as const).map(key => (
                        <td key={key} className="px-2 py-2 text-right">
                          <span className="num text-[12px] text-ink">{fmt(totals[key].forecast)}</span>
                          <span className="block text-[10px] text-ink-soft">
                            {totals[key].hasActual ? fmt(totals[key].actual) : "—"}
                          </span>
                        </td>
                      ))}
                      <td className="num px-4 py-2 text-right text-[12px] text-ink-soft">{fmt(day.refTotal)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t border-line px-4 py-2 text-[11px] text-ink-soft">
          Em cada recorte, o número maior é o previsto e o menor, abaixo, é o realizado.
        </p>
      </section>

      <section className="epr-card p-4">
        <h2 className="text-sm font-semibold text-navy">Comparação com 2025</h2>
        <p className="text-xs text-ink-soft">Variação do previsto de cada dia em relação ao mesmo dia do ano passado</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {days
            .filter(item => item.day.refTotal)
            .map(({ day, stats }) => {
              const variation = day.refTotal ? (stats.forecastTotal / day.refTotal - 1) * 100 : 0;
              return (
                <div key={day.date} className="rounded-xl border border-line p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-navy">{formatDateBR(day.date)}</p>
                    <span
                      className={`num text-[11px] font-semibold ${variation >= 0 ? "text-green-dark" : "text-[#c08a1d]"}`}
                    >
                      {variation >= 0 ? "+" : ""}
                      {fmtPercent(variation)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-end justify-between text-[11px] text-ink-soft">
                    <span>
                      2025 <span className="num font-semibold text-ink">{fmt(day.refTotal)}</span>
                    </span>
                    <span>
                      2026 <span className="num font-semibold text-navy">{fmt(stats.forecastTotal)}</span>
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-navy-100">
                    <div
                      className="h-full rounded-full bg-navy"
                      style={{ width: `${Math.min(100, (stats.forecastTotal / Math.max(day.refTotal ?? 1, stats.forecastTotal)) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
        </div>
      </section>
    </div>
  );
}
