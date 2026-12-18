import { chromium, type Browser } from "playwright";
import { extractProduct } from "./extract.ts";

const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";
let browser: Browser | undefined;

async function plain(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "user-agent": UA, "accept-language": "de-AT,de;q=0.9,en;q=0.8" },
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function rendered(url: string): Promise<string> {
  browser ??= await chromium.launch();
  const page = await browser.newPage({ locale: "de-AT", userAgent: UA });
  try {
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    if (!res?.ok()) throw new Error(`HTTP ${res?.status()}`);
    await page.waitForTimeout(3000);
    return await page.content();
  } finally {
    await page.close();
  }
}

/** Спершу звичайний запит; браузер лише якщо сторінка без ціни або запит не вдався. */
export async function getHtml(url: string, needsProduct: boolean): Promise<string> {
  try {
    const html = await plain(url);
    if (!needsProduct || extractProduct(html)) return html;
  } catch { /* пробуємо браузером */ }
  return rendered(url);
}

export const closeBrowser = async () => { await browser?.close(); browser = undefined; };
