import { test } from "node:test";
import assert from "node:assert/strict";
import { discover, emptyDiscovery } from "../src/discover.ts";

test("додає лише нові придатні магазини, не повторює й чекає 3 дні", async () => {
  const hits = [
    { url: "https://new.test/a", title: "x" },
    { url: "https://known.test/b", title: "x" },
    { url: "https://www.idealo.de/c", title: "x" },
    { url: "https://blocked.test/d", title: "Scorpion EXO-Tech II Carbon" },
    { url: "https://wrong.test/e", title: "Evo" },
  ];
  const probe = async (url: string) => {
    if (url.includes("blocked")) throw new Error("HTTP 403");
    if (url.includes("wrong")) throw new Error("інший товар");
    return { price: 370 };
  };
  const now = new Date("2026-12-18T06:00:00Z");
  const first = await discover(emptyDiscovery(), ["https://known.test/x"], async () => hits, probe, now);
  assert.deepEqual(first.state.shops.map((s) => s.url), ["https://new.test/a"]);
  assert.equal(first.messages.length, 2);
  const soon = await discover(first.state, [], async () => { throw new Error("не мав шукати"); }, probe, now);
  assert.equal(soon.messages.length, 0);
});
