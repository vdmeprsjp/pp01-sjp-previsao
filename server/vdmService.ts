import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "./db";
import { getWeather } from "./weather";
import { vdmDays, vdmHours, vdmUpdates, type VdmDay } from "../drizzle/schema";
import { RAIN_DROP_PCT, rainOutlook, vdmDropOutlook } from "../shared/weather";
import {
  CATEGORY_KEYS,
  categoryTotals,
  dayStats,
  round3,
  weekdayOf,
  addDays,
  type CategoryKey,
  type DayRecord,
  type DaySummary,
  type HourCell,
  type TotalsByCategory,
  type UpdateEntry,
  serraFlowFor,
  isSundayDate,
} from "../shared/vdm";

async function db() {
  const instance = await getDb();
  if (!instance) throw new Error("Banco de dados indisponível");
  return instance;
}

function parseRefHourly(raw: string | null): number[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(Number) : null;
  } catch {
    return null;
  }
}

export function toDayRecord(row: VdmDay): DayRecord {
  return {
    id: row.id,
    date: row.date,
    weekday: row.weekday,
    refTotal: row.refTotal ?? null,
    refLeste: row.refLeste ?? null,
    refOeste: row.refOeste ?? null,
    refManual: row.refManual ?? null,
    refAvi: row.refAvi ?? null,
    refAtm: row.refAtm ?? null,
    refHourly: parseRefHourly(row.refHourly),
    refRemanescente: row.refRemanescente === null || row.refRemanescente === undefined ? null : Number(row.refRemanescente),
    refRetornoDom: row.refRetornoDom === null || row.refRetornoDom === undefined ? null : Number(row.refRetornoDom),
    descidaLitoral: row.descidaLitoral ?? null,
    subidaCuritiba: row.subidaCuritiba ?? null,
    fluxoPr410: row.fluxoPr410 ?? null,
    fluxoPr412: row.fluxoPr412 ?? null,
    remanescente: row.remanescente ?? null,
    retornoDom: row.retornoDom ?? null,
    rainAdjustPct: Number(row.rainAdjustPct ?? 0),
    rainBaseTotal: row.rainBaseTotal === null || row.rainBaseTotal === undefined ? null : Number(row.rainBaseTotal),
    note: row.note ?? null,
    updatedBy: row.updatedBy ?? null,
    updatedAt: row.updatedAt ?? null,
  };
}

function toHourCell(row: typeof vdmHours.$inferSelect): HourCell {
  return {
    hour: row.hour,
    category: row.category as CategoryKey,
    forecast: Number(row.forecast ?? 0),
    actual: row.actual === null || row.actual === undefined ? null : Number(row.actual),
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt,
  };
}

export async function listDays(): Promise<DayRecord[]> {
  const d = await db();
  const rows = await d.select().from(vdmDays).orderBy(asc(vdmDays.date));
  return rows.map(toDayRecord);
}

export async function getDayByDate(date: string): Promise<DayRecord | null> {
  const d = await db();
  const rows = await d.select().from(vdmDays).where(eq(vdmDays.date, date)).limit(1);
  return rows.length ? toDayRecord(rows[0]) : null;
}

export async function getDayById(id: number): Promise<DayRecord | null> {
  const d = await db();
  const rows = await d.select().from(vdmDays).where(eq(vdmDays.id, id)).limit(1);
  return rows.length ? toDayRecord(rows[0]) : null;
}

export async function getHours(dayId: number): Promise<HourCell[]> {
  const d = await db();
  const rows = await d.select().from(vdmHours).where(eq(vdmHours.dayId, dayId)).orderBy(asc(vdmHours.hour));
  return rows.map(toHourCell);
}

export async function getHoursForDays(dayIds: number[]): Promise<Map<number, HourCell[]>> {
  const result = new Map<number, HourCell[]>();
  if (dayIds.length === 0) return result;
  const d = await db();
  const rows = await d
    .select()
    .from(vdmHours)
    .where(inArray(vdmHours.dayId, dayIds))
    .orderBy(asc(vdmHours.hour));
  for (const row of rows) {
    const list = result.get(row.dayId) ?? [];
    list.push(toHourCell(row));
    result.set(row.dayId, list);
  }
  return result;
}

