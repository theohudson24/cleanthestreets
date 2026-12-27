import { test } from "node:test";
import assert from "node:assert/strict";
import { validUS } from "../src/lib/geography.mjs";
import { ageState, day, safeReturn } from "../src/lib/road.mjs";
import { query } from "../src/lib/viewport.mjs";
import { classify, normalize, mergeRow, sources } from "../scripts/sources.mjs";
import { partitions, houstonPartitions, download } from "../scripts/fetch.mjs";
import sharp from "sharp";
import { encodePhoto, readPhoto, maxBytes } from "../src/lib/photos.mjs";
test("only intended internal paths", () => {
  for (const p of [
    "https://evil",
    "//evil",
    "/\\foo",
    "/map?x=%255c",
    "javascript:foo",
    "%2f%2fevil",
    "/map?x=%",
    "/report?x=%2f%2fevil",
    "/map%2f%2fhost",
    "/issue/xx",
    "/map?x=%0A",
  ])
    assert.equal(safeReturn(p), "/");
  for (const p of [
    "/report?lat=38.2&zoom=10",
    "/issue/2",
    "/profile",
    "/me/reports",
    "/map?selected=3",
  ])
    assert.equal(safeReturn(p), p);
});
test("US road screening and dateline bounds", () => {
  for (const [lat, lng] of [
    [40.7, -74],
    [32.72, -117.16],
    [21.3, -157.85],
    [61.2, -149.9],
    [18.45, -66.1],
  ])
    assert.ok(validUS(lat, lng), String(lat));
  for (const p of [
    [null, -80],
    [NaN, 0],
    [0, 0],
    [43.65, -79.38],
    [49.25, -123.12],
  ])
    assert.ok(!validUS(...p));
  const bounds = {
    west: "170",
    east: "-170",
    south: "0",
    north: "64",
    zoom: "4",
  };
  assert.ok(query.safeParse(bounds).success);
  for (const f of [
    { zoom: "0" },
    { south: "" },
    { west: "181" },
    { category: "debris" },
    { page: "0" },
    { south: "65" },
  ])
    assert.ok(!query.safeParse({ ...bounds, ...f }).success);
});
test("all approved adapters screen types and locations", () => {
  for (const [key, s] of Object.entries(sources)) {
    if (!s.id) continue;
    const row = {
      [s.id]: "A-123",
      [s.category]: Object.keys(s.types)[0],
      [s.created]: "2026-01-01T10:30:00",
      [s.status]: "Open",
      service_name: key === "sf" ? "Street Defect" : Object.keys(s.types)[0],
      complaint_type: "Street Condition",
    };
    const [y, x] = s.bounds;
    if (key === "waymo")
      Object.assign(row, {
        status: "active",
        location: { coordinates: [x, y] },
        confidence: "5",
        reliability: "8",
      });
    else Object.assign(row, { [s.lat]: y, [s.lng]: x });
    const normalized = normalize(key, row);
    assert.equal(normalized?.externalId, "A-123", key);
    assert.equal(normalized.status, key === "waymo" ? "possible" : "reported");
    assert.equal(normalize(key, { ...row, [s.category]: "Graffiti" }), null);
    assert.equal(normalize(key, { ...row, [s.lat]: 0 }), null);
    assert.equal(normalize(key, { ...row, [s.created]: "bad" }), null);
  }
});
test("administrative closure and actual repair are distinct", () => {
  for (const [s, k] of [
    ["Completed", "closed"],
    ["Closed", "closed"],
    ["Duplicate (open)", "duplicate"],
    ["Closed Ext-Referred", "referred"],
    ["Cancelled", "cancelled"],
    ["In Progress", "reported"],
    ["Absent", "unknown"],
  ])
    assert.equal(classify("la", s)[0], k);
  assert.equal(classify("la", "Closed", "R-Repaired")[0], "fixed");
  assert.equal(classify("la", "New", "R-Repaired")[0], "reported");
  assert.equal(classify("waymo", "archived")[0], "unknown");
  assert.equal(classify("sd", "Closed", "", true)[0], "duplicate");
  const r = { status: "reported", createdAt: Date.now() - 61 * day };
  assert.equal(ageState(r).state, "stale");
  assert.equal(ageState({ ...r, confirmedAt: new Date() }).state, "reported");
});
test("source versions and annual discovery", () => {
  const rows = new Map(),
    bad = new Set(),
    r = { externalId: "1", createdAt: new Date(1), status: "closed" };
  mergeRow(rows, bad, r);
  mergeRow(rows, bad, { ...r, status: "reported" });
  assert.ok(bad.has("1"));
  mergeRow(rows, bad, { ...r, sourceUpdated: new Date(3) });
  assert.equal(bad.size, 0);
  const catalog = [2026, 2027].map((y) => ({
    resource: { name: "MyLA311 Cases " + y, id: "1234-" + y },
  }));
  assert.deepEqual(partitions(catalog, 2026, 2027), ["1234-2027", "1234-2026"]);
  assert.throws(() => partitions(catalog, 2026, 2028));
  assert.equal(
    houstonPartitions(
      'href="https://hfdapp.houstontx.gov/311/311-CRIS-Public-Data-Extract-D365-YTD-compressed-2027.txt"',
    )[0].year,
    2027,
  );
});
test("429 and downtime retry bounded", async () => {
  let n = 0;
  const res = await download(
    "https://example.org",
    new AbortController().signal,
    async () => new Response("", { status: [429, 503, 200][n++] }),
    async () => {},
  );
  assert.equal(n, 3);
  assert.ok(res.ok);
  await assert.rejects(
    download(
      "https://example.org",
      new AbortController().signal,
      async () => {
        throw Error("offline");
      },
      async () => {},
    ),
  );
});
test("photos are bounded, auto-oriented and stripped of metadata", async () => {
  const input = sharp({
    create: { width: 2600, height: 1300, channels: 3, background: "red" },
  });
  for (const type of ["jpeg", "png", "webp"]) {
    const file = await input
      .clone()
      .toFormat(type)
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const photo = await encodePhoto(file);
    const meta = await sharp(photo.data).metadata();
    assert.equal(meta.format, "webp");
    assert.equal(meta.exif, undefined);
    assert.equal(Math.max(meta.width, meta.height), 1600);
    if (type === "jpeg") assert.equal(meta.height, 1600);
  }
  for (const bad of [
    Buffer.from("<svg/>"),
    Buffer.from("no"),
    Buffer.alloc(maxBytes + 1),
    Buffer.from([255, 216, 255]),
  ])
    await assert.rejects(encodePhoto(bad));
  await assert.rejects(
    readPhoto({
      headers: new Headers({ "content-length": "1" }),
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(Buffer.alloc(maxBytes));
          controller.enqueue(Buffer.of(1));
          controller.close();
        },
      }),
    }),
    (e) => e.status === 413,
  );
});
test("long publisher backoff defers the run without retrying early", async () => {
  let attempts = 0;
  await assert.rejects(
    download("https://example.org", new AbortController().signal, async () => {
      attempts++;
      return new Response(null, {
        status: 429,
        headers: { "Retry-After": "7200" },
      });
    }),
    (e) => e.retryAt > Date.now() + 7100000,
  );
  assert.equal(attempts, 1);
});

