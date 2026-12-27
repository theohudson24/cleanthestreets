import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import pg from "pg";
import { query, viewportSQL } from "../src/lib/viewport.mjs";
import { cleanup } from "../scripts/cleanup.mjs";
import { randomUUID } from "node:crypto";
import { sync } from "../scripts/import.mjs";
const url = new URL(process.env.DATABASE_URL);
assert.ok(
  ["localhost", "127.0.0.1"].includes(url.hostname) &&
    url.pathname.endsWith("_test"),
);
const prisma = new PrismaClient();
const db = new pg.Client({ connectionString: url.href });
await db.connect();
try {
  await db.query("BEGIN");
  try {
    const owner = randomUUID(),
      first = randomUUID(),
      second = randomUUID();
    await db.query(
      `INSERT INTO "Photo"(id,owner,bytes,data,width,height,expires)
      VALUES($1,$3,1,$4,1,1,now()-interval '1 hour'),($2,$3,1,$4,1,1,now()+interval '1 hour')`,
      [first, second, owner, Buffer.of(1)],
    );
    await cleanup(db);
    assert.deepEqual(
      (await db.query('SELECT id FROM "Photo" WHERE owner=$1', [owner])).rows,
      [{ id: second }],
    );
    console.log("Expired photo cleanup passed");
  } finally {
    await db.query("ROLLBACK");
  }
  const check = async (tx, params = {}) => {
    const start = performance.now();
    const [result] = await tx.$queryRaw(
      viewportSQL(
        query.parse({
          south: "39",
          north: "40",
          west: "-106",
          east: "-104",
          zoom: "8",
          ...params,
        }),
      ),
    );
    assert.equal(
      result.pins.reduce((a, b) => a + (b.count || 1), 0),
      result.total,
    );
    console.log(
      result.total,
      result.pins.length,
      "pins",
      Math.round(performance.now() - start),
      "ms",
    );
    return result;
  };
  await prisma
    .$transaction(
      async (tx) => {
        let last = 0;
        for (const n of [28, 100, 1000, 10000]) {
          await tx.$executeRaw`INSERT INTO "Report" ("issueType",latitude,longitude,"updatedAt","createdAt") SELECT 'uneven_surface',39.58+random()*.23,-105.2+random()*.4,now(),now()-((i%80)*interval '1 day') FROM generate_series(${last + 1}::int,${n}::int) i`;
          const r = await check(tx, { category: "uneven_surface" });
          assert.equal(r.total, n);
          assert.equal(r.items.length, Math.min(n, 30));
          assert.ok(r.pins.length < 500);
          if (n === 28) assert.ok(r.items.at(-1).days >= 27);
          const small = await check(tx, {
            south: "39.6",
            north: "39.75",
            category: "uneven_surface",
            zoom: "15",
          });
          assert.equal(
            small.total,
            await tx.report.count({
              where: {
                issueType: "uneven_surface",
                latitude: { gte: 39.6, lte: 39.75 },
                longitude: { gte: -106, lte: -104 },
              },
            }),
          );
          last = n;
        }
        const older = await check(tx, {
          page: "334",
          category: "uneven_surface",
        });
        assert.equal(older.items.length, 10);
        throw Error("ROLLBACK fixtures");
      },
      { timeout: 40000 },
    )
    .catch((e) => {
      if (e.message !== "ROLLBACK fixtures") throw e;
    });
  const fixture = (status, reason = "", id = "A") => ({
    unique_key: id,
    latitude: 40.72,
    longitude: -74,
    created_date:
      new Date(Date.now() - 86400000 * 30).toISOString().slice(0, 10) +
      "T10:00:00",
    status,
    descriptor: "Pothole",
    complaint_type: "Street Condition",
    resolution_description: reason,
  });
  const rows = [fixture("Open")];
  const load = async (k, { accept }) => {
    rows.forEach((r) => accept(r));
    return new Date();
  };
  const run = () => sync(db, "nyc", { load, full: true });
  assert.equal((await run()).accepted, 1);
  const id = (
    await prisma.report.findFirst({
      where: { sourceKey: "nyc", externalId: "A" },
    })
  ).id;
  assert.equal((await run()).inserted, 0);
  const find = () => prisma.report.findUnique({ where: { id } });
  const nyc = {
    south: "40.69",
    north: "40.78",
    west: "-74.05",
    east: "-73.98",
    source: "nyc",
    zoom: "15",
  };
  rows[0] = fixture(
    "Open",
    "The Department of Transportation's work on this complaint is still in progress.",
  );
  await run();
  assert.equal((await find()).status, "in_progress");
  rows[0] = fixture(
    "Closed",
    "The Department of Transportation inspected this complaint and repaired the problem.",
  );
  await run();
  assert.equal((await find()).status, "fixed");
  assert.ok(!(await check(prisma, nyc)).items.some((r) => r.id === id));
  assert.ok(
    (await check(prisma, { ...nyc, status: "fixed" })).items.some(
      (r) => r.id === id,
    ),
  );
  rows.push(fixture("Open", "", "B"));
  await run();
  assert.equal((await find()).status, "fixed");
  assert.equal(
    await prisma.report.count({
      where: { sourceKey: "nyc", status: "reported" },
    }),
    1,
  );
  const prior = await prisma.source.findUnique({ where: { key: "nyc" } });
  await assert.rejects(
    sync(db, "nyc", {
      load: async (k, { accept }) => {
        accept(fixture("Open"));
        throw Error("partial");
      },
    }),
  );
  assert.equal((await find()).status, "fixed");
  assert.deepEqual(
    (await prisma.source.findUnique({ where: { key: "nyc" } })).watermark,
    prior.watermark,
  );
  const second = new pg.Client({ connectionString: url.href });
  await second.connect();
  try {
    await sync(db, "nyc", {
      load: async (k, opt) => {
        assert.ok((await sync(second, "nyc", { load })).busy);
        return load(k, opt);
      },
    });
  } finally {
    await second.end();
  }
  rows.splice(0, 1);
  assert.equal((await run()).missing, 1);
  assert.equal((await find()).status, "fixed");
  rows.push(fixture("Open"));
  await run();
  assert.equal((await find()).status, "reported");
  const active = await check(prisma, nyc);
  assert.equal(active.total, 2);
  assert.ok(active.items.every((r) => !r.confirmedAt));
  const uncovered = await check(prisma, { source: "nyc" });
  assert.equal(uncovered.coverage.length, 0);
  const empty = await check(prisma, { ...nyc, category: "failed_repair" });
  assert.equal(empty.total, 0);
  assert.equal(empty.coverage.length, 1);
  const staleTime = new Date(Date.now() - 86400000 * 4);
  await assert.rejects(sync(db, "nyc", { load: async () => staleTime }));
  const stale = await check(prisma, nyc);
  assert.equal(stale.total, 0);
  assert.equal(stale.coverage[0].stale, true);
  assert.equal((await check(prisma, { ...nyc, status: "all" })).total, 2);
  await run();
  assert.equal((await check(prisma, nyc)).total, 2);
  await prisma
    .$transaction(async (tx) => {
      const neighbor = await tx.report.create({
        data: {
          latitude: 40.72,
          longitude: -74,
          issueType: "pothole",
          status: "fixed",
        },
      });
      const combined = await check(tx, {
        ...nyc,
        source: undefined,
        status: "all",
      });
      assert.ok(
        combined.items.some(
          (r) => r.id === neighbor.id && r.status === "fixed",
        ),
      );
      assert.ok(
        combined.items.some((r) => r.id === id && r.status === "reported"),
      );
      throw Error("rollback neighbor");
    })
    .catch((e) => {
      if (e.message !== "rollback neighbor") throw e;
    });
  console.log(
    "Lifecycle, retry, advisory lock, idempotency, missing, recurrence passed",
  );
} finally {
  await db.end();
  await prisma.$disconnect();
}