/** Soma o leste previsto de quinta a sábado que antecedem o domingo. */
export function periodLesteBeforeSunday(date: string, totalsByDate: Map<string, number>): number {
  if (!isSundayDate(date)) return 0;
  let sum = 0;
  for (let offset = 3; offset >= 1; offset -= 1) {
    const prev = addDays(date, -offset);
    sum += totalsByDate.get(prev) ?? 0;
  }
  return sum;
}

export async function listDaySummaries(): Promise<DaySummary[]> {
  const days = await listDays();
  const hoursByDay = await getHoursForDays(days.map(day => day.id));
  const lesteByDate = new Map<string, number>();
  for (const day of days) {
    const hours = hoursByDay.get(day.id) ?? [];
    lesteByDate.set(day.date, categoryTotals(hours).leste?.actual ?? 0);
  }
  return days.map(day => {
    const hours = hoursByDay.get(day.id) ?? [];
    const totals = categoryTotals(hours);
    const periodLeste = periodLesteBeforeSunday(day.date, lesteByDate);
    const serras = serraFlowFor(day.date, totals.leste?.actual ?? 0, day.fluxoPr410, day.fluxoPr412, periodLeste);
    return {
      day: { ...day, fluxoPr410: serras.fluxoPr410, fluxoPr412: serras.fluxoPr412 },
      totals,
      stats: dayStats(hours),
    };
  });
}

/** Aplica a regra das serras (2,7% e 1,5% do leste) no dia retornado. */
export async function withSerraRule(day: DayRecord, hours: HourCell[]): Promise<DayRecord> {
  const totals = categoryTotals(hours);
  let periodLeste = 0;
  if (isSundayDate(day.date)) {
    const prevDates = [addDays(day.date, -3), addDays(day.date, -2), addDays(day.date, -1)];
    const prevDays = await listDays();
    const byDate = new Map(prevDays.map(item => [item.date, item.id]));
    const ids = prevDates.map(date => byDate.get(date)).filter((id): id is number => typeof id === "number");
    const hoursByDay = await getHoursForDays(ids);
    const lesteByDate = new Map<string, number>();
    for (const [date, id] of byDate) {
      if (!ids.includes(id)) continue;
      const list = hoursByDay.get(id) ?? [];
      lesteByDate.set(date, categoryTotals(list).leste?.actual ?? 0);
    }
    periodLeste = periodLesteBeforeSunday(day.date, lesteByDate);
  }
  const serras = serraFlowFor(day.date, totals.leste?.actual ?? 0, day.fluxoPr410, day.fluxoPr412, periodLeste);
  return { ...day, fluxoPr410: serras.fluxoPr410, fluxoPr412: serras.fluxoPr412 };
}

export async function getUpdates(dayId: number, limit = 20): Promise<UpdateEntry[]> {
  const d = await db();
  const rows = await d
    .select()
    .from(vdmUpdates)
    .where(eq(vdmUpdates.dayId, dayId))
    .orderBy(desc(vdmUpdates.createdAt), desc(vdmUpdates.id))
    .limit(limit);
  return rows.map(row => ({
    id: row.id,
    hour: row.hour,
    category: row.category,
    field: row.field,
    value: row.value === null ? null : Number(row.value),
    previous: row.previous === null ? null : Number(row.previous),
    by: row.by,
    createdAt: row.createdAt,
  }));
}

async function log(
  dayId: number,
  entry: {
    hour?: number | null;
    category?: string | null;
    field: string;
    value?: number | null;
    previous?: number | null;
    by?: string | null;
  }
) {
  const d = await db();
  await d.insert(vdmUpdates).values({
    dayId,
    hour: entry.hour ?? null,
    category: entry.category ?? null,
    field: entry.field,
    value: entry.value ?? null,
    previous: entry.previous ?? null,
    by: entry.by?.slice(0, 80) ?? null,
  });
  await d.update(vdmDays).set({ updatedBy: entry.by?.slice(0, 80) ?? null, updatedAt: new Date() }).where(eq(vdmDays.id, dayId));
}

