/** Faixas de cor do VDM diário (alta temporada). */
export type FlowLevel = "low" | "yellow" | "orange" | "red";

export const FLOW_THRESHOLDS = { yellow: 35_000, orange: 40_000, red: 45_000 } as const;

export function flowLevel(total: number | null | undefined): FlowLevel {
  if (!total) return "low";
  if (total > FLOW_THRESHOLDS.red) return "red";
  if (total > FLOW_THRESHOLDS.orange) return "orange";
  if (total > FLOW_THRESHOLDS.yellow) return "yellow";
  return "low";
}

export const FLOW_LEVEL_STYLE: Record<FlowLevel, { bg: string; fg: string; label: string }> = {
  low: { bg: "#e6edf5", fg: "#0b2a4a", label: "Até 35 mil" },
  yellow: { bg: "#ffd400", fg: "#000000", label: "Acima de 35 mil" },
  orange: { bg: "#ff8a00", fg: "#000000", label: "Acima de 40 mil" },
  red: { bg: "#e53935", fg: "#ffffff", label: "Acima de 45 mil" },
};
