import { useState } from "react";
import { Download, Loader2, Printer, Save } from "lucide-react";
import { addDays, formatDateBR, isAltaTemporada, isSundayDate, weekdayLabel } from "@shared/vdm";
import { extraSlotsForDate, type ExtraShift, type ExtraSlot } from "@shared/staff";
import { trpc } from "@/lib/trpc";
import { useOperatorContext } from "@/contexts/OperatorContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { fmt } from "@/lib/format";
import { PeriodSwitch, defaultPeriodFromDates, periodStart, periodStarts } from "@/components/PeriodSwitch";

type Draft = { day: ExtraSlot[]; night: ExtraSlot[] };

/** Dias que ficam de fora da impressão (continuam na tela e na planilha). */
const PRINT_HIDDEN_DATES = ["2027-01-08", "2027-01-09", "2027-01-10"];

const SUPERVISORS = ["Adriano Amaral", "Beatriz Alves", "Jefferson Fernandes", "Loizete Terras"];

const EMPTY_SLOT: ExtraSlot = { name: "", shift: "normal" };

function pad(list: ExtraSlot[] | undefined, slots = 5): ExtraSlot[] {
  const base = (list ?? []).slice(0, slots);
  return Array.from({ length: slots }, (_, index) => base[index] ?? EMPTY_SLOT);
}

