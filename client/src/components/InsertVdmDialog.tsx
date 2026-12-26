import { useEffect, useMemo, useState } from "react";
import { Check, Eraser } from "lucide-react";
import { addDays, currentHour, formatDateBR, formatHour, hourValue, isReturnMonday as isReturnMondayDate, isSundayDate, RETURN_CUTOFF_HOUR, type CategoryKey, type HourCell } from "@shared/vdm";
import { fmt, timeInSP } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export interface VdmEntry {
  supervisor: string;
  leste: number | null;
  oeste: number | null;
  atm: number | null;
  avi: number | null;
  manual: number | null;
}

const FIELDS: { key: keyof Omit<VdmEntry, "supervisor">; label: string; category: CategoryKey }[] = [
  { key: "leste", label: "VDM Leste 2026", category: "leste" },
  { key: "oeste", label: "VDM Oeste 2026", category: "oeste" },
  { key: "atm", label: "ATM", category: "atm" },
  { key: "avi", label: "AVI", category: "avi" },
  { key: "manual", label: "Manual", category: "manual" },
];

function parseNumber(text: string) {
  const clean = text.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "");
  if (!clean) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? value : null;
}

function toText(value: number | null | undefined) {
  return value === null || value === undefined ? "" : String(Math.round(value));
}

