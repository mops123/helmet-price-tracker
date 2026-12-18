import { readFile, writeFile } from "node:fs/promises";
import { discoverLinks, extractProduct } from "./extract.ts";
import { closeBrowser, getHtml } from "./fetch.ts";
import { ebayOffers } from "./ebay.ts";
import { discover, emptyDiscovery, tavily, type Discovery } from "./discover.ts";
import { emptyState, update, type Offer, type State } from "./logic.ts";
import { isTargetHelmet } from "./match.ts";
import { send } from "./telegram.ts";

interface Source { shop: string; country: string; url: string; discover?: string; listingOnly?: boolean }
const DATA = "docs/data.json";
const message = (e: unknown) => (e instanceof Error ? e.message.split("\n")[0] : String(e));

const sources: Source[] = JSON.parse(await readFile("shops.json", "utf8"));
const offers: Offer[] = [];
const failed: State["failed"] = [];
const seen = new Set<string>();

/** Завантажує сторінку й перевіряє, що це саме потрібний шолом із правдоподібною ціною. */
async function probe(url: string) {
  const html = await getHtml(url, true);
  const p = extractProduct(html);
  if (!p) throw new Error("ціну не знайдено");
  if (!isTargetHelmet(p.name)) throw new Error(`інший товар: ${p.name.slice(0, 80)}`);
  if (p.currency !== "EUR") throw new Error(`валюта ${p.currency}`);
  // Захист від помилок розбору (ціна аксесуара, розстрочка тощо).
  if (p.price < 100 || p.price > 1000) throw new Error(`підозріла ціна ${p.price}`);
  return { ...p, html };
}

async function check(shop: string, url: string): Promise<string | undefined> {
  if (seen.has(url)) return;
  seen.add(url);
  try {
    const p = await probe(url);
    offers.push({ shop, url, name: p.name, price: p.price, sizeM: p.sizeM, condition: "new" });
    return p.html;
  } catch (e) {
    failed.push({ shop, url, error: message(e) });
  }
}

const FOUND = "docs/discovered.json";
let found: Discovery = emptyDiscovery();
try { found = JSON.parse(await readFile(FOUND, "utf8")); } catch (e: any) { if (e.code !== "ENOENT") throw e; }
let news: string[] = [];
const { TAVILY_API_KEY } = process.env;
if (TAVILY_API_KEY) {
  try {
    ({ state: found, messages: news } = await discover(
      found, sources.map((s) => s.url), (q) => tavily(TAVILY_API_KEY, q), probe, new Date(),
    ));
  } catch (e) { failed.push({ shop: "Пошук нових магазинів", url: "https://tavily.com", error: message(e) }); }
}
sources.push(...found.shops.map((f) => ({ shop: f.shop, country: "?", url: f.url })));

for (const s of sources) {
  const html = s.listingOnly ? undefined : await check(s.shop, s.url);
  if (!s.discover) continue;
  try {
    const listing = html ?? (await getHtml(s.url, false));
    const links = discoverLinks(listing, s.url, s.discover).slice(0, 40);
    if (s.listingOnly && !links.length) throw new Error("на сторінці списку немає посилань на товари");
    for (const link of links) await check(s.shop, link);
  } catch (e) {
    failed.push({ shop: s.shop, url: s.url, error: message(e) });
  }
}
await closeBrowser();

const { EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, DRY_RUN } = process.env;
if (EBAY_CLIENT_ID && EBAY_CLIENT_SECRET) {
  try { offers.push(...(await ebayOffers(EBAY_CLIENT_ID, EBAY_CLIENT_SECRET))); }
  catch (e) { failed.push({ shop: "eBay", url: "https://www.ebay.at", error: message(e) }); }
}

let previous = emptyState();
try { previous = JSON.parse(await readFile(DATA, "utf8")); } catch (e: any) { if (e.code !== "ENOENT") throw e; }
const { state, messages } = update(previous, offers, failed, new Date());

console.log(`Пропозицій: ${offers.length}, помилок: ${failed.length}`);
for (const o of offers) console.log(`  ${o.price} € ${o.shop} ${o.url}`);
for (const f of failed) console.log(`  ✗ ${f.shop}: ${f.error} ${f.url}`);

if (DRY_RUN) {
  console.log([...news, ...messages].join("\n---\n"));
} else {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) throw new Error("Немає TELEGRAM_BOT_TOKEN або TELEGRAM_CHAT_ID");
  // Стан пишемо лише після відправки, щоб сповіщення не губилося.
  for (const m of [...news, ...messages]) await send(TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, m);
  await writeFile(FOUND, JSON.stringify(found, null, 2) + "\n");
  await writeFile(DATA, JSON.stringify(state, null, 2) + "\n");
}
if (!offers.length) process.exitCode = 1;