async function findHour(dayId: number, hour: number, category: string) {
  const d = await db();
  const rows = await d
    .select()
    .from(vdmHours)
    .where(and(eq(vdmHours.dayId, dayId), eq(vdmHours.hour, hour), eq(vdmHours.category, category)))
    .limit(1);
  return rows[0] ?? null;
}

export async function setHourValue(input: {
  date: string;
  hour: number;
  category: CategoryKey;
  forecast?: number | null;
  actual?: number | null;
  by?: string | null;
}): Promise<HourCell> {
  const day = await getDayByDate(input.date);
  if (!day) throw new Error("Dia não encontrado");
  const existing = await findHour(day.id, input.hour, input.category);
  const nextForecast = input.forecast === undefined || input.forecast === null ? Number(existing?.forecast ?? 0) : round3(input.forecast);
  const nextActual =
    input.actual === undefined ? (existing?.actual ?? null) : input.actual === null ? null : round3(input.actual);

  const d = await db();
  const values = {
    dayId: day.id,
    hour: input.hour,
    category: input.category,
    forecast: nextForecast,
    actual: nextActual,
    updatedBy: input.by?.slice(0, 80) ?? null,
  };
  const manualForecast = input.forecast !== undefined && input.forecast !== null;
  await d.insert(vdmHours).values(values).onDuplicateKeyUpdate({
    set: {
      forecast: nextForecast,
      actual: nextActual,
      updatedBy: values.updatedBy,
      updatedAt: new Date(),
      // edição manual da previsão deixa de ser célula ajustada pela chuva
      ...(manualForecast ? { rainAdjusted: 0, rainBaseForecast: null } : {}),
    },
  });

  if (input.forecast !== undefined && input.forecast !== null && round3(Number(existing?.forecast ?? 0)) !== nextForecast) {
    await log(day.id, {
      hour: input.hour,
      category: input.category,
      field: "forecast",
      value: nextForecast,
      previous: existing?.forecast ?? null,
      by: input.by,
    });
  }
  if (input.actual !== undefined && (existing?.actual ?? null) !== nextActual) {
    await log(day.id, {
      hour: input.hour,
      category: input.category,
      field: "actual",
      value: nextActual,
      previous: existing?.actual ?? null,
      by: input.by,
    });
  }

  return {
    hour: input.hour,
    category: input.category,
    forecast: nextForecast,
    actual: nextActual,
    updatedBy: input.by ?? null,
    updatedAt: new Date(),
  };
}

/** Set the total VDM of one hour, splitting proportionally between Leste and Oeste. */
export async function setHourTotal(input: {
  date: string;
  hour: number;
  actual: number | null;
  by?: string | null;
}): Promise<void> {
  const day = await getDayByDate(input.date);
  if (!day) throw new Error("Dia não encontrado");
  if (input.actual === null) {
    await setHourValue({ date: input.date, hour: input.hour, category: "leste", actual: null, by: input.by });
    await setHourValue({ date: input.date, hour: input.hour, category: "oeste", actual: null, by: input.by });
    return;
  }
  const leste = await findHour(day.id, input.hour, "leste");
  const oeste = await findHour(day.id, input.hour, "oeste");
  const lf = Number(leste?.forecast ?? 0);
  const of = Number(oeste?.forecast ?? 0);
  const sum = lf + of;
  const lesteShare = sum > 0 ? lf / sum : 0.5;
  const lesteValue = round3(input.actual * lesteShare);
  const oesteValue = round3(input.actual - lesteValue);
  await setHourValue({ date: input.date, hour: input.hour, category: "leste", actual: lesteValue, by: input.by });
  await setHourValue({ date: input.date, hour: input.hour, category: "oeste", actual: oesteValue, by: input.by });
}

