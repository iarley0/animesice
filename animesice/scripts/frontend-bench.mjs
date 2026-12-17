// Linux. Em um checkout com build de produção e mock de e2e/mock-backend.js na porta 3101.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, openSync, closeSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import { setTimeout as sleep } from "node:timers/promises";

const require = createRequire(process.cwd() + "/package.json");
const { chromium } = require("@playwright/test");
const [out, command, ...argv] = process.argv.slice(2);
assert(command, "node scripts/frontend-bench.mjs <output> <server> [args...]");
const origin = "http://localhost:3100";
const api = "http://localhost:3101";
const pages = [
  ["/inicio", "Sua próxima história"],
  ["/buscar?q=e2e", "Anime E2E 1"],
  ["/mangas/manga-qa-demo", "Mangá QA Demo"],
];
const now = () => performance.now();
const ticks = Number(execFileSync("getconf", ["CLK_TCK"]));
const metrics = { cpu: os.cpus()[0].model, node: process.version, load: [], web: [] };
mkdirSync(out, { recursive: true });
const save = () => writeFileSync(out + "/metrics.json", JSON.stringify(metrics, null, 2) + "\n");

async function request([path, needle]) {
  const start = now();
  return new Promise((resolve, reject) => {
    const req = http.get(origin + path, { family: 4, timeout: 10000 }, (res) => {
      const ttfb = now() - start;
      let html = "";
      res.setEncoding("utf8").on("data", chunk => { html += chunk; });
      res.on("error", reject).on("end", () => resolve({
        ms: now() - start, ttfb, bytes: Buffer.byteLength(html),
        ok: res.statusCode === 200 && html.includes(needle),
      }));
    });
    req.on("error", reject).on("timeout", () => req.destroy(new Error("request timeout")));
  });
}

function usage(pid) {
  const stat = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ");
  const kib = readFileSync(`/proc/${pid}/status`, "utf8").match(/VmRSS:\s+(\d+)/)[1];
  return { cpu: (Number(stat[11]) + Number(stat[12])) / ticks, rss: Number(kib) / 1024 };
}

function stats(ms) {
  ms.sort((a, b) => a - b);
  const quantile = p => ms[Math.ceil(p * ms.length) - 1];
  return { p50: quantile(.5), p95: quantile(.95), p99: quantile(.99) };
}

async function load(pid, clients, seconds) {
  const before = usage(pid);
  const memory = [before.rss];
  const timer = setInterval(() => memory.push(usage(pid).rss), 1000);
  let count = 0;
  let failed = 0;
  const duration = [], ttfb = [];
  const start = now();
  try {
    await Promise.all(Array.from({ length: clients }, async () => {
      while (now() - start < seconds * 1000) {
        const result = await request(pages[count++ % pages.length]).catch(() => null);
        if (result?.ok) {
          duration.push(result.ms);
          ttfb.push(result.ttfb);
        } else failed++;
      }
    }));
  } finally {
    clearInterval(timer);
  }
  const elapsed = (now() - start) / 1000;
  const after = usage(pid);
  memory.push(after.rss);
  const sample = { clients, elapsed, count, failed, rps: duration.length / elapsed,
    requestMs: stats(duration), ttfbMs: stats(ttfb),
    cpuPct: 100 * (after.cpu - before.cpu) / elapsed,
    peakMiB: Math.max(...memory), rssMiB: memory };
  console.log("HTTP", clients, sample.rps, failed);
  metrics.load.push(sample);
  save();
}

function vitals() {
  sessionStorage.setItem("animesice:splash-seen", "1");
  const data = window.benchData = { cls: 0, lcp: null, inputMs: null, reactCommit: null };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, inject: () => 1, onCommitFiberUnmount() {},
    onCommitFiberRoot(_, root) {
      if (root.current.memoizedState?.isDehydrated === false)
        data.reactCommit ??= performance.now();
    },
  };
  let start, last, shifts = 0;
  const observe = (type, cb) => new PerformanceObserver(list => list.getEntries().forEach(cb))
    .observe({ type, buffered: true, durationThreshold: 16 });
  observe("largest-contentful-paint", e => { data.lcp = e.startTime; });
  observe("layout-shift", e => {
    if (e.hadRecentInput) return;
    if (last === undefined || e.startTime - last >= 1000 || e.startTime - start >= 5000) {
      start = e.startTime;
      shifts = 0;
    }
    last = e.startTime;
    shifts += e.value;
    data.cls = Math.max(data.cls, shifts);
  });
  observe("event", e => {
    if (e.interactionId) data.inputMs = Math.max(data.inputMs, e.duration);
  });
}

