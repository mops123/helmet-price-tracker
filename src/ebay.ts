import { isTargetHelmet } from "./match.ts";
import type { Offer } from "./logic.ts";

/** Вживані та вітринні з eBay через офіційний Browse API. Вмикається, якщо є ключі. */
export async function ebayOffers(id: string, secret: string): Promise<Offer[]> {
  const auth = await fetch("https://api.ebay.com/identity/v1/oauth2/token", {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope",
  });
  if (!auth.ok) throw new Error(`eBay auth HTTP ${auth.status}`);
  const { access_token } = (await auth.json()) as { access_token: string };
  const found = new Map<string, Offer>();
  for (const market of ["EBAY_AT", "EBAY_DE", "EBAY_IT", "EBAY_FR"]) {
    const url = new URL("https://api.ebay.com/buy/browse/v1/item_summary/search");
    url.searchParams.set("q", "scorpion exo tech carbon");
    url.searchParams.set("limit", "100");
    url.searchParams.set("filter", "buyingOptions:{FIXED_PRICE},deliveryCountry:AT");
    const res = await fetch(url, { headers: { authorization: `Bearer ${access_token}`, "X-EBAY-C-MARKETPLACE-ID": market } });
    if (!res.ok) throw new Error(`eBay search HTTP ${res.status}`);
    const data = (await res.json()) as { itemSummaries?: any[] };
    for (const item of data.itemSummaries ?? []) {
      const eu = !["GB", "CH", "US", "CN"].includes(item.itemLocation?.country);
      // Лоти з явно іншим розміром відкидаємо.
      const otherSize = /\b(XXS|XS|S|L|XL|XXL|2XL|3XL)\b/.test(item.title) && !/\bM\b/.test(item.title);
      if (!eu || otherSize || item.price?.currency !== "EUR" || !isTargetHelmet(item.title)) continue;
      found.set(item.itemId, {
        shop: "eBay", url: item.itemWebUrl, name: item.title, price: Number(item.price.value),
        sizeM: /\bM\b/.test(item.title) ? "yes" : "unknown", condition: item.condition ?? "?",
      });
    }
  }
  return [...found.values()];
}
