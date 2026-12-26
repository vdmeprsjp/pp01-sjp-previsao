import { History, PencilLine, PlusCircle, RefreshCw } from "lucide-react";
import { formatHour, type UpdateEntry } from "@shared/vdm";
import { fmt, fmtSigned, timeAgo, timeInSP } from "@/lib/format";

const CATEGORY_LABEL: Record<string, string> = {
  leste: "Leste",
  oeste: "Oeste",
  manual: "Manual",
  avi: "AVI",
  atm: "ATM",
};

const FIELD_LABEL: Record<string, string> = {
  actual: "realizado",
  forecast: "previsão",
  "forecast-dia": "previsão do dia",
};

function iconFor(field: string) {
  if (field === "dia-criado") return PlusCircle;
  if (field === "redistribuir") return RefreshCw;
  if (field === "forecast" || field === "forecast-dia") return PencilLine;
  return History;
}

export function UpdatesFeed({ updates }: { updates: UpdateEntry[] }) {
  return (
    <section className="epr-card overflow-hidden">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold text-navy">Últimas atualizações</h2>
        <p className="text-xs text-ink-soft">Quem lançou, o que mudou e quando</p>
      </div>
      {updates.length === 0 ? (
        <p className="px-4 py-6 text-sm text-ink-soft">Nenhum lançamento ainda. Digite o realizado de uma hora para começar.</p>
      ) : (
        <ul className="divide-y divide-line/70">
          {updates.map(update => {
            const Icon = iconFor(update.field);
            const hourLabel = update.hour === null ? null : formatHour(update.hour);
            const category = update.category ? CATEGORY_LABEL[update.category] ?? update.category : null;
            const fieldLabel = FIELD_LABEL[update.field] ?? update.field;
            const isCreate = update.field === "dia-criado";
            return (
              <li key={update.id} className="flex items-start gap-3 px-4 py-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-mist text-navy">
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] leading-snug text-ink">
                    {isCreate ? (
                      <span className="font-medium">Dia criado</span>
                    ) : (
                      <>
                        {hourLabel && <span className="num font-semibold">{hourLabel}</span>}
                        {category && <span className="text-ink-soft"> · {category}</span>}
                        <span className="text-ink-soft"> · {fieldLabel}</span>{" "}
                        <span className="num font-semibold">{fmt(update.value)}</span>
                        {update.previous !== null && update.previous !== undefined && (
                          <span className="text-[11px] text-ink-soft"> (antes {fmt(update.previous)})</span>
                        )}
                      </>
                    )}
                  </p>
                  <p className="text-[11px] text-ink-soft">
                    {update.by || "Sem nome"} · {timeInSP(update.createdAt)} · {timeAgo(update.createdAt)}
                  </p>
                </div>
                {update.field === "actual" && update.previous !== null && update.value !== null && (
                  <span className="num text-[11px] text-ink-soft">{fmtSigned(update.value - update.previous)}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
