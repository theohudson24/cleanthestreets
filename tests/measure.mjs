// Controlled production-build comparison. Only use the dedicated restored benchmark database.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import assert from "node:assert/strict";
import sharp from "sharp";
import { query, viewportSQL } from "../src/lib/viewport.mjs";
import { sync } from "../scripts/import.mjs";

const tag = process.argv[2];
assert.match(tag, /^[a-z0-9-]+$/);
const dbURL = new URL(process.env.DATABASE_URL);
const origin = "http://localhost:3148";
assert.ok(
  dbURL.hostname === "127.0.0.1" &&
    [
      "/cts_harden_test",
      "/cts_harden_after_test",
      "/cts_harden_final_test",
    ].includes(dbURL.pathname) &&
    process.env.APP_ORIGIN === origin,
);
const result = {};
const timing = async (fn) => {
  const start = performance.now();
  await fn();
  return Math.round((performance.now() - start) * 10) / 10;
};
const stats = (times) => {
  const a = [...times].sort((a, b) => a - b);
  return {
    median: a[Math.floor(a.length / 2)],
    p95: a[Math.ceil(a.length * 0.95) - 1],
    n: a.length,
  };
};
const area = { south: "13", north: "70", west: "-180", east: "-62", zoom: "4" };
const map = "/api/map?" + new URLSearchParams(area);
const db = new pg.Client({ connectionString: dbURL.href });
await db.connect();
const explain = async (label, params) => {
  const sql = viewportSQL(query.parse(params));
  const times = [];
  for (let i = 0; i < 4; i++) {
    const plan = (
      await db.query(
        "EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) " +
          sql.text.replace(/\$(\d+)/g, (p, i) =>
            typeof sql.values[i - 1] === "number" ? p + "::int" : p,
          ),
        sql.values,
      )
    ).rows[0]["QUERY PLAN"][0];
    if (!i)
      writeFileSync("tmp/" + tag + "-" + label + ".json", JSON.stringify(plan));
    else times.push(plan["Execution Time"]);
  }
  result[label] = stats(times);
};
const b = await chromium.launch();
const tile = await sharp({
  create: { width: 256, height: 256, channels: 3, background: "#efefef" },
})
  .png()
  .toBuffer();
