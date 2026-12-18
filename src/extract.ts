import * as cheerio from "cheerio";

export type Stock = "yes" | "no" | "unknown";
export interface Product {
  name: string;
  price: number;
  currency: string;
  /** Наявність саме розміру M. */
  sizeM: Stock;
}

export function parsePrice(raw: unknown): number | null {
  if (typeof raw === "number") return raw > 0 ? raw : null;
  if (typeof raw !== "string") return null;
  let s = raw.replace(/[^\d.,]/g, "");
  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma > dot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const arr = (v: any): any[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const stockOf = (a: unknown): Stock =>
  typeof a !== "string" ? "unknown" : /InStock|LimitedAvailability|PreOrder|BackOrder/i.test(a) ? "yes" : "no";
const isM = (text: string) => /(^|[\s\-\/:(])(M|MD|Medium)($|[\s\-\/)(,])/.test(text);

/** Обходить JSON-LD і повертає всі вузли Product / ProductGroup. */
function findProducts(node: any, out: any[] = []): any[] {
  if (Array.isArray(node)) node.forEach((n) => findProducts(n, out));
  else if (node && typeof node === "object") {
    if (arr(node["@type"]).some((t) => /^Product(Group)?$/.test(t)) || node.hasVariant) out.push(node);
    else Object.values(node).forEach((v) => findProducts(v, out));
  }
  return out;
}

function fromJsonLd($: cheerio.CheerioAPI): Product | null {
  const nodes: any[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try { findProducts(JSON.parse($(el).text()), nodes); } catch { /* битий JSON-LD ігноруємо */ }
  });
  const main = nodes[0];
  if (!main) return null;
  const variants = arr(main.hasVariant).length ? arr(main.hasVariant) : [main];
  const offers = variants.flatMap((v) =>
    arr(v.offers).flatMap((o) => (o.offers ? arr(o.offers) : [o])).map((o) => ({
      label: [v.size, v.name, o.name, o.sku].filter(Boolean).join(" "),
      size: String(v.size ?? ""),
      price: parsePrice(o.price ?? o.lowPrice ?? o.priceSpecification?.price),
      currency: o.priceCurrency ?? o.priceSpecification?.priceCurrency ?? "EUR",
      stock: stockOf(o.availability),
    })),
  ).filter((o) => o.price !== null);
  if (!offers.length) return null;
  const mOffers = offers.filter((o) => isM(o.size || o.label));
  // Якщо варіанти підписані розмірами, а M серед них немає, то M недоступний.
  const sized = offers.some((o) => /(^|[\s\-\/:(])(XXS|XS|S|L|XL|XXL|2XL|3XL)($|[\s\-\/)(,])/.test(o.size || o.label));
  const pool = mOffers.length ? mOffers : offers;
  const best = pool.reduce((a, b) => (b.price! < a.price! ? b : a));
  return {
    name: String(main.name ?? ""),
    price: best.price!,
    currency: best.currency,
    sizeM: mOffers.length ? (mOffers.some((o) => o.stock === "yes") ? "yes" : best.stock) : sized ? "no" : "unknown",
  };
}

function fromMeta($: cheerio.CheerioAPI): Product | null {
  const meta = (...keys: string[]) => {
    for (const k of keys) {
      const v = $(`meta[property="${k}"], meta[itemprop="${k}"], meta[name="${k}"]`).attr("content");
      if (v) return v;
    }
    return undefined;
  };
  const price = parsePrice(meta("product:price:amount", "og:price:amount", "price") ?? $('[itemprop="price"]').first().text());
  if (price === null) return null;
  return {
    name: meta("og:title") ?? $("h1").first().text().trim(),
    price,
    currency: meta("product:price:currency", "og:price:currency", "priceCurrency") ?? "EUR",
    sizeM: "unknown",
  };
}

export function extractProduct(html: string): Product | null {
  const $ = cheerio.load(html);
  const product = fromJsonLd($) ?? fromMeta($);
  if (!product) return null;
  // Назву доповнюємо заголовком сторінки: у JSON-LD вона інколи скорочена.
  product.name = `${product.name} | ${$("h1").first().text().trim()}`;
  return product;
}

export function discoverLinks(html: string, baseUrl: string, pattern: string): string[] {
  const $ = cheerio.load(html);
  const re = new RegExp(pattern, "i");
  const links = $("a[href]").toArray().flatMap((a) => {
    try {
      const u = new URL($(a).attr("href")!, baseUrl);
      u.hash = "";
      return u.host === new URL(baseUrl).host && re.test(u.pathname) ? [u.href] : [];
    } catch { return []; }
  });
  return [...new Set(links)];
}
