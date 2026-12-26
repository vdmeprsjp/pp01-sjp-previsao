import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { TIMEZONE } from "../shared/vdm";
import { WEATHER_CITIES, type CityWeather, type WeatherResponse } from "../shared/weather";

interface CacheEntry {
  expires: number;
  data: WeatherResponse;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, CacheEntry>();
const lastGood = new Map<string, WeatherResponse>();
// Último dado bom em disco: sobrevive a reinícios do servidor (o site publicado não abre vazio).
const DISK_FILE = join(tmpdir(), "vdm-weather-last.json");
try {
  const saved = JSON.parse(readFileSync(DISK_FILE, "utf8")) as Record<string, WeatherResponse>;
  for (const [date, data] of Object.entries(saved)) lastGood.set(date, data);
} catch {
  // sem arquivo ainda
}
let diskTimer: NodeJS.Timeout | null = null;
function persistLastGood() {
  if (diskTimer) return;
  diskTimer = setTimeout(() => {
    diskTimer = null;
    try {
      writeFileSync(DISK_FILE, JSON.stringify(Object.fromEntries(Array.from(lastGood.entries()).slice(-30))));
    } catch (error) {
      console.warn("[weather] não foi possível salvar o último dado:", (error as Error).message);
    }
  }, 2000);
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
}

const SYMBOL_CODES: Array<[string, number]> = [
  ["heavyrainandthunder", 95], ["heavyrain", 65], ["heavyrainshowers", 82],
  ["rainandthunder", 95], ["rainshowersandthunder", 95], ["rain", 63], ["rainshowers", 81],
  ["lightrainandthunder", 95], ["lightrainshowersandthunder", 95], ["lightrain", 61], ["lightrainshowers", 80],
  ["lightdrizzle", 51], ["drizzle", 53],
  ["fog", 45], ["cloudy", 3], ["partlycloudy", 2], ["fair", 1], ["clearsky", 0],
];
function symbolToCode(symbol: string | undefined | null): number | null {
  if (!symbol) return null;
  const base = symbol.replace(/_(day|night|polartwilight)$/, "");
  for (const [name, code] of SYMBOL_CODES) if (base.includes(name)) return code;
  return null;
}

// Offset de São Paulo (sem horário de verão desde 2019).
function localStamp(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms - 3 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 16);
}
function localIso(iso: string): string {
  return localStamp(iso) ? `${localStamp(iso)}:00-03:00` : iso;
}

type MetEntry = {
  time: string;
  data: {
    instant?: { details?: { air_temperature?: number; wind_speed?: number; altitude?: number } };
    next_1_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number; probability_of_precipitation?: number } };
    next_12_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number; probability_of_precipitation?: number } };
    next_6_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number; probability_of_precipitation?: number } };
  };
};

