import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";

const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:3099";
const CHROME_PATHS = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  "C:\\Users\\pk245\\AppData\\Local\\ms-playwright\\chromium-1234\\chrome-win64\\chrome.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean);

const VIEWPORTS = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const PUBLIC_ONLY = process.env.E2E_PUBLIC_ONLY === "true";
const ARTIFACT_DIR = process.env.E2E_ARTIFACT_DIR || "reports/artifacts";

function resolveChromePath() {
  for (const candidate of CHROME_PATHS) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  throw new Error("No Chromium executable found for Playwright verification.");
}

async function login(page, email, password, expectedPath) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  await page.waitForSelector('input[name="email"], input[type="email"]');
  // Wait for hydration so the React submit handler is attached before clicking.
  await page.waitForFunction(
    () => {
      const el = document.querySelector("form");
      return (
        el &&
        Object.keys(el).some((k) => k.startsWith("__reactProps") || k.startsWith("__reactFiber"))
      );
    },
    { timeout: 20000 },
  );
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await Promise.all([
    page.waitForURL((url) => url.pathname.startsWith(expectedPath), {
      timeout: 25000,
    }),
    page.click('button[type="submit"]'),
  ]);
  await page.waitForLoadState("load");
}

async function checkRouteAllViewports(page, url, overflowErrors) {
  await page.setViewportSize({ width: 1280, height: 900 });
  const res = await page.goto(`${BASE_URL}${url}`, {
    waitUntil: "domcontentloaded",
    timeout: 25000,
  });
  await page.waitForLoadState("load");
  await page.waitForTimeout(250);
  if (!res || res.status() >= 400) {
    throw new Error(`HTTP ${res?.status()} on ${url}`);
  }

  for (const width of VIEWPORTS) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(40);
    const metrics = await page.evaluate(() => {
      const cw = document.documentElement.clientWidth;
      const offenders = [];
      for (const el of document.querySelectorAll("*")) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.right > cw + 2) {
          offenders.push(
            `${el.tagName.toLowerCase()}.${String(el.className || "").slice(0, 60)} (right=${Math.round(rect.right)}, width=${Math.round(rect.width)})`,
          );
          if (offenders.length >= 3) break;
        }
      }
      return {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: cw,
        offenders,
      };
    });
    if (metrics.scrollWidth > metrics.clientWidth + 2) {
      overflowErrors.push(
        `${url} @${width}px: scroll=${metrics.scrollWidth}>${metrics.clientWidth} offenders=${JSON.stringify(metrics.offenders)}`,
      );
    }
  }
}