/** Change a day category total, rescaling its 24 hourly forecasts proportionally. */
export async function setDayCategoryForecast(input: {
  date: string;
  category: CategoryKey;
  total: number;
  by?: string | null;
}): Promise<void> {
  const day = await getDayByDate(input.date);
  if (!day) throw new Error("Dia não encontrado");
  const d = await db();
  const rows = await d
    .select()
    .from(vdmHours)
    .where(and(eq(vdmHours.dayId, day.id), eq(vdmHours.category, input.category)))
    .orderBy(asc(vdmHours.hour));

  const oldTotal = rows.reduce((sum, row) => sum + Number(row.forecast ?? 0), 0);
  const target = Math.max(0, input.total);
  const factor = oldTotal > 0 ? target / oldTotal : 0;
  const flat = target / 24;

  for (const row of rows) {
    const next = round3(oldTotal > 0 ? Number(row.forecast ?? 0) * factor : flat);
    await d.update(vdmHours).set({ forecast: next, updatedAt: new Date() }).where(eq(vdmHours.id, row.id));
  }

  await log(day.id, {
    hour: null,
    category: input.category,
    field: "forecast-dia",
    value: target,
    previous: oldTotal,
    by: input.by,
  });
}

export async function setIndicators(input: {
  date: string;
  values: Partial<Record<
    "descidaLitoral" | "subidaCuritiba" | "fluxoPr410" | "fluxoPr412" | "remanescente" | "retornoDom",
    number | null
  >>;
  by?: string | null;
}): Promise<void> {
  const day = await getDayByDate(input.date);
  if (!day) throw new Error("Dia não encontrado");
  const d = await db();
  const patch: Record<string, unknown> = {
    updatedBy: input.by?.slice(0, 80) ?? null,
    updatedAt: new Date(),
  };
  for (const key of ["descidaLitoral", "subidaCuritiba", "fluxoPr410", "fluxoPr412", "remanescente", "retornoDom"] as const) {
    if (key in input.values) patch[key] = input.values[key] ?? null;
  }
  await d
    .update(vdmDays)
    .set(patch)
    .where(eq(vdmDays.id, day.id));
}

export async function setReference(input: {
  date: string;
  refRemanescente?: number | null;
  refRetornoDom?: number | null;
  by?: string | null;
}): Promise<void> {
  const day = await getDayByDate(input.date);
  if (!day) throw new Error("Dia não encontrado");
  const patch: Record<string, unknown> = {
    updatedBy: input.by?.slice(0, 80) ?? null,
    updatedAt: new Date(),
  };
  if ("refRemanescente" in input) patch.refRemanescente = input.refRemanescente ?? null;
  if ("refRetornoDom" in input) patch.refRetornoDom = input.refRetornoDom ?? null;
  const d = await db();
  await d.update(vdmDays).set(patch).where(eq(vdmDays.id, day.id));
}

export async function updateDayNote(input: { date: string; note: string | null; by?: string | null }) {
  const day = await getDayByDate(input.date);
  if (!day) throw new Error("Dia não encontrado");
  const d = await db();
  await d
    .update(vdmDays)
    .set({ note: input.note, updatedBy: input.by?.slice(0, 80) ?? null, updatedAt: new Date() })
    .where(eq(vdmDays.id, day.id));
}

interface Profile {
  shares: number[];
  totals: Record<CategoryKey, number>;
}

async function buildProfile(referenceDate?: string | null): Promise<Profile> {
  const days = await listDays();
  const hoursByDay = await getHoursForDays(days.map(day => day.id));
  const sharesSum = Array.from({ length: 24 }, () => 0);
  const totals: Record<CategoryKey, number> = { leste: 0, oeste: 0, manual: 0, avi: 0, atm: 0 };
  let weight = 0;

  for (const day of days) {
    if (referenceDate && day.date === referenceDate) continue;
    const hours = hoursByDay.get(day.id) ?? [];
    if (!hours.length) continue;
    const totalsCat = categoryTotals(hours);
    const totalDay = totalsCat.leste.forecast + totalsCat.oeste.forecast;
    if (totalDay <= 0) continue;
    for (let hour = 0; hour < 24; hour++) {
      const l = hours.find(h => h.hour === hour && h.category === "leste")?.forecast ?? 0;
      const o = hours.find(h => h.hour === hour && h.category === "oeste")?.forecast ?? 0;
      sharesSum[hour] += (l + o) / totalDay;
    }
    for (const key of CATEGORY_KEYS) totals[key] += totalsCat[key].forecast;
    weight += 1;
  }

  if (weight === 0) {
    // Fallback curve when there is no data at all.
    const curve = [2, 1.5, 1.2, 1, 1.2, 2.4, 5, 8, 10, 11, 11.5, 11.8, 11.2, 10.8, 10.4, 10.2, 10.6, 11.4, 11.8, 11.2, 9.6, 7.4, 4.6, 2.8];
    const sum = curve.reduce((a, b) => a + b, 0);
    return {
      shares: curve.map(v => v / sum),
      totals: { leste: 24000, oeste: 12000, manual: 12000, avi: 19000, atm: 3000 },
    };
  }

  const shares = sharesSum.map(v => v / weight);
  const shareTotal = shares.reduce((a, b) => a + b, 0);
  for (const key of CATEGORY_KEYS) totals[key] = totals[key] / weight;
  return { shares: shares.map(v => v / shareTotal), totals };
}