export function InsertVdmDialog({
  open,
  onOpenChange,
  date,
  today,
  hours,
  operator,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: string;
  today: string;
  hours: HourCell[];
  operator: string;
  onSave: (hour: number, entry: VdmEntry) => Promise<unknown>;
}) {
  const isToday = date === today;
  const [hour, setHour] = useState(currentHour());
  const isSunday = isSundayDate(date);
  // Segunda seguinte ao domingo: o retorno só conta até as 10h.
  const isReturnMonday = isSundayDate(addDays(date, -1)) && isReturnMondayDate(date);
  const [supervisor, setSupervisor] = useState(operator);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ hour: number; total: number; supervisor: string } | null>(null);

  // Na segunda do retorno só existem horas até o corte (10h).
  const hourOptions = useMemo(
    () => Array.from({ length: isReturnMonday ? RETURN_CUTOFF_HOUR + 1 : 24 }, (_, index) => index),
    [isReturnMonday]
  );
  const lastHour = hourOptions[hourOptions.length - 1];

  // abre no horário certo e traz o que já foi lançado naquela hora
  useEffect(() => {
    if (!open) return;
    if (isToday) {
      setHour(Math.min(currentHour(), lastHour));
    } else {
      const firstOpen = hourOptions.find(item => hourValue(hours, item, "total", "actual") === null);
      setHour(firstOpen ?? lastHour);
    }
    setSaved(null);
  }, [open, isToday, hours, hourOptions, lastHour]);

  useEffect(() => {
    if (!open) return;
    setSupervisor(current => current || operator);
  }, [open, operator]);

  useEffect(() => {
    if (!open) return;
    const next: Record<string, string> = {};
    for (const field of FIELDS) {
      next[field.key] = toText(hourValue(hours, hour, field.category, "actual"));
    }
    setTexts(next);
  }, [open, hour, hours]);

  const values = FIELDS.reduce<Record<string, number | null>>((acc, field) => {
    acc[field.key] = parseNumber(texts[field.key] ?? "");
    return acc;
  }, {});

  const leste = values.leste;
  const oeste = values.oeste;
  const total = (leste ?? 0) + (oeste ?? 0);
  const hasAny = FIELDS.some(field => values[field.key] !== null);
  const [hint, setHint] = useState<string | null>(null);
  const totalForecast = (hourValue(hours, hour, "leste", "forecast") ?? 0) + (hourValue(hours, hour, "oeste", "forecast") ?? 0);

  async function submit() {
    if (!hasAny) {
      setHint("Preencha ao menos um valor (leste, oeste, ATM, AVI ou manual) para salvar.");
      return;
    }
    setHint(null);
    setSaving(true);
    try {
      await onSave(hour, {
        supervisor: supervisor.trim(),
        leste: values.leste,
        oeste: values.oeste,
        atm: values.atm,
        avi: values.avi,
        manual: values.manual,
      });
      setSaved({ hour, total, supervisor: supervisor.trim() });
      if (hour < 23) setHour(hour + 1);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Inserir VDM</DialogTitle>
          <DialogDescription>
            {formatDateBR(date)} · preencha o supervisor e os valores da hora. VDM 2026 é a soma de Leste + Oeste.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
          {isSunday && (
            <div className="rounded-lg border border-[#f3d9a4] bg-[#fdf6e6] px-3 py-2 text-[11px] text-[#7a5a12]">
              <span className="font-semibold">Domingo:</span> confira a hora do lançamento. O saldo de retorno soma o
              fluxo Oeste de quinta a domingo <span className="font-semibold">até 13h</span>; horas depois das 13h não
              entram nessa conta.
              {hour > 13 && (
                <span className="mt-1 block font-semibold">
                  A hora escolhida ({formatHour(hour)}) está fora do corte das 13h.
                </span>
              )}
            </div>
          )}
          {isReturnMonday && (
            <div className="rounded-lg border border-[#f3d9a4] bg-[#fdf6e6] px-3 py-2 text-[11px] text-[#7a5a12]">
              <span className="font-semibold">Segunda do retorno:</span> aqui só aparecem as horas{" "}
              <span className="font-semibold">até as {RETURN_CUTOFF_HOUR}h</span>, que são as que descontam o “Falta
              retornar”.
            </div>
          )}
          <div>
            <p className="label-xs mb-1">Hora</p>
            <div className="grid grid-cols-8 gap-1">
              {hourOptions.map(item => {
                const actual = hourValue(hours, item, "total", "actual");
                const active = item === hour;
                const isNow = isToday && item === currentHour();
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setHour(item)}
                    className={cn(
                      "flex flex-col items-center rounded-lg border px-1 py-1 text-[11px] font-semibold transition",
                      active
                        ? "border-navy bg-navy text-white"
                        : actual !== null
                          ? "border-green/40 bg-green-soft text-green-dark"
                          : "border-line bg-white text-ink-soft hover:border-navy/30",
                      isNow && !active && "ring-1 ring-green/50"
                    )}
                  >
                    <span className="num">{formatHour(item)}</span>
                    <span className={cn("num text-[9px] font-normal", active ? "text-white/70" : "text-ink-soft/80")}>
                      {actual !== null ? fmt(actual) : "—"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="vdm-supervisor" className="label-xs mb-1 block">
              Supervisor
            </label>
            <Input
              id="vdm-supervisor"
              value={supervisor}
              onChange={event => setSupervisor(event.target.value)}
              placeholder="Nome do supervisor de plantão"
              className="h-10"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {FIELDS.map((field, index) => (
              <div key={field.key} className={cn(index < 2 ? "col-span-1" : "col-span-1")}>
                <label htmlFor={`vdm-${field.key}`} className="label-xs mb-1 block">
                  {field.label}
                </label>
                <Input
                  id={`vdm-${field.key}`}
                  inputMode="numeric"
                  autoFocus={index === 0}
                  value={texts[field.key] ?? ""}
                  onChange={event => setTexts(current => ({ ...current, [field.key]: event.target.value }))}
                  onKeyDown={event => {
                    if (event.key === "Enter") void submit();
                  }}
                  placeholder="—"
                  className="num h-10 font-semibold"
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-lg bg-mist px-3 py-2 text-xs">
            <span className="text-ink-soft">
              VDM 2026 às {formatHour(hour)} <span className="num font-bold text-navy">{fmt(total)}</span>
            </span>
            <span className="text-ink-soft">
              previsto da hora <span className="num font-semibold text-ink">{fmt(totalForecast)}</span>
            </span>
          </div>

          {hint && (
            <p className="rounded-lg bg-[#fdeceb] px-3 py-2 text-xs font-medium text-[#7d1a10]">{hint}</p>
          )}

          {saved && (
            <p className="flex items-center gap-1.5 rounded-lg bg-green-soft px-3 py-2 text-xs font-medium text-green-dark">
              <Check className="h-3.5 w-3.5" />
              {fmt(saved.total)} lançado às {formatHour(saved.hour)}
              {saved.supervisor ? ` · supervisor ${saved.supervisor}` : ""} · {timeInSP(new Date().toISOString())}
            </p>
          )}
        </div>

        <div className="mt-1 flex items-center justify-end gap-2">
          <Button
            variant="outline"
            className="mr-auto gap-1.5"
            onClick={() => {
              setTexts({ leste: "0", oeste: "0", atm: "0", avi: "0", manual: "0" });
              setSaved(null);
              setHint(null);
            }}
          >
            <Eraser className="h-4 w-4" />
            Zerar dados
          </Button>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button disabled={saving} onClick={submit}>
            {saving ? "Salvando…" : "Salvar VDM"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
