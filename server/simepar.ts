const SIMEPAR_URL = "https://www.simepar.br/prognozweb/simepar/previsao_tempo";

export interface SimeparStatus {
  ok: boolean;
  fetchedAt: string;
  url: string;
  note: string | null;
  cities: { name: string; rainProb: number | null; tMax: number | null; tMin: number | null }[];
}

let cache: { at: number; value: SimeparStatus } | null = null;
const TTL = 1000 * 60 * 30;

const CITY_PATTERNS = ["Matinhos", "São José dos Pinhais", "Morretes"];

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");
}

/** Tenta ler a previsão do Simepar. O site fica atrás de proteção Cloudflare, então pode falhar. */
export async function getSimeparStatus(): Promise<SimeparStatus> {
  const now = Date.now();
  if (cache && now - cache.at < TTL) return cache.value;

  const fetchedAt = new Date().toISOString();
  const base: SimeparStatus = {
    ok: false,
    fetchedAt,
    url: SIMEPAR_URL,
    note: null,
    cities: [],
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const response = await fetch(SIMEPAR_URL, {
      signal: controller.signal,
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml",
        "accept-language": "pt-BR,pt;q=0.9",
      },
    });
    clearTimeout(timer);
    const html = await response.text();
    if (!response.ok || /Just a moment|challenge-platform/i.test(html)) {
      const value = { ...base, note: "Simepar bloqueou a leitura automática" };
      cache = { at: now, value };
      return value;
    }
    const text = stripTags(html);
    const cities = CITY_PATTERNS.filter(name => text.includes(name)).map(name => {
      const index = text.indexOf(name);
      const window = text.slice(index, index + 400);
      const tMatch = window.match(/(\d{1,2})\s*°?\s*.*?(\d{1,2})\s*°/);
      const mmMatch = window.match(/(\d+(?:[.,]\d+)?)\s*mm/);
      return {
        name,
        rainProb: null,
        tMax: tMatch ? Number(tMatch[2]) : null,
        tMin: tMatch ? Number(tMatch[1]) : null,
        mm: mmMatch ? Number(mmMatch[1].replace(",", ".")) : null,
      } as SimeparStatus["cities"][number];
    });
    const value: SimeparStatus = {
      ok: true,
      fetchedAt,
      url: SIMEPAR_URL,
      note: cities.length ? null : "Simepar sem dados para as cidades monitoradas",
      cities,
    };
    cache = { at: now, value };
    return value;
  } catch (error) {
    const value = {
      ...base,
      note: error instanceof Error && error.name === "AbortError" ? "Simepar demorou para responder" : "Simepar indisponível",
    };
    cache = { at: now, value };
    return value;
  }
}
