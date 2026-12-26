import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { getWeather } from "./weather";
import { vdmDropOutlook } from "../shared/weather";
import {
  applyRainAdjustment,
  createDay,
  deleteDay,
  sumOesteActualPeriod,
  periodRemaining,
  getDayByDate,
  getHours,
  getUpdates,
  listDaySummaries,
  listDays,
  removeRainAdjustment,
  redistributeRemaining,
  setDayCategoryForecast,
  setHourTotal,
  setHourValue,
  setIndicators,
  setReference,
  updateDayNote,
  withSerraRule,
} from "./vdmService";
import { CATEGORY_KEYS, categoryTotals, dayStats, todayISO } from "../shared/vdm";
import { getStaff, listStaff, upsertStaff } from "./staffService";
import { getSimeparStatus } from "./simepar";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");
const categorySchema = z.enum(CATEGORY_KEYS);
const valueSchema = z.number().finite().min(0).max(10_000_000);

async function requireDay(date: string) {
  const day = await getDayByDate(date);
  if (!day) throw new TRPCError({ code: "NOT_FOUND", message: "Dia não encontrado" });
  return day;
}

const extraSlotSchema = z.object({
  name: z.string().max(60),
  shift: z.enum(["normal", "intermediario"]),
  attended: z.boolean().optional(),
});

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  vdm: router({
    list: publicProcedure.query(async () => {
      const [summaries, days] = await Promise.all([listDaySummaries(), listDays()]);
      return {
        days: summaries,
        dates: days.map(day => day.date),
        today: todayISO(),
      };
    }),

    get: publicProcedure.input(z.object({ date: dateSchema })).query(async ({ input }) => {
      const day = await getDayByDate(input.date);
      if (!day) return null;
      const [hours, updates, weather] = await Promise.all([
        getHours(day.id),
        getUpdates(day.id, 25),
        getWeather(input.date),
      ]);
      return {
        day: await withSerraRule(day, hours),
        hours,
        updates,
        weather,
        totals: categoryTotals(hours),
        stats: dayStats(hours),
      };
    }),

    simepar: publicProcedure.query(async () => getSimeparStatus()),

    weather: publicProcedure.input(z.object({ date: dateSchema, refresh: z.boolean().optional() })).query(async ({ input }) => {
      return getWeather(input.date, Boolean(input.refresh));
    }),

    /** Clima dia a dia da alta temporada: chuva prevista por data (Open-Meteo). */
    weatherSeason: publicProcedure.input(z.object({ dates: z.array(dateSchema).max(31) })).query(async ({ input }) => {
      const results = await Promise.all(
        input.dates.map(async date => {
          const weather = await getWeather(date);
          return { date, outlook: vdmDropOutlook(weather), ready: Boolean(weather) };
        })
      );
      return results;
    }),

    setHour: publicProcedure
      .input(
        z.object({
          date: dateSchema,
          hour: z.number().int().min(0).max(23),
          category: categorySchema,
          forecast: valueSchema.nullable().optional(),
          actual: valueSchema.nullable().optional(),
          by: z.string().max(80).nullable().optional(),
        })
      )
      .mutation(async ({ input }) => {
        await requireDay(input.date);
        return setHourValue(input);
      }),

    setHourTotal: publicProcedure
      .input(
        z.object({
          date: dateSchema,
          hour: z.number().int().min(0).max(23),
          actual: valueSchema.nullable(),
          by: z.string().max(80).nullable().optional(),
        })
      )
      .mutation(async ({ input }) => {
        await requireDay(input.date);
        await setHourTotal(input);
        return { success: true };
      }),

    setDayCategory: publicProcedure
      .input(
        z.object({
          date: dateSchema,
          category: categorySchema,
          total: valueSchema,
          by: z.string().max(80).nullable().optional(),
        })
      )
      .mutation(async ({ input }) => {
        await requireDay(input.date);
        await setDayCategoryForecast(input);
        return { success: true };
      }),

    setReference: publicProcedure
      .input(
        z.object({
          date: dateSchema,
          refRemanescente: valueSchema.nullable().optional(),
          refRetornoDom: valueSchema.nullable().optional(),
          by: z.string().max(80).nullable().optional(),
        })
      )
      .mutation(async ({ input }) => {
        await requireDay(input.date);
        await setReference(input);
        return { success: true };
      }),

    setIndicators: publicProcedure
      .input(
        z.object({
          date: dateSchema,
          values: z.object({
            descidaLitoral: valueSchema.nullable().optional(),
            subidaCuritiba: valueSchema.nullable().optional(),
            fluxoPr410: valueSchema.nullable().optional(),
            fluxoPr412: valueSchema.nullable().optional(),
            remanescente: valueSchema.nullable().optional(),
            retornoDom: valueSchema.nullable().optional(),
          }),
          by: z.string().max(80).nullable().optional(),
        })
      )
      .mutation(async ({ input }) => {
        await requireDay(input.date);
        await setIndicators(input);
        return { success: true };
      }),

    updateNote: publicProcedure
      .input(z.object({ date: dateSchema, note: z.string().max(500).nullable() }))
      .mutation(async ({ input }) => {
        await requireDay(input.date);
        await updateDayNote(input);
        return { success: true };
      }),

    createDay: publicProcedure
      .input(
        z.object({
          date: dateSchema,
          baseDate: dateSchema.nullable().optional(),
          total: valueSchema.nullable().optional(),
          by: z.string().max(80).nullable().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const existing = await getDayByDate(input.date);
        if (existing) throw new TRPCError({ code: "CONFLICT", message: "Já existe previsão para esta data" });
        return createDay(input);
      }),

    sumOesteActual: publicProcedure
      .input(
        z.object({
          dates: z.array(dateSchema).min(1),
          lastDate: dateSchema,
          lastHour: z.number().int().min(0).max(23).optional(),
        })
      )
      .query(async ({ input }) => sumOesteActualPeriod(input)),

    periodRemaining: publicProcedure
      .input(z.object({ dates: z.array(dateSchema).min(1), lastHour: z.number().int().min(0).max(23).optional() }))
      .query(async ({ input }) => periodRemaining(input)),

    deleteDay: publicProcedure.input(z.object({ date: dateSchema })).mutation(async ({ input }) => {
      await requireDay(input.date);
      await deleteDay(input.date);
      return { success: true };
    }),

    redistribute: publicProcedure
      .input(
        z.object({
          date: dateSchema,
          fromHour: z.number().int().min(0).max(23),
          by: z.string().max(80).nullable().optional(),
        })
      )
      .mutation(async ({ input }) => {
        await requireDay(input.date);
        await redistributeRemaining(input);
        return { success: true };
      }),

    applyRain: publicProcedure
      .input(
        z.object({
          date: dateSchema,
          pct: z.number().min(-20).max(90).optional(),
          by: z.string().max(80).nullable().optional(),
        })
      )
      .mutation(async ({ input }) => {
        await requireDay(input.date);
        return applyRainAdjustment(input);
      }),

    removeRain: publicProcedure
      .input(z.object({ date: dateSchema, by: z.string().max(80).nullable().optional() }))
      .mutation(async ({ input }) => {
        await requireDay(input.date);
        return removeRainAdjustment(input);
      }),
  }),

  staff: router({
    get: publicProcedure.input(z.object({ date: dateSchema })).query(async ({ input }) => {
      return getStaff(input.date);
    }),

    list: publicProcedure
      .input(z.object({ limit: z.number().int().min(1).max(365).optional() }).optional())
      .query(async ({ input }) => {
        return listStaff(input?.limit ?? 60);
      }),

    upsert: publicProcedure
      .input(
        z.object({
          date: dateSchema,
          dayShift: z.number().int().min(0).max(5000).optional(),
          nightShift: z.number().int().min(0).max(5000).optional(),
          overtimeHours: z.number().min(0).max(100000).optional(),
          absences: z.number().int().min(0).max(5000).optional(),
          extraDay: z.array(extraSlotSchema).max(5).optional(),
          extraNight: z.array(extraSlotSchema).max(5).optional(),
          note: z.string().max(500).nullable().optional(),
          by: z.string().max(80).nullable().optional(),
        })
      )
      .mutation(async ({ input }) => {
        return upsertStaff(input);
      }),
  }),
});

export type AppRouter = typeof appRouter;