export async function createDay(input: {
  date: string;
  baseDate?: string | null;
  total?: number | null;
  by?: string | null;
}): Promise<DayRecord> {
  const existing = await getDayByDate(input.date);
  if (existing) throw new Error("Já existe previsão para esta data");
  const d = await db();

  let shares: number[];
  let totals: Record<CategoryKey, number>;

  if (input.baseDate) {
    const base = await getDayByDate(input.baseDate);
    if (!base) throw new Error("Dia base não encontrado");
    const baseHours = await getHours(base.id);
    const totalsCat = categoryTotals(baseHours);
    const totalDay = totalsCat.leste.forecast + totalsCat.oeste.forecast;
    shares = Array.from({ length: 24 }, (_, hour) => {
      const l = baseHours.find(h => h.hour === hour && h.category === "leste")?.forecast ?? 0;
      const o = baseHours.find(h => h.hour === hour && h.category === "oeste")?.forecast ?? 0;
      return totalDay > 0 ? (l + o) / totalDay : 0;
    });
    totals = {
      leste: totalsCat.leste.forecast,
      oeste: totalsCat.oeste.forecast,
      manual: totalsCat.manual.forecast,
      avi: totalsCat.avi.forecast,
      atm: totalsCat.atm.forecast,
    };
  } else {
    const profile = await buildProfile(input.date);
    shares = profile.shares;
    totals = profile.totals;
  }

  if (input.total && input.total > 0) {
    const baseTotal = totals.leste + totals.oeste;
    if (baseTotal > 0) {
      const factor = input.total / baseTotal;
      totals = {
        leste: totals.leste * factor,
        oeste: totals.oeste * factor,
        manual: totals.manual * factor,
        avi: totals.avi,
        atm: totals.atm,
      };
    } else {
      totals.leste = input.total * 0.65;
      totals.oeste = input.total * 0.35;
    }
  }

  const inserted = await d.insert(vdmDays).values({
    date: input.date,
    weekday: weekdayOf(input.date),
    note: "Dia criado no painel",
    createdBy: input.by?.slice(0, 80) ?? null,
    updatedBy: input.by?.slice(0, 80) ?? null,
  });
  const dayId = Number(inserted[0].insertId);

  const rows: Array<typeof vdmHours.$inferInsert> = [];
  for (let hour = 0; hour < 24; hour++) {
    const totalHour = (totals.leste + totals.oeste) * (shares[hour] ?? 0);
    const oesteHour = totals.oeste * (shares[hour] ?? 0);
    const lesteHour = totalHour - oesteHour;
    rows.push({ dayId, hour, category: "leste", forecast: round3(lesteHour) });
    rows.push({ dayId, hour, category: "oeste", forecast: round3(oesteHour) });
    rows.push({ dayId, hour, category: "manual", forecast: round3(totals.manual * (shares[hour] ?? 0)) });
    rows.push({ dayId, hour, category: "avi", forecast: round3(totals.avi * (shares[hour] ?? 0)) });
    rows.push({ dayId, hour, category: "atm", forecast: round3(totals.atm * (shares[hour] ?? 0)) });
  }
  await d.insert(vdmHours).values(rows);
  await log(dayId, { field: "dia-criado", by: input.by });

  // Rain forecast: the new day already enters with the 34% drop.
  const weather = await getWeather(input.date).catch(() => null);
  const drop = vdmDropOutlook(weather);
  if (drop.kind) {
    try {
      await applyRainAdjustment({ date: input.date, pct: drop.pct, by: input.by });
    } catch (error) {
      console.warn("[vdm] ajuste de chuva não aplicado:", (error as Error).message);
    }
  }

  const created = await getDayById(dayId);
  if (!created) throw new Error("Falha ao criar o dia");
  return created;
}

