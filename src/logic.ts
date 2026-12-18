import type { Stock } from "./extract.ts";

export interface Offer { shop: string; url: string; name: string; price: number; sizeM: Stock; condition: string }
export interface State {
  record: (Offer & { at: string }) | null;
  lastWeekly: string | null;
  current: Offer[];
  failed: { shop: string; url: string; error: string }[];
  history: { at: string; price: number; shop: string; url: string }[];
  updated: string | null;
}
export const emptyState = (): State => ({ record: null, lastWeekly: null, current: [], failed: [], history: [], updated: null });

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const line = (o: Offer) =>
  `<b>${o.price.toFixed(2)} €</b> · <a href="${esc(o.url)}">${esc(o.shop)}</a>\n${esc(o.name.split("|")[0].trim())}` +
  `\nРозмір M: ${o.sizeM === "yes" ? "є" : "перевірте на сайті"}${o.condition === "new" ? "" : ` · стан: ${esc(o.condition)}`}`;

/** Оновлює стан і повертає повідомлення, які треба надіслати. */
export function update(state: State, offers: Offer[], failed: State["failed"], now: Date): { state: State; messages: string[] } {
  const at = now.toISOString();
  const available = offers.filter((o) => o.sizeM !== "no").sort((a, b) => a.price - b.price);
  const next: State = { ...state, current: available, failed, updated: at };
  const messages: string[] = [];
  const best = available[0];

  if (best) {
    next.history = [...state.history, { at, price: best.price, shop: best.shop, url: best.url }].slice(-2000);
    if (!state.record || best.price < state.record.price) {
      const title = state.record ? `🔥 Нова найнижча ціна (було ${state.record.price.toFixed(2)} €)` : "✅ Трекер запущено. Найкраща ціна зараз";
      next.record = { ...best, at };
      messages.push(`${title}\n\n${line(best)}`);
    }
  }

  const weekMs = 7 * 24 * 3600 * 1000;
  if (!state.lastWeekly) next.lastWeekly = at;
  else if (now.getTime() - Date.parse(state.lastWeekly) >= weekMs - 3600_000) {
    next.lastWeekly = at;
    messages.push(
      `📅 Тижневий звіт\n\nЗараз: ${best ? line(best) : "жодної ціни не отримано"}` +
      `\n\nРекорд: ${next.record ? `${next.record.price.toFixed(2)} € (${esc(next.record.shop)})` : "ще немає"}` +
      `\nПропозицій: ${available.length}. Не вдалося перевірити: ${failed.length}` +
      (failed.length ? ` (${esc([...new Set(failed.map((f) => f.shop))].join(", "))})` : ""),
    );
  }
  return { state: next, messages };
}
