import { double, index, int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * The VDM panel is public, but the starter keeps this table for optional future login.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/** One forecast day (date in America/Sao_Paulo). */
export const vdmDays = mysqlTable(
  "vdm_days",
  {
    id: int("id").autoincrement().primaryKey(),
    date: varchar("date", { length: 10 }).notNull(),
    weekday: varchar("weekday", { length: 20 }).notNull(),
    /** Reference day from 2025 (total and category totals). */
    refTotal: double("refTotal"),
    refLeste: double("refLeste"),
    refOeste: double("refOeste"),
    refManual: double("refManual"),
    refAvi: double("refAvi"),
    refAtm: double("refAtm"),
    /** 24 hourly values of the 2025 reference day, JSON array. */
    refHourly: text("refHourly"),
    refRemanescente: double("refRemanescente"),
    refRetornoDom: double("refRetornoDom"),
    descidaLitoral: double("descidaLitoral"),
    subidaCuritiba: double("subidaCuritiba"),
    fluxoPr410: double("fluxoPr410"),
    fluxoPr412: double("fluxoPr412"),
    remanescente: double("remanescente"),
    retornoDom: double("retornoDom"),
    rainAdjustPct: double("rainAdjustPct").notNull().default(0),
    rainBaseTotal: double("rainBaseTotal"),
    note: text("note"),
    createdBy: varchar("createdBy", { length: 80 }),
    updatedBy: varchar("updatedBy", { length: 80 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [uniqueIndex("vdm_days_date_uq").on(table.date)]
);

/** Forecast and actual value for one hour of one category. */
export const vdmHours = mysqlTable(
  "vdm_hours",
  {
    id: int("id").autoincrement().primaryKey(),
    dayId: int("dayId").notNull(),
    hour: int("hour").notNull(),
    category: varchar("category", { length: 10 }).notNull(),
    forecast: double("forecast").notNull().default(0),
    actual: double("actual"),
    rainAdjusted: int("rainAdjusted").notNull().default(0),
    rainBaseForecast: double("rainBaseForecast"),
    updatedBy: varchar("updatedBy", { length: 80 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("vdm_hours_day_hour_cat_uq").on(table.dayId, table.hour, table.category),
    index("vdm_hours_day_idx").on(table.dayId),
  ]
);

/** Audit feed of hourly updates. */
export const vdmUpdates = mysqlTable(
  "vdm_updates",
  {
    id: int("id").autoincrement().primaryKey(),
    dayId: int("dayId").notNull(),
    hour: int("hour"),
    category: varchar("category", { length: 10 }),
    field: varchar("field", { length: 20 }).notNull(),
    value: double("value"),
    previous: double("previous"),
    by: varchar("by", { length: 80 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("vdm_updates_day_idx").on(table.dayId)]
);

export type VdmDay = typeof vdmDays.$inferSelect;
export type VdmHour = typeof vdmHours.$inferSelect;
export type VdmUpdate = typeof vdmUpdates.$inferSelect;

/** Daily staffing board: day/night headcount, overtime hours and absences. */
export const staffDays = mysqlTable(
  "staff_days",
  {
    id: int("id").autoincrement().primaryKey(),
    date: varchar("date", { length: 10 }).notNull(),
    dayShift: int("dayShift").notNull().default(0),
    nightShift: int("nightShift").notNull().default(0),
    overtimeHours: double("overtimeHours").notNull().default(0),
    absences: int("absences").notNull().default(0),
    extraDay: text("extraDay"),
    extraNight: text("extraNight"),
    note: text("note"),
    updatedBy: varchar("updatedBy", { length: 80 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [uniqueIndex("staff_days_date_uq").on(table.date)]
);

export type StaffDay = typeof staffDays.$inferSelect;
export type InsertStaffDay = typeof staffDays.$inferInsert;
