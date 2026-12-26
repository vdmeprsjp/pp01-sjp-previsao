export interface WeatherCodeInfo {
  label: string;
  icon: "sun" | "cloud-sun" | "cloud" | "fog" | "drizzle" | "rain" | "storm" | "snow";
}

const CODES: Record<number, WeatherCodeInfo> = {
  0: { label: "Céu limpo", icon: "sun" },
  1: { label: "Predomínio de sol", icon: "cloud-sun" },
  2: { label: "Parcialmente nublado", icon: "cloud-sun" },
  3: { label: "Nublado", icon: "cloud" },
  45: { label: "Neblina", icon: "fog" },
  48: { label: "Neblina com geada", icon: "fog" },
  51: { label: "Garoa fraca", icon: "drizzle" },
  53: { label: "Garoa", icon: "drizzle" },
  55: { label: "Garoa forte", icon: "drizzle" },
  56: { label: "Garoa congelante", icon: "drizzle" },
  57: { label: "Garoa congelante forte", icon: "drizzle" },
  61: { label: "Chuva fraca", icon: "rain" },
  63: { label: "Chuva", icon: "rain" },
  65: { label: "Chuva forte", icon: "rain" },
  66: { label: "Chuva congelante", icon: "rain" },
  67: { label: "Chuva congelante forte", icon: "rain" },
  71: { label: "Neve fraca", icon: "snow" },
  73: { label: "Neve", icon: "snow" },
  75: { label: "Neve forte", icon: "snow" },
  77: { label: "Granizo", icon: "snow" },
  80: { label: "Pancadas de chuva", icon: "rain" },
  81: { label: "Pancadas moderadas", icon: "rain" },
  82: { label: "Pancadas fortes", icon: "rain" },
  85: { label: "Pancadas de neve", icon: "snow" },
  86: { label: "Pancadas de neve fortes", icon: "snow" },
  95: { label: "Trovoada", icon: "storm" },
  96: { label: "Trovoada com granizo", icon: "storm" },
  99: { label: "Trovoada forte com granizo", icon: "storm" },
};

export function weatherInfo(code: number | null | undefined): WeatherCodeInfo {
  if (code === null || code === undefined) return { label: "Sem dados", icon: "cloud" };
  return CODES[code] ?? { label: "Condição variável", icon: "cloud" };
}

export const WEATHER_CITIES = [
  { key: "matinhos", name: "Matinhos", state: "PR", latitude: -25.8173, longitude: -48.5427 },
  { key: "sjp", name: "São José dos Pinhais", state: "PR", latitude: -25.5348, longitude: -49.2058 },
  { key: "morretes", name: "Morretes", state: "PR", latitude: -25.4771, longitude: -48.8341 },
] as const;

export interface CityWeather {
  key: string;
  name: string;
  state: string;
  summary: {
    tMax: number | null;
    tMin: number | null;
    rainSum: number | null;
    rainProb: number | null;
    windMax: number | null;
    code: number | null;
    sunrise?: string | null;
    sunset?: string | null;
  } | null;
  hourly: {
    hour: number;
    temp: number | null;
    precip: number | null;
    prob: number | null;
  }[];
}

export interface WeatherResponse {
  date: string;
  fetchedAt: string;
  source: string;
  cities: CityWeather[];
}

/** VDM drops 32% when rain is forecast for the day. */
export const RAIN_DROP_PCT = 32;
/** Cloudy but hot days reduce the forecast by 14%. */
export const HOT_CLOUDY_DROP_PCT = 14;
export const HOT_CLOUDY_TMAX = 29;
const CLOUDY_CODES = [2, 3, 45, 48];
export const RAIN_PROB_THRESHOLD = 60;
export const RAIN_MM_THRESHOLD = 5;

export interface RainOutlook {
  rainy: boolean;
  prob: number;
  mm: number;
  city: string | null;
  cities: Array<{ name: string; prob: number; mm: number; rainy: boolean }>;
}

export function rainOutlook(weather: WeatherResponse | null | undefined): RainOutlook {
  if (!weather) return { rainy: false, prob: 0, mm: 0, city: null, cities: [] };
  const cities = weather.cities.map(city => {
    const prob = city.summary?.rainProb ?? 0;
    const mm = city.summary?.rainSum ?? 0;
    return { name: city.name, prob, mm, rainy: prob >= RAIN_PROB_THRESHOLD || mm >= RAIN_MM_THRESHOLD };
  });
  const worst = cities.reduce(
    (acc, city) => (city.mm > acc.mm || (city.mm === acc.mm && city.prob > acc.prob) ? city : acc),
    { name: "", prob: 0, mm: 0, rainy: false }
  );
  const rainy = cities.some(city => city.rainy);
  return {
    rainy,
    prob: Math.max(0, ...cities.map(city => city.prob)),
    mm: worst.mm,
    city: worst.name || null,
    cities,
  };
}

export interface DropOutlook {
  kind: "rain" | "hot_cloudy" | null;
  pct: number;
  city: string | null;
  tMax: number | null;
  prob: number;
  mm: number;
}

/** Regra EPR: chuva reduz a previsão em 32%; nublado e quente, em 14%. */
export function vdmDropOutlook(weather: WeatherResponse | null | undefined): DropOutlook {
  const outlook = rainOutlook(weather);
  if (outlook.rainy) {
    return { kind: "rain", pct: RAIN_DROP_PCT, city: outlook.city, tMax: null, prob: outlook.prob, mm: outlook.mm };
  }
  const hot = (weather?.cities ?? []).find(city => {
    const tMax = city.summary?.tMax ?? null;
    const code = city.summary?.code ?? null;
    return tMax !== null && tMax >= HOT_CLOUDY_TMAX && code !== null && CLOUDY_CODES.includes(code);
  });
  if (hot) {
    return {
      kind: "hot_cloudy",
      pct: HOT_CLOUDY_DROP_PCT,
      city: hot.name,
      tMax: hot.summary?.tMax ?? null,
      prob: outlook.prob,
      mm: outlook.mm,
    };
  }
  return { kind: null, pct: 0, city: null, tMax: null, prob: outlook.prob, mm: outlook.mm };
}
