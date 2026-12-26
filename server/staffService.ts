import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { staffDays, type StaffDay } from "../drizzle/schema";
import type { ExtraSlot, StaffRecord } from "../shared/staff";

async function db() {
  const instance = await getDb();
  if (!instance) throw new Error("Banco de dados indisponível");
  return instance;
}

function toSlot(item: unknown): ExtraSlot | null {
  if (item && typeof item === "object") {
    const record = item as { name?: unknown; shift?: unknown; attended?: unknown };
    const name = String(record.name ?? "").trim();
    if (!name) return null;
    const slot: ExtraSlot = { name, shift: record.shift === "intermediario" ? "intermediario" : "normal" };
    if (typeof record.attended === "boolean") slot.attended = record.attended;
    return slot;
  }
  const name = String(item ?? "").trim();
  return name ? { name, shift: "normal" } : null;
}

function parseNames(value: string | null): ExtraSlot[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.map(toSlot).filter(Boolean).slice(0, 4) as ExtraSlot[];
    }
  } catch {
    // legado em texto simples
  }
  return value
    .split(/[;,\n]/)
    .map(item => toSlot(item))
    .filter(Boolean)
    .slice(0, 4) as ExtraSlot[];
}

function toRecord(row: StaffDay): StaffRecord {
  return {
    date: row.date,
    dayShift: row.dayShift ?? 0,
    nightShift: row.nightShift ?? 0,
    overtimeHours: Number(row.overtimeHours ?? 0),
    absences: row.absences ?? 0,
    extraDay: parseNames(row.extraDay),
    extraNight: parseNames(row.extraNight),
    note: row.note ?? null,
    updatedBy: row.updatedBy ?? null,
    updatedAt: row.updatedAt ?? null,
  };
}

export async function getStaff(date: string): Promise<StaffRecord | null> {
  const d = await db();
  const rows = await d.select().from(staffDays).where(eq(staffDays.date, date)).limit(1);
  return rows.length ? toRecord(rows[0]) : null;
}

export async function listStaff(limit = 60): Promise<StaffRecord[]> {
  const d = await db();
  const rows = await d.select().from(staffDays).orderBy(desc(staffDays.date)).limit(limit);
  return rows.map(toRecord);
}

export async function upsertStaff(input: {
  date: string;
  dayShift?: number;
  nightShift?: number;
  overtimeHours?: number;
  absences?: number;
  extraDay?: ExtraSlot[];
  extraNight?: ExtraSlot[];
  note?: string | null;
  by?: string | null;
}): Promise<StaffRecord> {
  const existing = await getStaff(input.date);
  const values = {
    date: input.date,
    dayShift: input.dayShift ?? existing?.dayShift ?? 0,
    nightShift: input.nightShift ?? existing?.nightShift ?? 0,
    overtimeHours: input.overtimeHours ?? existing?.overtimeHours ?? 0,
    absences: input.absences ?? existing?.absences ?? 0,
    extraDay: JSON.stringify(input.extraDay ?? existing?.extraDay ?? []),
    extraNight: JSON.stringify(input.extraNight ?? existing?.extraNight ?? []),
    note: input.note === undefined ? (existing?.note ?? null) : input.note,
    updatedBy: input.by?.slice(0, 80) ?? existing?.updatedBy ?? null,
  };
  const d = await db();
  await d.insert(staffDays).values(values).onDuplicateKeyUpdate({
    set: {
      dayShift: values.dayShift,
      nightShift: values.nightShift,
      overtimeHours: values.overtimeHours,
      absences: values.absences,
      extraDay: values.extraDay,
      extraNight: values.extraNight,
      note: values.note,
      updatedBy: values.updatedBy,
      updatedAt: new Date(),
    },
  });
  const saved = await getStaff(input.date);
  if (!saved) throw new Error("Falha ao salvar o quadro de funcionários");
  return saved;
}

export async function staffRange(fromDate: string, toDate: string): Promise<StaffRecord[]> {
  const d = await db();
  const rows = await d.select().from(staffDays).orderBy(asc(staffDays.date));
  return rows.map(toRecord).filter(row => row.date >= fromDate && row.date <= toDate);
}
