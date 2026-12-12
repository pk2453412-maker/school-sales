import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
const BASE = "http://localhost:3000";
const exe = [
  "C:\\Users\\pk245\\AppData\\Local\\ms-playwright\\chromium-1234\\chrome-win64\\chrome.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean).find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true });
const page = await (await browser.newContext()).newPage();
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.fill('input[type="email"]', "partner@test.local");
await page.fill('input[type="password"]', "Partner@123456");
await page.click('button[type="submit"]');
await page.waitForURL("**/partner/**", { timeout: 20000 }).catch(() => {});

for (const route of ["/partner/leads", "/partner/dashboard", "/partner/leads/follow-ups", "/partner/leads/pipeline", "/partner/leads/demos", "/partner/earnings", "/partner/profile"]) {
  for (const w of [320, 360, 375, 390, 414, 625, 768, 1024, 1440]) {
    await page.setViewportSize({ width: w, height: 844 });
    await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("load");
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const de = document.documentElement;
      const h1 = [...document.querySelectorAll("h1")].find((e) => e.getBoundingClientRect().width > 0);
      const r = h1?.getBoundingClientRect();
      return {
        scrollW: de.scrollWidth, clientW: de.clientWidth,
        h1w: r ? Math.round(r.width) : null,
        pageOverflow: de.scrollWidth > de.clientWidth + 2,
      };
    });
    if (m.pageOverflow || (m.h1w !== null && m.h1w < 60)) {
      console.log(`ISSUE ${route} @${w}:`, JSON.stringify(m));
    }
  }
  console.log(`checked ${route}`);
}
console.log("done");
await browser.close();