async function web(browser, mobile, path, repeat) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce", locale: "pt-BR",
  });
  const errors = [], httpErrors = [], consoleErrors = [];
  let blocked = 0;
  const local = url => [origin, api].includes(new URL(url).origin);
  await page.route("**/*", route => {
    if (local(route.request().url())) return route.continue();
    blocked++;
    return route.abort();
  });
  page.on("pageerror", e => errors.push(e.message.slice(0, 250)));
  page.on("response", r => {
    if (r.status() >= 400 && local(r.url())) httpErrors.push([r.status(), new URL(r.url()).pathname]);
  });
  page.on("console", msg => {
    if (msg.type() === "error" && !msg.text().includes("net::ERR_FAILED"))
      consoleErrors.push(msg.text().slice(0, 160));
  });
  await page.addInitScript(vitals);
  const response = await page.goto(origin + path, { waitUntil: "load" });
  assert.equal(response.status(), 200);
  await page.evaluate(() => document.fonts.ready);
  await sleep(1000);
  const name = (mobile ? "mobile" : "desktop") + "-" + (path.replace(/\W+/g, "-").slice(1) || "landing");
  if (!repeat) await page.screenshot({ path: out + "/" + name + ".png", animations: "disabled" });
  const data = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const js = performance.getEntriesByType("resource").filter(e =>
      new URL(e.name).origin === location.origin && new URL(e.name).pathname.endsWith(".js"));
    return {
      ttfb: nav.responseStart, fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
      jsRequests: js.length, jsBytes: js.reduce((n, e) => n + e.decodedBodySize, 0),
      encodedJsBytes: js.reduce((n, e) => n + e.encodedBodySize, 0),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      title: document.title, h1: document.querySelector("h1")?.textContent,
    };
  });
  if (path !== "/") {
    if (mobile) await page.locator('header button[aria-label="Buscar"]').tap({ timeout: 3000 });
    const field = page.locator(mobile ? "#header-search-mobile" : "#header-search");
    await field.click({ timeout: 3000 });
    await page.keyboard.type("ani", { delay: 50 });
    assert.equal(await field.inputValue(), "ani");
    await sleep(200);
  }
  Object.assign(data, await page.evaluate(() => window.benchData));
  metrics.web.push({ name, repeat, path, mobile, ...data, blocked, errors, httpErrors, consoleErrors });
  save();
  console.log("Chromium", name, repeat, data.fcp, data.lcp, data.reactCommit, errors.length);
  await page.close();
}

assert.equal((await fetch(api + "/api/mangas/manga-qa-demo")).status, 200);
await assert.rejects(fetch(origin), "A porta 3100 deve estar livre");
const log = openSync(out + "/server.log", "w");
const start = now();
const server = spawn(command, argv, { stdio: ["ignore", log, log], env: {
  ...process.env, BIND_ADDR: "127.0.0.1", HOSTNAME: "127.0.0.1", HOST: "127.0.0.1", PORT: "3100", MOCK_BACKEND_PORT: "3101",
  PUBLIC_SITE_URL: origin, PUBLIC_API_URL: api, NEXT_PUBLIC_API_URL: api,
  INCLUDE_LOCAL_API: "1", PUBLIC_ADSENSE_SLOT: "0000000001", NEXT_PUBLIC_ADSENSE_SLOT: "0000000001",
} });
closeSync(log);
let browser;
try {
  for (;;) {
    try {
      const result = await request(pages[0]);
      assert(result.ok, "Resposta inicial sem o conteúdo de /inicio");
      metrics.cold = { ...result, startToBodyMs: now() - start, rssMiB: usage(server.pid).rss };
      console.log("Cold", metrics.cold);
      save();
      break;
    } catch (e) {
      if (e.code !== "ECONNREFUSED" || now() - start > 30000 || server.exitCode !== null) throw e;
      await sleep(5);
    }
  }
  for (const p of pages) assert((await request(p)).ok, "Conteúdo ausente em " + p[0]);
  browser = await chromium.launch();
  metrics.chromium = browser.version();
  for (const mobile of [false, true]) {
    for (const [path] of pages) for (let i = 0; i < 3; i++) await web(browser, mobile, path, i);
    await web(browser, mobile, "/", 0);
  }
  await browser.close();
  for (const [concurrency, seconds] of [[1, 5], [8, 15], [8, 60]]) await load(server.pid, concurrency, seconds);
  assert(metrics.load.every(row => !row.failed), "Falhas HTTP na carga");
  assert(metrics.web.every(row => !row.errors.length), "Exceções no navegador");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