export async function deleteDay(date: string): Promise<void> {
  const day = await getDayByDate(date);
  if (!day) throw new Error("Dia não encontrado");
  const d = await db();
  await d.delete(vdmUpdates).where(eq(vdmUpdates.dayId, day.id));
  await d.delete(vdmHours).where(eq(vdmHours.dayId, day.id));
  await d.delete(vdmDays).where(eq(vdmDays.id, day.id));
}

/** Redistribute the remaining forecast over the hours without actual values. */
export async function redistributeRemaining(input: { date: string; fromHour: number; by?: string | null }) {
  const day = await getDayByDate(input.date);
  if (!day) throw new Error("Dia não encontrado");
  const hours = await getHours(day.id);
  const totals = categoryTotals(hours);
  const forecastTotal = totals.leste.forecast + totals.oeste.forecast;
  const actualTotal = totals.leste.actual + totals.oeste.actual;
  const isOpen = (hour: number) => {
    const l = hours.find(h => h.hour === hour && h.category === "leste");
    const o = hours.find(h => h.hour === hour && h.category === "oeste");
    return (l?.actual ?? null) === null && (o?.actual ?? null) === null;
  };
  const forecastOfHour = (hour: number) => {
    const l = hours.find(h => h.hour === hour && h.category === "leste")?.forecast ?? 0;
    const o = hours.find(h => h.hour === hour && h.category === "oeste")?.forecast ?? 0;
    return l + o;
  };

  const openHours = Array.from({ length: 24 - input.fromHour }, (_, index) => input.fromHour + index).filter(isOpen);
  if (!openHours.length) return;

  // Open hours before the start keep their forecast, so they are discounted from the remaining value.
  let forecastBeforeWindow = 0;
  for (let hour = 0; hour < input.fromHour; hour++) {
    if (isOpen(hour)) forecastBeforeWindow += forecastOfHour(hour);
  }
  const remaining = Math.max(0, forecastTotal - actualTotal - forecastBeforeWindow);

  const d = await db();
  const current = openHours.map(hour => {
    const l = hours.find(h => h.hour === hour && h.category === "leste")?.forecast ?? 0;
    const o = hours.find(h => h.hour === hour && h.category === "oeste")?.forecast ?? 0;
    return { hour, l, o, sum: l + o };
  });
  const currentSum = current.reduce((sum, item) => sum + item.sum, 0);
  const factor = currentSum > 0 ? remaining / currentSum : 0;

  for (const item of current) {
    const nextL = round3(currentSum > 0 ? item.l * factor : remaining / openHours.length / 2);
    const nextO = round3(currentSum > 0 ? item.o * factor : remaining / openHours.length / 2);
    await d
      .update(vdmHours)
      .set({ forecast: nextL, updatedAt: new Date() })
      .where(and(eq(vdmHours.dayId, day.id), eq(vdmHours.hour, item.hour), eq(vdmHours.category, "leste")));
    await d
      .update(vdmHours)
      .set({ forecast: nextO, updatedAt: new Date() })
      .where(and(eq(vdmHours.dayId, day.id), eq(vdmHours.hour, item.hour), eq(vdmHours.category, "oeste")));
  }
  await log(day.id, { hour: input.fromHour, field: "redistribuir", value: remaining, by: input.by });
}

export async function countDays(): Promise<number> {
  const d = await db();
  const rows = await d.select({ total: sql<number>`count(*)` }).from(vdmDays);
  return Number(rows[0]?.total ?? 0);
}

