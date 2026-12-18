import { isTargetHelmet } from "./match.ts";

export interface Found { shop: string; url: string; added: string }
export interface Discovery { lastRun: string | null; shops: Found[]; unreadable: string[] }
export interface Hit { url: string; title: string }
export const emptyDiscovery = (): Discovery => ({ lastRun: null, shops: [], unreadable: [] });

const QUERIES = [
  "Scorpion EXO-Tech II Carbon Klapphelm kaufen",
  "Scorpion EXO-Tech 2 Carbon Helm Shop Österreich",
  "Scorpion EXO-Tech II Carbon casque modulable prix",
  "Scorpion EXO-Tech II Carbon casco modulare prezzo",
  "Scorpion EXO-Tech II Carbon casco modular precio",
  "Scorpion EXO-Tech 2 Carbon systeemhelm kopen",
  "Scorpion EXO-Tech II Carbon kask szczękowy cena EUR",
  "Scorpion EXO-Tech II Carbon modular helmet buy EUR",
];
// Агрегатори, маркетплейси, медіа та магазини поза ЄС.
const SKIP = /(^|\.)(idealo|geizhals|ebay|amazon|kleinanzeigen|willhaben|marktplaats|youtube|facebook|instagram|tiktok|reddit|scorpionexo|revzilla|cyclegear|jpcycles|testbericht|testberichte)\.|\.(co\.uk|uk|ch|us|ca|au|no)$/i;
const host = (url: string) => new URL(url).hostname.replace(/^www\./, "");
const EVERY_MS = 3 * 24 * 3600 * 1000 - 3600_000;

export async function tavily(key: string, query: string): Promise<Hit[]> {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, max_results: 20, search_depth: "basic" }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Tavily HTTP ${res.status}`);
  return ((await res.json()) as { results: Hit[] }).results;
}

/** Шукає сторінки в нових магазинах; probe кидає помилку, якщо сторінка не підходить. */
export async function discover(
  state: Discovery,
  knownUrls: string[],
  search: (query: string) => Promise<Hit[]>,
  probe: (url: string) => Promise<{ price: number }>,
  now: Date,
): Promise<{ state: Discovery; messages: string[] }> {
  if (state.lastRun && now.getTime() - Date.parse(state.lastRun) < EVERY_MS) return { state, messages: [] };
  const knownHosts = new Set(knownUrls.map(host));
  const seen = new Set([...state.shops.map((s) => s.url), ...state.unreadable]);
  const next: Discovery = { lastRun: now.toISOString(), shops: [...state.shops], unreadable: [...state.unreadable] };
  const messages: string[] = [];

  const hits = new Map<string, Hit>();
  for (const query of QUERIES) {
    for (const hit of await search(query)) {
      if (!hit.url.startsWith("https://")) continue;
      const url = hit.url.split("#")[0];
      if (!knownHosts.has(host(url)) && !SKIP.test(host(url)) && !seen.has(url)) hits.set(url, hit);
    }
  }

  for (const [url, hit] of [...hits].slice(0, 60)) {
    const shop = host(url);
    try {
      const { price } = await probe(url);
      next.shops.push({ shop, url, added: now.toISOString() });
      messages.push(`🆕 Новий магазин: ${shop}, ${price.toFixed(2)} €\n${url}`);
    } catch (e) {
      // Про заблоковані сторінки з потрібним шоломом повідомляємо один раз.
      if (/HTTP (403|429)/.test(String(e)) && isTargetHelmet(hit.title)) {
        next.unreadable.push(url);
        messages.push(`👀 ${shop} має схожий шолом, але блокує трекер. Перевірте вручну:\n${url}`);
      }
    }
  }
  // Telegram: тут лише простий текст, тому екрануємо службові символи HTML.
  return { state: next, messages: messages.map((m) => m.replace(/&/g, "&amp;").replace(/</g, "&lt;")) };
}