test("reject excessive image geometry before conversion", async () => {
  const image = await sharp({
    create: { width: 12001, height: 2, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  await assert.rejects(encodePhoto(image));
});
test("provider boundaries, malformed rows and response limits", async () => {
  const { checkedURL, boundedJSON } = await import("../src/lib/network.mjs");
  assert.throws(() => checkedURL("https://example.org/"));
  assert.throws(() => checkedURL("http://data.sf.gov/"));
  assert.throws(() => checkedURL("https://data.sf.gov:9443/"));
  assert.throws(() => checkedURL("https://data.sf.gov/", "census"));
  await assert.rejects(boundedJSON(new Response("[]"), 1));
  assert.equal(normalize("nyc", null), null);
  assert.equal(
    normalize("nyc", {
      descriptor: "Pothole",
      created_date: [],
      complaint_type: "Street Condition",
    }),
    null,
  );
});
test("production requires restricted settings", async () => {
  const { validateDeployment } = await import("../src/lib/config.mjs");
  assert.throws(() =>
    validateDeployment({
      NODE_ENV: "production",
      APP_ORIGIN: "https://example.org",
    }),
  );
  const local = { NODE_ENV: "production", APP_ORIGIN: "http://localhost:3148" };
  assert.throws(() => validateDeployment(local));
  const db = new URL("postgresql://runner@127.0.0.1/data");
  db.password = crypto.randomUUID();
  local.DATABASE_URL = db.href;
  assert.doesNotThrow(() => validateDeployment(local));
  const hosted = { ...local, APP_ORIGIN: "https://example.org" };
  assert.doesNotThrow(() => validateDeployment(hosted));
  for (const invalid of [
    { RATE_LIMIT_PERCENT: "101" },
    { LOCAL_ADMIN_PASSWORD: "fixture" },
    { APP_ORIGIN: "http://example.org" },
    { DATABASE_URL: db.href.replace("runner", "%70ostgres") },
    { DATABASE_URL: db.href.replace(db.password, "a".repeat(32)) },
  ])
    assert.throws(() => validateDeployment({ ...hosted, ...invalid }));
});
test("stream time and actual byte count are enforced independently", async () => {
  const { readBytes } = await import("../src/lib/body.mjs");
  const req = {
    headers: new Headers(),
    body: new ReadableStream({
      start(c) {
        c.enqueue(Buffer.alloc(16385));
        c.close();
      },
    }),
  };
  await assert.rejects(readBytes(req, 16384, 500), (e) => e.status === 413);
  await assert.rejects(
    readBytes({ ...req, body: new ReadableStream() }, 16384, 10),
    (e) => e.status === 408,
  );
});