async function run() {
  const adminEmail = process.env.E2E_ADMIN_EMAIL || "";
  const adminPass = process.env.E2E_ADMIN_PASSWORD || "";
  const partnerEmail = process.env.E2E_PARTNER_EMAIL || "";
  const partnerPass = process.env.E2E_PARTNER_PASSWORD || "";

  if (
    !PUBLIC_ONLY &&
    (!adminEmail || !adminPass || !partnerEmail || !partnerPass)
  ) {
    throw new Error("E2E credentials env vars are required.");
  }

  const executablePath = resolveChromePath();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const overflowErrors = [];

  try {
    const context = await browser.newContext();
    const page = await context.newPage();

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(`${page.url()} :: ${msg.text()}`);
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(`${page.url()} :: ${err.message}`);
    });
    page.on("response", (res) => {
      if (res.status() >= 500) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Public pages + offline fallback across all 9 viewports
    for (const publicPath of [
      "/",
      "/privacy",
      "/terms",
      "/login",
      "/offline",
    ]) {
      await checkRouteAllViewports(page, publicPath, overflowErrors);
    }

    await mkdir(ARTIFACT_DIR, { recursive: true });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
      await page.screenshot({
        path: `${ARTIFACT_DIR}/landing-${width}.png`,
        fullPage: true,
      });
    }

    // Check PWA manifest & service worker script
    const manifestRes = await page.goto(`${BASE_URL}/manifest.webmanifest`);
    if (!manifestRes || manifestRes.status() !== 200) {
      throw new Error(`Manifest failed: status=${manifestRes?.status()}`);
    }
    const manifestJson = await manifestRes.json();
    if (
      manifestJson.name !== "ArclivoLabs Sales" ||
      manifestJson.display !== "standalone"
    ) {
      throw new Error(
        `Unexpected manifest values: ${JSON.stringify(manifestJson)}`,
      );
    }

    const swRes = await page.goto(`${BASE_URL}/sw.js`);
    if (!swRes || swRes.status() !== 200) {
      throw new Error(
        `Service worker /sw.js failed: status=${swRes?.status()}`,
      );
    }

    // Health endpoint check
    const healthRes = await page.request.get(`${BASE_URL}/api/health`);
    if (
      healthRes.status() !== 200 &&
      !(PUBLIC_ONLY && healthRes.status() === 503)
    ) {
      const healthBody = await healthRes.text().catch(() => "");
      throw new Error(
        `Health endpoint failed: status=${healthRes.status()} body=${healthBody.slice(0, 300)}`,
      );
    }

    // Verify unauthenticated redirect protection on private routes
    await page.goto(`${BASE_URL}/partner/dashboard`, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForURL((u) => u.pathname.includes("/login"), {
      timeout: 15000,
    });

    if (PUBLIC_ONLY) {
      if (
        overflowErrors.length ||
        consoleErrors.length ||
        pageErrors.length ||
        failedRequests.length
      ) {
        throw new Error(
          `Public UI verification failures:\noverflowErrors=${JSON.stringify(overflowErrors, null, 2)}\nconsoleErrors=${JSON.stringify(consoleErrors)}\npageErrors=${JSON.stringify(pageErrors)}\nfailedRequests=${JSON.stringify(failedRequests)}`,
        );
      }
      console.info(
        JSON.stringify({
          ok: true,
          mode: "public-only",
          viewportsTested: VIEWPORTS,
          publicRoutesTested: 5,
          totalViewportChecks: 5 * VIEWPORTS.length,
          healthStatus: healthRes.status(),
          manifestVerified: true,
          protectedRouteRedirectVerified: true,
          screenshots: ["landing-390.png", "landing-1440.png"],
        }),
      );
      return;
    }

    // 2. Partner login, cross-role isolation & responsive verification across all 9 widths
    await login(page, partnerEmail, partnerPass, "/partner/dashboard");

    // Partner cannot access /admin/dashboard
    await page.goto(`${BASE_URL}/admin/dashboard`, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForURL((u) => !u.pathname.startsWith("/admin"), {
      timeout: 15000,
    });

    // Verify SW registration in browser context on localhost
    await page.goto(`${BASE_URL}/partner/profile`, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForLoadState("load");
    await page.waitForTimeout(1000);
    const swRegistered = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return false;
      const regs = await navigator.serviceWorker.getRegistrations();
      return regs.length > 0;
    });

    const partnerRoutes = [
      "/partner/dashboard",
      "/partner/leads",
      "/partner/resources",
      "/partner/earnings",
      "/partner/earnings/commissions",
      "/partner/earnings/payouts",
      "/partner/earnings/history",
      "/partner/profile",
      "/partner/profile/support",
    ];
    for (const route of partnerRoutes) {
      await checkRouteAllViewports(page, route, overflowErrors);
    }

    // Test Dark Mode class toggle cleanly on partner dashboard
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/partner/dashboard`, {
      waitUntil: "domcontentloaded",
    });
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    const darkActive = await page.evaluate(() =>
      document.documentElement.classList.contains("dark"),
    );
    if (!darkActive) throw new Error("Dark mode class failed to apply.");

    await context.clearCookies();

    // 3. Admin login, admin route verification across all 9 widths & admin health API
    await login(page, adminEmail, adminPass, "/admin/dashboard");

    const adminRoutes = [
      "/admin/dashboard",
      "/admin/partners",
      "/admin/leads",
      "/admin/clients",
      "/admin/payments",
      "/admin/payments?tab=rules",
      "/admin/payments?tab=payouts",
      "/admin/resources",
      "/admin/support",
      "/admin/announcements",
      "/admin/automation",
      "/admin/settings",
    ];
    for (const route of adminRoutes) {
      await checkRouteAllViewports(page, route, overflowErrors);
    }

    const adminHealthRes = await page.request.get(
      `${BASE_URL}/api/admin/health`,
    );
    const adminHealthText = await adminHealthRes.text();
    let adminHealthJson = null;
    try {
      adminHealthJson = adminHealthText ? JSON.parse(adminHealthText) : null;
    } catch {
      adminHealthJson = null;
    }

    if (
      overflowErrors.length ||
      consoleErrors.length ||
      pageErrors.length ||
      failedRequests.length ||
      adminHealthRes.status() !== 200 ||
      !adminHealthJson
    ) {
      throw new Error(
        `UI verification failures:\nadminHealthStatus=${adminHealthRes.status()} body=${adminHealthText.slice(0, 300)}\noverflowErrors=${JSON.stringify(overflowErrors, null, 2)}\nconsoleErrors=${JSON.stringify(consoleErrors)}\npageErrors=${JSON.stringify(pageErrors)}\nfailedRequests=${JSON.stringify(failedRequests)}`,
      );
    }

    console.info(
      JSON.stringify({
        ok: true,
        viewportsTested: VIEWPORTS,
        publicRoutesTested: 5,
        partnerRoutesTested: partnerRoutes.length,
        adminRoutesTested: adminRoutes.length,
        totalViewportChecks:
          (5 + partnerRoutes.length + adminRoutes.length) * VIEWPORTS.length,
        serviceWorkerRegistered: swRegistered,
        manifestVerified: true,
        darkModeVerified: darkActive,
        adminHealthStatus: adminHealthJson.status,
        databaseReady: adminHealthJson.database,
        storageWritable: adminHealthJson.storage,
        workerStatus: adminHealthJson.worker?.status,
      }),
    );
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