export default function Equipe() {
  const { operator } = useOperatorContext();
  const utils = trpc.useUtils();
  const listQuery = trpc.staff.list.useQuery({ limit: 120 });
  const daysQuery = trpc.vdm.list.useQuery();
  const save = trpc.staff.upsert.useMutation({
    onSuccess: async () => {
      await utils.staff.list.invalidate();
    },
  });
  const [draft, setDraft] = useState<Record<string, Draft>>({});

  const records = listQuery.data ?? [];
  const allDates = (daysQuery.data?.days ?? [])
    .map(item => item.day.date)
    .slice()
    .sort();
  // Os períodos normais não misturam os dias da alta temporada (esses têm a aba própria).
  const regularDates = allDates.filter(date => !isAltaTemporada(date));
  const periods = periodStarts(regularDates);
  const [period, setPeriod] = useState<string | null>(null);
  const activePeriod = period ?? defaultPeriodFromDates(periods, regularDates, daysQuery.data?.today ?? "");
  // Alta temporada 2027: dias com VDM previsto acima de 38.000 + o réveillon (31/12), com 5 lugares por turno.
  const SEASON_EXTRA_MIN = 38_000;
  const SEASON_EXTRA_ALWAYS = ["2026-12-25", "2026-12-31"];
  const forecastByDate = new Map<string, number>(
    (daysQuery.data?.days ?? []).map(item => [
      item.day.date,
      (item.totals.leste?.forecast ?? 0) + (item.totals.oeste?.forecast ?? 0),
    ])
  );
  const [seasonMode, setSeasonMode] = useState(() => new URLSearchParams(window.location.search).get("aba") === "alta");
  const seasonDays = allDates.filter(
    date =>
      isAltaTemporada(date) && ((forecastByDate.get(date) ?? 0) > SEASON_EXTRA_MIN || SEASON_EXTRA_ALWAYS.includes(date))
  );
  // A segunda do retorno (30/11) não entra na programação de extras.
  const days = seasonMode
    ? seasonDays
    : regularDates.filter(date => periodStart(date) === activePeriod && !isSundayDate(addDays(date, -1)));

  function valueFor(date: string): Draft {
    if (draft[date]) return draft[date];
    const record = records.find(item => item.date === date);
    const slots = extraSlotsForDate(date);
    return { day: pad(record?.extraDay, slots), night: pad(record?.extraNight, slots) };
  }

  function update(date: string, shift: "day" | "night", index: number, patch: Partial<ExtraSlot>) {
    const current = valueFor(date);
    const nextList = current[shift].slice();
    nextList[index] = { ...nextList[index], ...patch };
    setDraft({ ...draft, [date]: { ...current, [shift]: nextList } });
  }

  function submit(date: string) {
    const current = valueFor(date);
    const clean = (list: ExtraSlot[]) => list.map(slot => ({ ...slot, name: slot.name.trim() })).filter(slot => slot.name);
    save.mutate({
      date,
      extraDay: clean(current.day),
      extraNight: clean(current.night),
      by: operator || null,
    });
  }

  function exportCsv() {
    const rows: string[][] = [
      ["Data", "Dia", "VDM previsto", "Turno", "Posição", "Nome", "Horário", "Compareceu", "Atualizado por", "Atualizado em"],
    ];
    for (const date of days) {
      const record = records.find(item => item.date === date);
      const slots = extraSlotsForDate(date);
      const current = valueFor(date);
      for (const shiftKey of ["day", "night"] as const) {
        const savedList = record?.[shiftKey === "day" ? "extraDay" : "extraNight"];
        pad(savedList, Math.max(slots, savedList?.length ?? 0)).forEach((slot, index) => {
          // Exporta as vagas de cada dia, mesmo vazias, para a planilha acompanhar a previsão atual.
          const attended = slot.attended === true ? "Sim" : slot.attended === false ? "Não" : "Não marcado";
          const updatedAt = record?.updatedAt ? new Date(record.updatedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "";
          rows.push([
            formatDateBR(date),
            weekdayLabel(date),
            String(Math.round(forecastByDate.get(date) ?? 0)),
            shiftKey === "day" ? "Diurno" : "Noturno",
            String(index + 1),
            slot.name.trim() || "",
            slot.shift === "intermediario" ? "Intermediário" : "Normal",
            attended,
            record?.updatedBy ?? "",
            updatedAt,
          ]);
        });
      }
    }
    const csv = rows.map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const blob = new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "").slice(0, 12);
    link.download = `programacao-extras-${stamp}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="label-xs">Pessoas</p>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h1 className="mt-0.5 text-xl font-bold text-navy sm:text-2xl">Programação de extras</h1>
          <div className="no-print flex flex-wrap gap-1.5">
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => window.print()} disabled={days.length === 0}>
              <Printer className="h-3.5 w-3.5" />
              Imprimir
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={exportCsv} disabled={days.length === 0}>
              <Download className="h-3.5 w-3.5" />
              Exportar planilha
            </Button>
          </div>
        </div>
        <p className="mt-0.5 text-sm text-ink-soft">
          {seasonMode
            ? "Alta temporada 2027 · acima de 38 mil + Natal (25/12) e réveillon (31/12) · 5 lugares por turno (3 no Natal)"
            : "No período · 5 lugares no diurno e 5 no noturno, com turno (N ou I) e comparecimento (✓ compareceu / ✕ faltou)"}
        </p>
      </div>

      <div className="no-print flex flex-wrap gap-1.5">
        {[
          { key: false, label: "Períodos" },
          { key: true, label: `Alta temporada 2027 · acima de 38 mil (${seasonDays.length} dias)` },
        ].map(option => (
          <button
            key={String(option.key)}
            type="button"
            onClick={() => setSeasonMode(option.key)}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
              seasonMode === option.key
                ? "border-navy bg-navy text-white shadow-sm"
                : "border-line bg-white/90 text-navy hover:bg-mist"
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {!seasonMode && <div className="no-print"><PeriodSwitch periods={periods} value={activePeriod} onChange={setPeriod} dates={regularDates} /></div>}

      <div className="hidden items-center gap-3 rounded-lg bg-navy px-4 py-2.5 text-white print:flex">
        <img src="/epr-logo.png" alt="EPR Litoral Pioneiro" className="h-11 w-auto shrink-0" />
        <div className="leading-tight">
          <p className="text-[15px] font-bold">PP01 São José dos Pinhais · Programação de extras</p>
          <p className="text-[11px] text-white/80">
            {seasonMode ? "Alta temporada 2027 · 21/12/2026 a 10/01/2027" : "Período selecionado"} · impresso em{" "}
            {new Date().toLocaleDateString("pt-BR")} às {new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          </p>
        </div>
      </div>
      <section className="epr-card overflow-hidden print:shadow-none">
        <div className="divide-y divide-line/70">
          {days.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-ink-soft">Nenhum dia cadastrado.</p>
          )}
          {days.map(date => {
            const current = valueFor(date);
            const pending = save.isPending && save.variables?.date === date;
            const saved = save.isSuccess && save.variables?.date === date;
            return (
              <div
                key={date}
                className={cn("break-inside-avoid px-3 py-2", PRINT_HIDDEN_DATES.includes(date) && "print:hidden")}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-navy">
                    {weekdayLabel(date)}{" "}
                    <span className="num font-normal text-ink-soft">{formatDateBR(date)}</span>
                    {seasonMode && (
                      <span className="num ml-2 rounded-md bg-[#e53935] px-1.5 py-0.5 text-[10px] font-bold text-white print:bg-transparent print:text-navy">
                        VDM {fmt(forecastByDate.get(date) ?? 0)}
                      </span>
                    )}
                    <span className="ml-1.5 text-[10px] font-normal text-ink-soft">
                      {extraSlotsForDate(date)} diurno + {extraSlotsForDate(date)} noturno
                    </span>
                  </p>
                  <div className="flex items-center gap-2">
                    {saved && <span className="text-[11px] font-medium text-green-dark">Salvo</span>}
                    <Button size="sm" variant="outline" className="no-print gap-1.5" onClick={() => submit(date)} disabled={pending}>
                      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      Salvar
                    </Button>
                  </div>
                </div>
                <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                  {(["day", "night"] as const).map(shiftKey => (
                    <div key={shiftKey} className="rounded-lg bg-mist/70 p-1.5">
                      <p className="label-xs mb-1">{shiftKey === "day" ? "Extras diurno" : "Extras noturno"}</p>
                      <div className="space-y-1">
                        {Array.from({ length: extraSlotsForDate(date) }, (_, index) => {
                          const slot = current[shiftKey][index] ?? EMPTY_SLOT;
                          return (
                            <div key={index} className="flex items-center gap-1">
                              <Input
                                value={slot.name}
                                maxLength={60}
                                placeholder={`${index + 1}º nome`}
                                onChange={event => update(date, shiftKey, index, { name: event.target.value })}
                                className="h-7 flex-1 text-[12px]"
                              />
                              <AttendedToggle
                                value={slot.attended}
                                onChange={attended => update(date, shiftKey, index, { attended })}
                              />
                              <ShiftToggle
                                value={slot.shift}
                                onChange={shift => update(date, shiftKey, index, { shift })}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
      <section className="epr-card break-inside-avoid border-l-4 border-l-green px-4 py-3 print:shadow-none">
        <p className="text-[11px] font-bold uppercase tracking-wider text-green-dark">Garra e compromisso</p>
        <p className="mt-1 text-[13px] leading-relaxed text-navy">
          Cada extra programado nesta alta temporada é uma prova de garra e compromisso: são horas a mais, muitas vezes
          no feriado, para que cada motorista atravesse a BR-277 com segurança e chegue ao seu destino. Obrigado a toda
          a equipe pela força, pela responsabilidade e pelo cuidado com quem viaja. Juntos fazemos a diferença.
        </p>
      </section>
      <section className="epr-card break-inside-avoid px-4 py-4 print:shadow-none">
        <p className="text-[11px] font-bold uppercase tracking-wider text-navy">Assinaturas</p>
        <div className="mt-8 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {SUPERVISORS.map(name => (
            <div key={name} className="text-center">
              <div className="mx-auto h-px w-full bg-navy/70" />
              <p className="mt-1 text-[13px] font-semibold text-navy">{name}</p>
              <p className="text-[11px] text-ink-soft">Supervisor(a)</p>
            </div>
          ))}
        </div>
        <div className="mx-auto mt-10 max-w-md text-center">
          <div className="mx-auto h-px w-full bg-navy/70" />
          <p className="mt-1 text-[13px] font-semibold text-navy">Edenise Guzatti</p>
          <p className="text-[11px] text-ink-soft">
            Coordenação de Arrecadação / Coordenação CCT / Coordenação Trânsito Mais
          </p>
        </div>
      </section>
      {save.error && <p className="text-xs text-destructive">{save.error.message}</p>}
    </div>
  );
}

function AttendedToggle({ value, onChange }: { value?: boolean; onChange: (value: boolean | undefined) => void }) {
  const options: { key: boolean; label: string; title: string; on: string }[] = [
    { key: true, label: "✓", title: "Compareceu", on: "bg-[#0a7f37] text-white" },
    { key: false, label: "✕", title: "Não compareceu", on: "bg-[#c62828] text-white" },
  ];
  return (
    <div className="flex shrink-0 overflow-hidden rounded-md border border-line" title="Compareceu ao extra">
      {options.map(option => (
        <button
          key={option.label}
          type="button"
          title={option.title}
          onClick={() => onChange(value === option.key ? undefined : option.key)}
          className={cn(
            "h-7 w-6 text-[12px] font-bold transition",
            value === option.key ? option.on : "bg-white text-ink-soft hover:bg-mist"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ShiftToggle({ value, onChange }: { value: ExtraShift; onChange: (shift: ExtraShift) => void }) {
  const options: { key: ExtraShift; label: string; title: string }[] = [
    { key: "normal", label: "N", title: "Horário normal" },
    { key: "intermediario", label: "I", title: "Intermediário" },
  ];
  return (
    <div className="flex shrink-0 overflow-hidden rounded-md border border-line" title="Turno do extra">
      {options.map(option => (
        <button
          key={option.key}
          type="button"
          title={option.title}
          onClick={() => onChange(option.key)}
          className={cn(
            "h-7 w-7 text-[11px] font-bold transition",
            value === option.key ? "bg-navy text-white" : "bg-white text-ink-soft hover:bg-mist"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