async function scaleRainHours(
  dayId: number,
  factor: number,
  mode: "apply" | "remove"
): Promise<number> {
  const d = await db();
  const hours = await d.select().from(vdmHours).where(eq(vdmHours.dayId, dayId));
  const launched = new Set(
    hours
      .filter(h => (h.category === "leste" || h.category === "oeste") && h.actual !== null)
      .map(h => h.hour)
  );
  let changed = 0;
  for (const row of hours) {
    if (mode === "apply" && launched.has(row.hour)) continue;
    if (mode === "remove" && row.rainAdjusted !== 1) continue;
    const current = Number(row.forecast ?? 0);
    if (mode === "apply") {
      const next = round3(current * factor);
      await d
        .update(vdmHours)
        .set({ forecast: next, rainBaseForecast: current, rainAdjusted: 1, updatedAt: new Date() })
        .where(eq(vdmHours.id, row.id));
    } else {
      // Restaura o valor original guardado, sem arrasto de arredondamento.
      const base = row.rainBaseForecast === null || row.rainBaseForecast === undefined
        ? round3(current / factor)
        : Number(row.rainBaseForecast);
      await d
        .update(vdmHours)
        .set({ forecast: base, rainBaseForecast: null, rainAdjusted: 0, updatedAt: new Date() })
        .where(eq(vdmHours.id, row.id));
    }
    changed += 1;
  }
  return changed;
}

/** Aplica o ajuste de clima (chuva negativa, sol positiva) nas horas ainda não lançadas. */
export async function applyRainAdjustment(input: {
  date: string;
  pct?: number;
  by?: string | null;
}): Promise<{ applied: boolean; pct: number; cells: number }> {
  const day = await getDayByDate(input.date);
  if (!day) throw new Error("Dia não encontrado");
  if ((day.rainAdjustPct ?? 0) !== 0) return { applied: false, pct: day.rainAdjustPct, cells: 0 };
  const pct = Math.min(90, Math.max(-20, input.pct ?? RAIN_DROP_PCT));
  const before = await getHours(day.id);
  const baseTotal = round3(
    before.filter(h => h.category === "leste" || h.category === "oeste").reduce((sum, h) => sum + h.forecast, 0)
  );
  const cells = await scaleRainHours(day.id, 1 - pct / 100, "apply");
  if (cells === 0) throw new Error("Todas as horas já foram lançadas; não há previsão para ajustar");
  const d = await db();
  await d
    .update(vdmDays)
    .set({ rainAdjustPct: pct, rainBaseTotal: baseTotal, updatedBy: input.by?.slice(0, 80) ?? null, updatedAt: new Date() })
    .where(eq(vdmDays.id, day.id));
  await log(day.id, { field: "chuva", value: pct, by: input.by });
  return { applied: true, pct, cells };
}

/** Undo the rain adjustment on the hours not launched yet. */
export async function removeRainAdjustment(input: { date: string; by?: string | null }): Promise<{ pct: number }> {
  const day = await getDayByDate(input.date);
  if (!day) throw new Error("Dia não encontrado");
  const pct = day.rainAdjustPct ?? 0;
  if (pct === 0) return { pct: 0 };
  await scaleRainHours(day.id, 1 / (1 - pct / 100), "remove");
  const d = await db();
  await d
    .update(vdmDays)
    .set({ rainAdjustPct: 0, rainBaseTotal: null, updatedBy: input.by?.slice(0, 80) ?? null, updatedAt: new Date() })
    .where(eq(vdmDays.id, day.id));
  await log(day.id, { field: "chuva-removida", value: 0, previous: pct, by: input.by });
  return { pct };
}

/**
 * Soma o VDM oeste realizado de um período (quinta a domingo, por exemplo).
 * O último dia conta apenas até a hora informada (meio dia, por padrão).
 */
