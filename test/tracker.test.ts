import { test } from "node:test";
import assert from "node:assert/strict";
import { isTargetHelmet } from "../src/match.ts";
import { discoverLinks, extractProduct, parsePrice } from "../src/extract.ts";
import { emptyState, update, type Offer } from "../src/logic.ts";

test("лише друге покоління, карбон", () => {
  for (const n of ["Scorpion EXO-Tech 2 Carbon Solid", "SCORPION EXO-TECH II CARBON VIATOR", "Exo Tech II Forged Carbon", "EXO-TECH 2 ONYX Carbon"])
    assert.ok(isTargetHelmet(n), n);
  for (const n of ["EXO-Tech Carbon Solid", "EXO-Tech Evo Carbon", "EXO-Tech II Solid", "Visier EXO-Tech II Carbon", "EXO-Tech 2.0 Carbon"])
    assert.ok(!isTargetHelmet(n), n);
});

test("ціни в різних форматах", () => {
  assert.equal(parsePrice("1.234,50 €"), 1234.5);
  assert.equal(parsePrice("413.91"), 413.91);
  assert.equal(parsePrice("€ 344,93"), 344.93);
  assert.equal(parsePrice("—"), null);
});

test("JSON-LD: бере ціну й наявність саме M", () => {
  const ld = { "@type": "ProductGroup", name: "Exo Tech 2 Carbon", hasVariant: [
    { size: "XL", offers: { price: "300", priceCurrency: "EUR", availability: "https://schema.org/InStock" } },
    { size: "M", offers: { price: "344.93", priceCurrency: "EUR", availability: "https://schema.org/OutOfStock" } },
  ] };
  const p = extractProduct(`<script type="application/ld+json">${JSON.stringify(ld)}</script>`)!;
  assert.equal(p.price, 344.93);
  assert.equal(p.sizeM, "no");
});

test("meta-теги як запасний варіант", () => {
  const p = extractProduct('<meta property="og:title" content="EXO-Tech 2 Carbon"><meta property="product:price:amount" content="413.91">')!;
  assert.equal(p.price, 413.91);
  assert.equal(p.sizeM, "unknown");
});

test("пошук посилань: тільки той самий сайт і шаблон", () => {
  const html = '<a href="/de/exo-tech-2-carbon-drift.html#x">a</a><a href="https://evil.test/exo-tech-2-carbon-x.html">b</a><a href="/de/exo-tech-2-solid.html">c</a>';
  assert.deepEqual(discoverLinks(html, "https://shop.test/de/p.html", "exo-tech-2-carbon-[a-z-]+\\.html$"), ["https://shop.test/de/exo-tech-2-carbon-drift.html"]);
});

test("сповіщає лише про нижчу ціну, раз на тиждень звітує", () => {
  const offer = (price: number, sizeM: Offer["sizeM"] = "yes"): Offer => ({ shop: "A", url: "https://a.test", name: "x", price, sizeM, condition: "new" });
  const day = (d: number) => new Date(Date.UTC(2026, 0, d));
  let r = update(emptyState(), [offer(400)], [], day(1));
  assert.equal(r.messages.length, 1);
  r = update(r.state, [offer(400), offer(100, "no")], [], day(2));
  assert.equal(r.messages.length, 0);
  r = update(r.state, [offer(350)], [], day(3));
  assert.match(r.messages[0], /350\.00/);
  r = update(r.state, [], [], day(9));
  assert.match(r.messages[0], /Тижневий/);
  assert.equal(r.state.record!.price, 350);
});