try {
  result.browser = [];
  for (const mode of ["desktop", "mobile", "slow"]) {
    for (let pass = 0; pass < 2; pass++) {
      const page = await b.newPage({
        viewport:
          mode === "desktop"
            ? { width: 1366, height: 768 }
            : { width: 375, height: 812 },
        serviceWorkers: "block",
      });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setBlockedURLs", { urls: ["https://*"] });
      // Intercept at the browser before issuing any public requests. Same-origin resources use the browser cache.
      await cdp.send("Fetch.enable", {
        patterns: [{ urlPattern: "https://tile.openstreetmap.org/*" }],
      });
      cdp.on("Fetch.requestPaused", (e) =>
        cdp
          .send("Fetch.fulfillRequest", {
            requestId: e.requestId,
            responseCode: 200,
            responseHeaders: [{ name: "Content-Type", value: "image/png" }],
            body: tile.toString("base64"),
          })
          .catch(() => {}),
      );
      await cdp.send("Network.setBlockedURLs", { urls: [] });
      if (mode === "slow")
        await cdp.send("Network.emulateNetworkConditions", {
          offline: false,
          latency: 80,
          downloadThroughput: 625000,
          uploadThroughput: 187500,
        });
      await page.addInitScript(() => {
        window.metrics = { lcp: 0, cls: 0 };
        new PerformanceObserver(
          (l) => (window.metrics.lcp = l.getEntries().at(-1).startTime),
        ).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((l) =>
          l.getEntries().forEach((e) => {
            if (!e.hadRecentInput) window.metrics.cls += e.value;
          }),
        ).observe({ type: "layout-shift", buffered: true });
        const observer = new MutationObserver(() => {
          if (
            document.querySelector(".leaflet-container") &&
            !window.metrics.map
          )
            window.metrics.map = performance.now();
          if (document.querySelector(".cluster")) {
            window.metrics.pins = performance.now();
            observer.disconnect();
          }
        });
        observer.observe(document, { subtree: true, childList: true });
      });
      for (const cache of ["cold", "warm"]) {
        await page.goto(origin);
        await page.waitForSelector(".cluster");
        await page.waitForTimeout(250);
        const sample = await page.evaluate(() => {
          const all = performance
            .getEntriesByType("resource")
            .filter((e) => e.name.startsWith(location.origin));
          const nav = performance.getEntriesByType("navigation")[0];
          const scripts = all.filter((e) => e.name.includes(".js"));
          const response = all.find((e) => e.name.includes("/api/map?"));
          return {
            ...window.metrics,
            load: nav.loadEventEnd,
            requests: all.length + 1,
            transfer:
              nav.transferSize + all.reduce((n, e) => n + e.transferSize, 0),
            js: scripts.reduce((n, e) => n + e.encodedBodySize, 0),
            render: window.metrics.pins - response.responseEnd,
            heap: performance.memory.usedJSHeapSize,
          };
        });
        sample.transition = await timing(async () => {
          await page.locator(".list-btn").click();
          await page.locator(".summary").first().waitFor();
        });
        sample.journeyRequests = await page.evaluate(
          () =>
            performance
              .getEntriesByType("resource")
              .filter((e) => e.name.startsWith(location.origin)).length + 1,
        );
        result.browser.push({ mode, cache, ...sample });
      }
      await page.close();
    }
    console.log(mode, "complete");
  }
  writeFileSync("tmp/" + tag + "-browser.json", JSON.stringify(result.browser));
  await explain("national", area);
  await explain("city", {
    south: "32.65",
    north: "32.87",
    west: "-117.3",
    east: "-117",
    zoom: "12",
  });
  const sample = async (label, path, n) => {
    const times = [];
    for (let i = 0; i < n; i++)
      times.push(
        await timing(async () => {
          const r = await fetch(origin + path);
          assert.equal(r.status, 200);
          await r.arrayBuffer();
        }),
      );
    result[label] = stats(times);
    return times;
  };
  const a = await sample("mapAPI", map, 16),
    s = await sample("search", "/api/search?q=San%20Diego%2C%20CA", 8);
  result.api = stats([...a, ...s]);
  const ctx = await b.newContext({ baseURL: origin });
  const req = ctx.request;
  const post = async (path, data) => {
    const csrf = (await (await req.get("/api/auth/csrf")).json()).csrfToken;
    const response = await req.post(path, {
      data,
      headers: { "x-csrf-token": csrf, origin },
    });
    assert.ok(response.ok(), path + " " + response.status());
    return response.json();
  };
  const credentials = {
    email: randomUUID() + "@example.invalid",
    password: randomUUID() + "Aa1!",
  };
  result.registration = await timing(() =>
    post("/api/auth/signup", { ...credentials, displayName: "Local measures" }),
  );
  result.signin = await timing(() => post("/api/auth/signin", credentials));
  const file = await sharp({
    create: { width: 1600, height: 1200, channels: 3, background: "blue" },
  })
    .jpeg()
    .toBuffer();
  const times = { upload: [], submit: [], photo: [] };
  for (let i = 0; i < 3; i++) {
    let upload, report;
    times.upload.push(
      await timing(async () => (upload = await post("/api/uploads", file))),
    );
    times.submit.push(
      await timing(
        async () =>
          (report = await post("/api/reports", {
            latitude: 34.05 + i * 0.01,
            longitude: -118.25,
            issueType: "failed_repair",
            submissionId: randomUUID(),
            images: [upload.id],
          })),
      ),
    );
    times.photo.push(
      await timing(async () => {
        const r = await req.get(report.imageUrls[0]);
        assert.ok(r.ok());
        result.imageBytes = (await r.body()).length;
      }),
    );
  }
  for (const [key, values] of Object.entries(times))
    result[key] = stats(values);
  await ctx.close();
  // Local temporary tables isolate synthetic records, including internal worker writes.
  for (const t of ["Report", "ReportEvent", "SyncRun", "Source"])
    await db.query(
      'CREATE TEMP TABLE "' + t + '" (LIKE public."' + t + '" INCLUDING ALL)',
    );
  for (const t of ["Report", "ReportEvent", "SyncRun"])
    await db.query(
      'ALTER TABLE "' +
        t +
        '" ALTER COLUMN id DROP DEFAULT, ALTER COLUMN id ADD GENERATED BY DEFAULT AS IDENTITY',
    );
  const cpu = process.cpuUsage(),
    mem = process.memoryUsage().rss;
  const load = async (key, { accept }) => {
    for (let i = 0; i < 10000; i++)
      accept({
        unique_key: "row" + i,
        latitude: 40.72,
        longitude: -74,
        created_date:
          new Date(Date.now() - 86400000).toISOString().slice(0, 10) +
          "T10:00:00",
        status: "Open",
        descriptor: "Pothole",
        complaint_type: "Street Condition",
      });
    return new Date();
  };
  const start = performance.now();
  const [worker] = await Promise.all([
    sync(db, "nyc", { load, full: true }),
    sample("duringWorker", map, 12),
  ]);
  assert.equal(worker.inserted, 10000);
  const usage = process.cpuUsage(cpu);
  result.worker = {
    wall: performance.now() - start,
    cpu: (usage.user + usage.system) / 1000,
    rssDelta: process.memoryUsage().rss - mem,
    peakKiB: process.resourceUsage().maxRSS,
  };
  await db.query('TRUNCATE pg_temp."Report"');
  let previous = 0;
  for (const n of [10000, 35000, 100000]) {
    await db.query(
      `INSERT INTO "Report" ("issueType",latitude,longitude,"updatedAt","createdAt") SELECT 'pothole',33+(i%200)*.015,-118+(i%375)*.008,now(),now() FROM generate_series($1::int,$2::int)i`,
      [previous + 1, n],
    );
    await db.query('ANALYZE pg_temp."Report"');
    await explain("synthetic" + n, area);
    previous = n;
  }
  writeFileSync("tmp/" + tag + ".json", JSON.stringify(result, null, 2));
  console.log({ ...result, browser: result.browser[0] });
} finally {
  await b.close();
  await db.end();
}