export async function sumOesteActualPeriod(input: {
  dates: string[];
  lastDate: string;
  lastHour?: number;
}): Promise<{ dates: string[]; actual: number; hoursWithActual: number }> {
  const d = await getDb();
  if (!d) return { dates: input.dates, actual: 0, hoursWithActual: 0 };
  const days = await d.select().from(vdmDays).where(inArray(vdmDays.date, input.dates));
  const byDate = new Map(days.map(day => [day.date, day.id]));
  const ids = days.map(day => day.id);
  if (!ids.length) return { dates: input.dates, actual: 0, hoursWithActual: 0 };
  const rows = await d
    .select()
    .from(vdmHours)
    .where(and(inArray(vdmHours.dayId, ids), eq(vdmHours.category, "oeste")));
  const lastHour = input.lastHour ?? 12;
  let actual = 0;
  let hoursWithActual = 0;
  for (const [date, id] of byDate) {
    const isLast = date === input.lastDate;
    for (const row of rows) {
      if (row.dayId !== id) continue;
      if (isLast && row.hour > lastHour) continue;
      if (row.actual !== null && row.actual !== undefined) {
        actual += Number(row.actual);
        hoursWithActual += 1;
      }
    }
  }
  return { dates: input.dates, actual: Math.round(actual * 100) / 100, hoursWithActual };
}

/**
 * Remanescente acumulado do período (regra da planilha).
 * quinta: leste - oeste; sexta: (leste - oeste) + quinta; sábado: + sexta;
 * domingo: (leste - oeste até 13h) + sábado.
 * Em cada hora usa o realizado quando já lançado, senão o previsto
 * (que já carrega o desconto de chuva aplicado no dia).
 */
export async function periodRemaining(input: { dates: string[]; lastHour?: number }): Promise<{
  rows: {
    date: string;
    leste: number;
    oeste: number;
    oesteForecast: number;
    oesteActual: number;
    lesteForecast: number;
    lesteActual: number;
    dayBalance: number;
    remaining: number;
    rainPct: number;
    pending: number;
  }[];
}> {
  const d = await getDb();
  if (!d) return { rows: [] };
  const dates = [...input.dates].sort();
  const days = await d.select().from(vdmDays).where(inArray(vdmDays.date, dates));
  const byDate = new Map(days.map(day => [day.date, day]));
  const ids = days.map(day => day.id);
  if (!ids.length) return { rows: [] };
  const hours = await d.select().from(vdmHours).where(inArray(vdmHours.dayId, ids));
  const cutoffLast = input.lastHour ?? 13;
  let acc = 0;
  const rows: {
    date: string;
    leste: number;
    oeste: number;
    oesteForecast: number;
    oesteActual: number;
    lesteForecast: number;
    lesteActual: number;
    dayBalance: number;
    remaining: number;
    rainPct: number;
    pending: number;
  }[] = [];
  for (let index = 0; index < dates.length; index += 1) {
    const date = dates[index];
    const day = byDate.get(date);
    if (!day) continue;
    const isLast = index === dates.length - 1;
    const cutoff = isLast ? cutoffLast : 23;
    let leste = 0;
    let oeste = 0;
    let pending = 0;
    let oesteForecast = 0;
    let oesteActual = 0;
    let lesteForecast = 0;
    let lesteActual = 0;
    for (const row of hours) {
      if (row.dayId !== day.id || row.hour > cutoff) continue;
      if (row.category !== "leste" && row.category !== "oeste") continue;
      const launched = row.actual !== null && row.actual !== undefined;
      if (row.category === "oeste") {
        oesteForecast += Number(row.forecast ?? 0);
        if (launched) oesteActual += Number(row.actual);
      } else {
        lesteForecast += Number(row.forecast ?? 0);
        if (launched) lesteActual += Number(row.actual);
      }
      if (!launched && row.category === "oeste") pending += Number(row.forecast ?? 0);
      const value = launched ? Number(row.actual) : Number(row.forecast ?? 0);
      if (row.category === "leste") leste += value;
      else oeste += value;
    }
    const dayBalance = Math.round((leste - oeste) * 100) / 100;
    acc = Math.round((acc + dayBalance) * 100) / 100;
    rows.push({
      date,
      leste: Math.round(leste * 100) / 100,
      oeste: Math.round(oeste * 100) / 100,
      oesteForecast: Math.round(oesteForecast * 100) / 100,
      oesteActual: Math.round(oesteActual * 100) / 100,
      lesteForecast: Math.round(lesteForecast * 100) / 100,
      lesteActual: Math.round(lesteActual * 100) / 100,
      dayBalance,
      remaining: acc,
      rainPct: Number(day.rainAdjustPct ?? 0),
      pending: Math.round(pending * 100) / 100,
    });
  }
  return { rows };
}