/** Reserva: MET Norway (api.met.no), usada quando o Open-Meteo recusa (HTTP 429 etc.). */
async function fetchMetNo(date: string): Promise<WeatherResponse> {
  const cities: CityWeather[] = await Promise.all(
    WEATHER_CITIES.map(async city => {
      const url = new URL("https://api.met.no/weatherapi/locationforecast/2.0/compact");
      url.searchParams.set("lat", String(city.latitude));
      url.searchParams.set("lon", String(city.longitude));
      const response = await fetch(url, {
        signal: AbortSignal.timeout(20000),
        headers: { "User-Agent": "EPR-VDM-previsao/1.0 (previsaoeprsjpvdm.com.br)", Accept: "application/json" },
      });
      if (!response.ok) throw new Error(`MET Norway HTTP ${response.status}`);
      const payload = (await response.json()) as { properties?: { timeseries?: MetEntry[] } };
      const series = payload.properties?.timeseries ?? [];
      const r1 = (v: number | undefined) => (typeof v === "number" ? Math.round(v * 10) / 10 : null);

      let sunrise: string | null = null;
      let sunset: string | null = null;
      for (const entry of series) {
        const det = entry.data.instant?.details;
        if (det && det.air_temperature === undefined && det.altitude !== undefined) {
          const stamp = localStamp(entry.time);
          if (!stamp.startsWith(date)) continue;
          const hour = Number(stamp.slice(11, 13));
          if (hour < 12 && !sunrise) sunrise = localIso(entry.time);
          if (hour >= 12 && !sunset) sunset = localIso(entry.time);
        }
      }

      const hourly: CityWeather["hourly"] = [];
      let tMax: number | null = null;
      let tMin: number | null = null;
      let windMax: number | null = null;
      let rainSum = 0;
      let rainProb: number | null = null;
      const codeCount = new Map<number, number>();
      for (let hour = 0; hour < 24; hour++) {
        const stamp = `${date}T${String(hour).padStart(2, "0")}:00`;
        const exact = series.find(e => localStamp(e.time) === stamp);
        const near = series.filter(e => localStamp(e.time).startsWith(date) && Number(localStamp(e.time).slice(11, 13)) === hour);
        const tempEntry = exact ?? near.find(e => e.data.instant?.details?.air_temperature !== undefined);
        const temp = r1(tempEntry?.data.instant?.details?.air_temperature);
        const perHour = series.find(e => localStamp(e.time) === stamp && e.data.next_1_hours);
        const perSix = series.find(e => {
          const s = localStamp(e.time);
          if (!e.data.next_6_hours || !s.startsWith(date)) return false;
          const h = Number(s.slice(11, 13));
          return h % 6 === 0 && hour >= h && hour < h + 6;
        });
        const perTwelve = series.find(e => {
          const s = localStamp(e.time);
          if (!e.data.next_12_hours || !s.startsWith(date)) return false;
          const h = Number(s.slice(11, 13));
          return h % 12 === 0 && hour >= h && hour < h + 12;
        });
        const block = perHour?.data.next_1_hours ?? perSix?.data.next_6_hours ?? perTwelve?.data.next_12_hours;
        const share = perHour?.data.next_1_hours ? 1 : perSix?.data.next_6_hours ? 6 : 12;
        const precip = block?.details?.precipitation_amount !== undefined ? r1(block.details.precipitation_amount / share) : null;
        const prob = block?.details?.probability_of_precipitation ?? null;
        const code = symbolToCode(block?.summary?.symbol_code);
        hourly.push({ hour, temp, precip, prob });
        if (temp !== null) {
          tMax = tMax === null ? temp : Math.max(tMax, temp);
          tMin = tMin === null ? temp : Math.min(tMin, temp);
        }
        const wind = exact?.data.instant?.details?.wind_speed;
        if (typeof wind === "number") windMax = windMax === null ? wind : Math.max(windMax, wind);
        if (perHour?.data.next_1_hours?.details?.precipitation_amount !== undefined) {
          rainSum += perHour.data.next_1_hours.details.precipitation_amount;
        } else if (perSix?.data.next_6_hours?.details?.precipitation_amount !== undefined) {
          if (hour % 6 === 0) rainSum += perSix.data.next_6_hours.details.precipitation_amount;
        } else if (hour % 12 === 0 && perTwelve?.data.next_12_hours?.details?.precipitation_amount !== undefined) {
          rainSum += perTwelve.data.next_12_hours.details.precipitation_amount;
        }
        if (prob !== null) rainProb = rainProb === null ? prob : Math.max(rainProb, prob);
        if (code !== null && hour >= 8 && hour <= 20) codeCount.set(code, (codeCount.get(code) ?? 0) + (code >= 61 ? 2 : 1));
      }
      let code: number | null = null;
      let best = -1;
      for (const [c, n] of Array.from(codeCount.entries())) if (n > best) { best = n; code = c; }
      const hasData = hourly.some(h => h.temp !== null);
      return {
        key: city.key,
        name: city.name,
        state: city.state,
        summary: hasData
          ? { tMax, tMin, rainSum: r1(rainSum) ?? 0, rainProb, windMax: r1(windMax ?? undefined), code, sunrise, sunset }
          : null,
        hourly,
      };
    })
  );
  if (!cities.some(c => c.summary)) throw new Error("MET Norway sem dados para a data");
  return { date, fetchedAt: new Date().toISOString(), source: "MET Norway", cities };
}

async function fetchCityData(date: string): Promise<WeatherResponse> {
  try {
    return await fetchOpenMeteo(date);
  } catch (error) {
    console.error("[weather] Open-Meteo indisponível, tentando MET Norway:", (error as Error).message);
    return await fetchMetNo(date);
  }
}

