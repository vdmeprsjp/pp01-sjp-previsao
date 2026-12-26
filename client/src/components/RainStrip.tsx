import { CloudRain, CloudSun, Loader2, Sun, ThermometerSun } from "lucide-react";
import { vdmDropOutlook } from "@shared/weather";
import { weekdayLabel } from "@shared/vdm";
import { trpc } from "@/lib/trpc";
import { useOperatorContext } from "@/contexts/OperatorContext";
import { fmt } from "@/lib/format";
import { cn } from "@/lib/utils";

export function RainStrip({ date, rainAdjustPct }: { date: string; rainAdjustPct: number | null }) {
  const utils = trpc.useUtils();
  const { operator } = useOperatorContext();
  const weather = trpc.vdm.weather.useQuery({ date }, { staleTime: 1000 * 60 * 10 });
  const outlook = vdmDropOutlook(weather.data);
  const invalidate = () => utils.invalidate();
  const applyRain = trpc.vdm.applyRain.useMutation({ onSuccess: invalidate });
  const removeRain = trpc.vdm.removeRain.useMutation({ onSuccess: invalidate });

  if (!outlook.kind && (rainAdjustPct ?? 0) === 0) return null;
  const applied = (rainAdjustPct ?? 0) !== 0;
  const pending = applyRain.isPending || removeRain.isPending;
  const isRain = outlook.kind === "rain" || (applied && (rainAdjustPct ?? 0) >= 20);
  const isSun = applied && (rainAdjustPct ?? 0) < 0;
  const dayLabel = `${weekdayLabel(date)} ${date.slice(8, 10)}/${date.slice(5, 7)}`;

  return (
    <div
      key={date}
      className={cn(
        "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[10px] shadow-sm backdrop-blur",
        isRain
          ? "border-[#e7a29b] bg-[#fdeceb]/95 text-[#7d1a10]"
          : isSun
            ? "border-[#9fd8b4] bg-[#eafaf0]/95 text-[#14532d]"
            : "border-[#f3d9a4] bg-[#fdf6e6]/95 text-[#6d5110]"
      )}
    >
      {isRain ? (
        <CloudRain className="h-3.5 w-3.5 shrink-0" />
      ) : isSun ? (
        <Sun className="h-3.5 w-3.5 shrink-0" />
      ) : outlook.kind === "hot_cloudy" ? (
        <ThermometerSun className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <CloudSun className="h-3.5 w-3.5 shrink-0" />
      )}
      <p className="min-w-0 flex-1 truncate">
        {applied ? (
          <>
            Previsão com{" "}
            <span className="font-semibold">
              {(rainAdjustPct ?? 0) < 0 ? "+" : "−"}
              {fmt(Math.abs(rainAdjustPct ?? 0))}%
            </span>{" "}
            · {dayLabel}
          </>
        ) : outlook.kind === "rain" ? (
          <>
            Chuva prevista · regra EPR <span className="font-semibold">−{fmt(outlook.pct)}%</span> · até{" "}
            {fmt(outlook.prob)}% em {outlook.city} · {fmt(outlook.mm)} mm
          </>
        ) : (
          <>
            Nublado e quente · <span className="font-semibold">−{fmt(outlook.pct)}%</span> ·{" "}
            {fmt(outlook.tMax)} °C em {outlook.city}
          </>
        )}
      </p>
      <button
        type="button"
        disabled={pending}
        onClick={() => (applied ? removeRain.mutate({ date, by: operator || null }) : applyRain.mutate({ date, pct: outlook.pct, by: operator || null }))}
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold text-white transition disabled:opacity-60",
          isRain ? "bg-[#a8251a] hover:bg-[#8f1f16]" : isSun ? "bg-[#15803d] hover:bg-[#166534]" : "bg-navy hover:bg-navy-700"
        )}
      >
        {pending ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : isSun ? (
          <Sun className="h-3 w-3" />
        ) : (
          <CloudRain className="h-3 w-3" />
        )}
        {applied ? "Remover" : `Aplicar −${fmt(outlook.pct)}%`}
      </button>
    </div>
  );
}
