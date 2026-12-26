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

async function fetchCityData(date: string): Promise<WeatherResponse> {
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
