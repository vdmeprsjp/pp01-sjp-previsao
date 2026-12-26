import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { formatDateBR, weekdayLabel } from "@shared/vdm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export interface CreateDayInput {
  date: string;
  baseDate: string | null;
  total: number | null;
}

export function CreateDayDialog({
  open,
  onOpenChange,
  defaultDate,
  dates,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDate: string;
  dates: string[];
  onCreate: (input: CreateDayInput) => Promise<unknown>;
}) {
  const [date, setDate] = useState(defaultDate);
  const [baseDate, setBaseDate] = useState<string>("");
  const [total, setTotal] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDate(defaultDate);
    setBaseDate("");
    setTotal("");
    setError(null);
  }, [open, defaultDate]);

  async function submit() {
    if (!date) return;
    setSaving(true);
    setError(null);
    try {
      await onCreate({
        date,
        baseDate: baseDate || null,
        total: total.trim() ? Number(total.replace(/\./g, "").replace(",", ".")) : null,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar o dia");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Criar previsão de um dia</DialogTitle>
          <DialogDescription>
            O dia é montado com o perfil horário da média dos dias cadastrados (ou de um dia base) e pode ser ajustado
            depois em Previsão.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="label-xs" htmlFor="new-day-date">
              Data
            </label>
            <Input
              id="new-day-date"
              type="date"
              value={date}
              onChange={event => setDate(event.target.value)}
              className="num mt-1"
            />
            {date && (
              <p className="mt-1 text-[11px] text-ink-soft">
                {weekdayLabel(date)}, {formatDateBR(date)}
              </p>
            )}
          </div>

          <div>
            <label className="label-xs" htmlFor="new-day-base">
              Base do perfil horário
            </label>
            <select
              id="new-day-base"
              value={baseDate}
              onChange={event => setBaseDate(event.target.value)}
              className="mt-1 h-10 w-full rounded-md border border-line bg-white px-3 text-sm text-ink outline-none focus:border-green focus:ring-2 focus:ring-green/25"
            >
              <option value="">Média dos dias cadastrados</option>
              {dates.map(item => (
                <option key={item} value={item}>
                  Copiar de {formatDateBR(item)} ({weekdayLabel(item)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label-xs" htmlFor="new-day-total">
              VDM total previsto do dia (opcional)
            </label>
            <Input
              id="new-day-total"
              inputMode="numeric"
              placeholder="Ex.: 38.000 — em branco usa a média"
              value={total}
              onChange={event => setTotal(event.target.value.replace(/[^\d.,]/g, ""))}
              className="num mt-1"
            />
          </div>

          {error && <p className="rounded-lg bg-[#fdf4f3] px-3 py-2 text-xs text-destructive">{error}</p>}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving || !date}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Criar dia
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
