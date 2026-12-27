import sharp from "sharp";
const tile = await sharp({
  create: { width: 256, height: 256, channels: 3, background: "#e5ebe5" },
})
  .png()
  .toBuffer();
async function localTiles(context) {
  await context.route("https://tile.openstreetmap.org/**", (route) =>
    route.fulfill({ contentType: "image/png", body: tile }),
  );
}
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const url = process.env.MAP_URL || "http://localhost:3149";
const test = process.env.APP_URL || "http://localhost:3148";
for (const origin of [url, test])
  assert.match(origin, /^http:\/\/localhost:\d+$/);
assert.notEqual(url, test, "Use a separate synthetic-write server");
const b = await chromium.launch();
const errors = [];
mkdirSync("tmp/keyless", { recursive: true });
async function scan(p, name) {
  const violations = (
    await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze()
  ).violations;
  for (const v of violations)
    errors.push([name, v.id, v.nodes[0].target, v.nodes[0].failureSummary]);
  console.log(name, "axe", violations.length);
}
async function settle(p) {
  await p.waitForTimeout(500);
  await p
    .waitForFunction(
      () => !document.querySelector(".leaflet-tile:not(.leaflet-tile-loaded)"),
      null,
      { timeout: 8500 },
    )
    .catch(() => {});
}
async function capture(p, name) {
  await settle(p);
  await p.screenshot({ path: "tmp/keyless/" + name + ".png" });
}
async function search(p, q) {
  const input = p.getByRole("combobox", { name: /Search US/ });
  await input.fill(q);
  await input.press("Enter");
  await p.getByRole("option").first().waitFor();
  await input.press("Enter");
  await p.waitForTimeout(650);
}
function button(p, name) {
  return p.getByRole("button", { name, exact: typeof name === "string" });
}
function watch(p) {
  p.on("console", (m) => {
    if (/violates.+content security policy/i.test(m.text()))
      errors.push("CSP blocked resource");
  });
  p.on("pageerror", (e) => errors.push(e.name));
  p.setDefaultTimeout(10000);
}
try {
  const c = await b.newContext({ viewport: { width: 1366, height: 768 } }),
    p = await c.newPage();
  await localTiles(c);
  watch(p);
  await p.addInitScript(() => {
    window.lcp = 0;
    window.cls = 0;
    new PerformanceObserver(
      (l) => (window.lcp = l.getEntries().at(-1).startTime),
    ).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        if (!e.hadRecentInput) window.cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await p.goto(url);
  await p.locator(".cluster").first().waitFor();
  await capture(p, "desktop");
  console.log(
    "desktop",
    await p.evaluate(() => ({ lcp: window.lcp, cls: window.cls })),
  );
  await scan(p, "map");
  await p.getByRole("link", { name: "© OpenStreetMap contributors" }).waitFor();
  assert.match(
    await p.locator(".leaflet-tile-loaded").first().getAttribute("src"),
    /^https:\/\/tile\.openstreetmap\.org\//,
  );
  await button(p, "Zoom in").click();
  await button(p, "Zoom out").click();
  await p.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  await search(p, "California");
  await p.locator(".tile-warning").waitFor();
  await p.unroute("https://tile.openstreetmap.org/**");
  await p.locator(".tile-warning button").first().click();
  await p.locator(".tile-warning").waitFor({ state: "detached" });
  await p.locator(".leaflet-tile-loaded").first().waitFor();
  for (const [width, height] of [
    [320, 640],
    [375, 812],
    [430, 932],
    [768, 1024],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(350);
    const issues = await p.evaluate(() => {
      const boxes = [
        ".brand",
        ".search",
        ".filters.button",
        ".account",
        ".list-btn",
        ".controls",
        ".attribution",
        ".report-action",
      ].map((s) => document.querySelector(s).getBoundingClientRect());
      return boxes
        .filter(
          (a, i) =>
            a.width < 1 ||
            a.x < 0 ||
            a.right > innerWidth + 1 ||
            a.bottom > innerHeight + 1 ||
            boxes.some(
              (b, j) =>
                j > i &&
                a.left < b.right &&
                a.right > b.left &&
                a.top < b.bottom &&
                a.bottom > b.top,
            ),
        )
        .map((a) => a.toJSON());
    });
    if (issues.length) errors.push([width, issues]);
    await button(p, "Filters").click();
    await p.locator(".sheet").waitFor();
    assert.ok(
      await p.locator(".sheet").evaluate((e) => e.scrollWidth <= e.clientWidth),
    );
    await p.keyboard.press("Escape");
    await p.locator(".sheet").waitFor({ state: "detached" });
    console.log("layout", width, issues.length);
  }
  await p.setViewportSize({ width: 1366, height: 768 });
  await button(p, "Filters").click();
  await p.locator("select[name=category]").selectOption("pothole");
  await button(p, "Apply filters").click();
  await p.waitForURL(/category=pothole/);
  await button(p, "Filters").click();
  await button(p, "Reset filters").click();
  await p.waitForURL((u) => !u.searchParams.has("category"));
  await c.setOffline(true);
  await button(p, "Zoom in").click();
  await p.getByText(/Reports unavailable/).waitFor();
  await c.setOffline(false);
  await p.getByText(/Reports unavailable/).waitFor({ state: "hidden" });
  await p
    .locator(".leaflet-container")
    .evaluate((node) => (node.dataset.instance = "original"));
  await button(p, /View list/).click();
  await p.locator(".sheet").waitFor();
  await p.goBack();
  await p.locator(".list-btn").waitFor();
  await p.goForward();
  await p.locator(".sheet").waitFor();
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => document.activeElement?.matches(".list-btn"));
  assert.equal(
    await p.locator(".leaflet-container").getAttribute("data-instance"),
    "original",
  );
  console.log("filter reset, offline recovery and browser history passed");
  const before = Date.now();
  await search(p, "San Diego, CA");
  console.log("search with settle delay", Date.now() - before);
  await button(p, /View list/).click();
  await p.locator(".summary").first().waitFor();
  await capture(p, "list");
  await scan(p, "list");
  await p.locator(".summary").first().press("Enter");
  await p.locator(".source").waitFor();
  await capture(p, "detail");
  await scan(p, "detail");
  await p.setViewportSize({ width: 375, height: 812 });
  await capture(p, "mobile-detail");
  await button(p, "Back to map").click();
  await p.locator(".sheet").waitFor({ state: "detached" });
  await p.waitForFunction(() => document.activeElement?.matches(".list-btn"));
  await search(p, "San Francisco, CA");
  await capture(p, "mobile");
  await scan(p, "mobile");
  await p.getByRole("combobox").fill("xxxxzzzy");
  await p.keyboard.press("Enter");
  await p.getByText(/No matches/).waitFor();
  await button(p, "Clear search").click();
  await p.route("**/api/search?*", (r) =>
    r.fulfill({ status: 503, json: { error: "Address service unavailable" } }),
  );
  await p.getByRole("combobox").fill("123 street");
  await p.keyboard.press("Enter");
  await p.getByText("Address service unavailable").waitFor();
  await p.unroute("**/api/search?*");
  await p.close();
  for (const scenario of ["denied", "unanswered", "unavailable"]) {
    const locationPage = await c.newPage();
    await locationPage.addInitScript(
      (mode) =>
        Object.defineProperty(navigator, "geolocation", {
          value:
            mode === "unavailable"
              ? undefined
              : {
                  getCurrentPosition: (ok, fail) => {
                    if (mode === "denied") fail();
                  },
                },
        }),
      scenario,
    );
    await locationPage.goto(url);
    await locationPage.locator(".cluster").first().waitFor();
    await button(locationPage, "Use my location").click();
    if (scenario === "unanswered") {
      await search(locationPage, "Austin, TX");
      await locationPage.locator(".cluster").first().waitFor();
    } else await locationPage.getByText(/Location unavailable/).waitFor();
    await locationPage.close();
  }
  console.log("denied, unanswered and unavailable location passed");
  const context = await b.newContext({
    viewport: { width: 375, height: 812 },
    permissions: ["geolocation"],
    geolocation: { latitude: 32.716, longitude: -117.16 },
  });
  const page = await context.newPage();
  await localTiles(context);
  watch(page);
  await page.goto(test + "/report");
  await button(page, "Use my location").first().waitFor();
  await page.locator(".sheet").getByText("Use my location").click();
  await page.locator(".location").waitFor();
  await search(page, "92101");
  await page
    .locator(".leaflet-container")
    .click({ position: { x: 125, y: 110 } });
  await page.locator(".location").waitFor();
  await page.locator(".sheet select").first().selectOption("failed_repair");
  await page.locator("textarea").fill("Patch cracked");
  await page.locator(".sheet").evaluate((e) => {
    e.scrollTop = 0;
  });
  await capture(page, "report");
  await scan(page, "report");
  await page.locator("input[type=file]").setInputFiles({
    name: "tiny.png",
    mimeType: "image/png",
    buffer: Buffer.from("invalid"),
  });
  await button(page, "Sign in to publish").click();
  await page.waitForURL("**/signin*");
  await page.locator("main").getByText("Create account").click();
  await page.locator("input[name=displayName]").fill("Local tester");
  const email = "browser-" + Date.now() + "@example.invalid",
    password = crypto.randomUUID() + "Az1!";
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(password);
  await button(page, "Create account").click();
  await page.waitForURL("**/signin?registered=1*");
  await page.getByText(/use your existing password/).waitFor();
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(password);
  await button(page, "Sign in").click();
  await page.waitForURL("**/report*");
  await page.locator(".location").waitFor();
  assert.equal(await page.locator("textarea").inputValue(), "Patch cracked");
  assert.equal(
    await page.locator(".sheet select").first().inputValue(),
    "failed_repair",
  );
  await button(page, "Publish report").click();
  await page
    .getByRole("alert")
    .filter({ hasText: /valid JPG/ })
    .waitFor();
  assert.equal(await page.locator("textarea").inputValue(), "Patch cracked");
  await button(page, /Remove tiny/).click();
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "road.png", mimeType: "image/png", buffer: tile });
  await button(page, "Publish report").click();
  await page.getByText(/Your report is on/).waitFor();
  const photo = page.locator("img.photo");
  await photo.waitFor();
  await photo.evaluate((img) => img.decode());
  const src = await photo.getAttribute("src");
  assert.match(src, /^\/api\/photos\//);
  await button(page, "Still here").click();
  await page.getByText("Saved.").waitFor();
  await page.getByText("View report").click();
  await button(page, "Edit report").click();
  await page.locator("textarea").fill("Patch cracked again");
  await button(page, "Save changes").click();
  await page.getByText("Patch cracked again").waitFor();
  await button(page, "Back to map").click();
  await page.locator(".account summary").click();
  await page.getByRole("link", { name: "Profile & settings" }).click();
  await page.locator("input[name=displayName]").fill("Local profile");
  await button(page, "Save profile").click();
  await page.getByText("Profile saved.").waitFor();
  await page.getByRole("main").getByText("My reports").click();
  await page.locator(".summary").first().click();
  await page.getByText("Patch cracked again").waitFor();
  console.log("profile and personal history passed");
  page.once("dialog", (d) => d.accept());
  await button(page, "Edit report").click();
  await button(page, "Delete report").click();
  await page.locator(".list-btn").waitFor();
  assert.equal((await context.request.get(test + src)).status(), 404);
  console.log("auth, draft, photo, contribution, owner flows passed");
} finally {
  await b.close();
  console.log("browser issues", JSON.stringify(errors).slice(0, 1800));
}
assert.equal(errors.length, 0);