async function fetchOpenMeteo(date: string): Promise<WeatherResponse> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", WEATHER_CITIES.map(c => c.latitude).join(","));
  url.searchParams.set("longitude", WEATHER_CITIES.map(c => c.longitude).join(","));
  url.searchParams.set(
    "daily",
    "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code,wind_speed_10m_max,sunrise,sunset"
  );
  url.searchParams.set("hourly", "temperature_2m,precipitation,precipitation_probability");
  url.searchParams.set("timezone", TIMEZONE);
  url.searchParams.set("past_days", "7");
  url.searchParams.set("forecast_days", "16");

  const response = await fetch(url, {
    signal: AbortSignal.timeout(20000),
    headers: { "User-Agent": "EPR-VDM/1.0" },
  });
  if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);
  const payload = (await response.json()) as Array<Record<string, any>>;

  const cities: CityWeather[] = payload.map((entry, index) => {
    const city = WEATHER_CITIES[index];
    const daily = entry?.daily ?? {};
    const hourly = entry?.hourly ?? {};
    const times: string[] = Array.isArray(hourly.time) ? hourly.time : [];
    const dailyTimes: string[] = Array.isArray(daily.time) ? daily.time : [];
    const dayIndex = dailyTimes.indexOf(date);

    const summary =
      dayIndex >= 0
        ? {
            tMax: num(daily.temperature_2m_max?.[dayIndex]),
            tMin: num(daily.temperature_2m_min?.[dayIndex]),
            rainSum: num(daily.precipitation_sum?.[dayIndex]),
            rainProb: num(daily.precipitation_probability_max?.[dayIndex]),
            windMax: num(daily.wind_speed_10m_max?.[dayIndex]),
            code: typeof daily.weather_code?.[dayIndex] === "number" ? daily.weather_code[dayIndex] : null,
            sunrise: typeof daily.sunrise?.[dayIndex] === "string" ? daily.sunrise[dayIndex] : null,
            sunset: typeof daily.sunset?.[dayIndex] === "string" ? daily.sunset[dayIndex] : null,
          }
        : null;

    const hours = Array.from({ length: 24 }, (_, hour) => {
      const stamp = `${date}T${String(hour).padStart(2, "0")}:00`;
      const idx = times.indexOf(stamp);
      return {
        hour,
        temp: idx >= 0 ? num(hourly.temperature_2m?.[idx]) : null,
        precip: idx >= 0 ? num(hourly.precipitation?.[idx]) : null,
        prob: idx >= 0 ? num(hourly.precipitation_probability?.[idx]) : null,
      };
    });

    return {
      key: city.key,
      name: city.name,
      state: city.state,
      summary,
      hourly: hours,
    };
  });

  return {
    date,
    fetchedAt: new Date().toISOString(),
    source: "Open-Meteo",
    cities,
  };
}

const refreshing = new Set<string>();

async function refreshInBackground(date: string) {
  if (refreshing.has(date)) return;
  refreshing.add(date);
  try {
    const data = await fetchCityData(date);
    cache.set(date, { expires: Date.now() + CACHE_TTL_MS, data });
    lastGood.set(date, data);
    persistLastGood();
  } catch (error) {
    console.warn("[weather] falha ao atualizar em segundo plano:", (error as Error).message);
  } finally {
    refreshing.delete(date);
  }
}

export async function getWeather(date: string, refresh = false): Promise<WeatherResponse | null> {
  const cached = cache.get(date);
  if (cached && !refresh) {
    if (cached.expires <= Date.now()) void refreshInBackground(date);
    return cached.data;
  }
  // Sem cache válido (primeira consulta após reinício ou pedido de atualização):
  // espera a consulta ao Open-Meteo; se falhar, usa o último dado bom.
  try {
    const data = await fetchCityData(date);
    cache.set(date, { expires: Date.now() + CACHE_TTL_MS, data });
    lastGood.set(date, data);
    persistLastGood();
    return data;
  } catch (error) {
    const err = error as Error;
    console.error("[weather] falha ao consultar o Open-Meteo:", err?.message, (err as any)?.cause?.code ?? "", (err as any)?.cause?.message ?? "");
    const fallback = lastGood.get(date);
    return fallback ? { ...fallback, source: "Open-Meteo (última consulta)" } : null;
  }
}
