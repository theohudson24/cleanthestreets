import pg from "pg";
// Prisma DateTime is UTC in PostgreSQL timestamp without time zone.
pg.types.setTypeParser(1114, (value) => new Date(value + "Z"));
import { sources, normalize, mergeRow } from "./sources.mjs";
import { collect } from "./fetch.mjs";
import { day } from "../src/lib/road.mjs";
export async function sync(
  db,
  key,
  { dry = false, full = false, worker = false, load = collect } = {},
) {
  const s = sources[key];
  if (!Object.hasOwn(sources, key) || !s || s.blocked)
    throw Error(s?.blocked || "Unknown source");
  const q = async (sql, args) => (await db.query(sql, args)).rows;
  if (
    !(
      await q("SELECT pg_try_advisory_lock(hashtext($1)) held", ["cts:" + key])
    )[0].held
  )
    return { busy: true };
  let run;
  try {
    const [prior] = await q('SELECT * FROM "Source" WHERE key=$1', [key]);
    const [last] = await q(
      'SELECT stats FROM "SyncRun" WHERE "sourceKey"=$1 ORDER BY started DESC LIMIT 1',
      [key],
    );
    if (last?.stats?.retryAt > Date.now()) {
      if (worker) return { skipped: true };
      throw Error("Wait for publisher Retry-After");
    }
    const cadence = Number(
      process.env["HOURS_" + key.toUpperCase()] || s.cadence,
    );
    if (!Number.isFinite(cadence) || cadence < s.cadence)
      throw Error("Invalid interval");
    if (
      worker &&
      prior?.attempted &&
      Date.now() - prior.attempted <
        (prior.health === "ok" ? cadence : 1) * 3600000
    )
      return { skipped: true };
    if (!dry) {
      // Holding the per-source lock means no previous run is still active.
      await q(
        'UPDATE "SyncRun" SET finished=now(),error=$2 WHERE "sourceKey"=$1 AND finished IS NULL',
        [key, "Interrupted"],
      );

      await q(
        `INSERT INTO "Source"(key,name,kind,dataset,license,bounds,cadence,tolerance,attempted)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,now()) ON CONFLICT(key) DO UPDATE SET attempted=now(),cadence=excluded.cadence,tolerance=excluded.tolerance,bounds=excluded.bounds,license=excluded.license,dataset=excluded.dataset`,
        [
          key,
          s.name,
          s.kind,
          s.dataset,
          s.license,
          JSON.stringify(s.bounds),
          cadence,
          s.tolerance,
        ],
      );
      run = (
        await q('INSERT INTO "SyncRun"("sourceKey") VALUES($1) RETURNING id', [
          key,
        ])
      )[0].id;
    }
    const [{ oldest, reconciled }] = await q(
      `SELECT min("createdAt") oldest,(SELECT max(finished) FROM "SyncRun" WHERE "sourceKey"=$1 AND stats->>'full'='true' AND error IS NULL) reconciled FROM "Report" WHERE "sourceKey"=$1`,
      [key],
    );
    full =
      full ||
      !prior?.watermark ||
      !reconciled ||
      Date.now() - reconciled >= 6 * day ||
      ["waymo", "sd", "sea"].includes(key);
    const since = new Date(
      Math.min(oldest ? +oldest : Infinity, Date.now() - 93 * day),
    )
      .toISOString()
      .slice(0, 10);
    const start = oldest
      ? new Date(+oldest - day).toISOString().slice(0, 10)
      : since;
    const rows = new Map(),
      conflicts = new Set();
    const stats = {
      full,
      outsideWindow: 0,
      fetched: 0,
      missingCoordinates: 0,
      rejected: 0,
      repeated: 0,
      accepted: 0,
      updated: 0,
      inserted: 0,
      missing: 0,
      statuses: {},
    };
    const signal = AbortSignal.timeout(480000);
    const published = await load(key, {
      since: start,
      watermark: full ? null : prior.watermark,
      signal,
      accept: (r, dataset) => {
        if (++stats.fetched > 175000) throw Error("Row budget exceeded");
        const row = normalize(key, r, dataset);
        if (!row) {
          if (key === "nyc" && (!r?.latitude || !r?.longitude))
            stats.missingCoordinates++;
          stats.rejected++;
          return;
        }
        if (+row.createdAt < Date.parse(since)) {
          stats.outsideWindow++;
          return;
        }
        if (rows.has(row.externalId)) stats.repeated++;
        mergeRow(rows, conflicts, row);
      },
    });
    signal.throwIfAborted();
    for (const id of conflicts) {
      rows.delete(id);
      stats.rejected++;
    }
    stats.accepted = rows.size;
    if (
      !(published instanceof Date) ||
      !Number.isFinite(+published) ||
      +published > Date.now() + 300000 ||
      Date.now() - published > s.tolerance * 3600000 ||
      prior?.published > published
    )
      throw Error("Stale publication " + published);
    if (
      (full && !rows.size) ||
      stats.rejected - stats.missingCoordinates >
        Math.max(5, stats.fetched * 0.15)
    )
      throw Error("Quality gate: " + JSON.stringify(stats));
    for (const row of rows.values()) {
      stats.statuses[row.status] = (stats.statuses[row.status] || 0) + 1;
      if (!stats.latest || row.createdAt > stats.latest)
        stats.latest = row.createdAt;
    }
    if (dry) return { ...stats, published };
    await q("BEGIN");
    await q("SET LOCAL statement_timeout='30s'");
    await q('CREATE TEMP TABLE incoming (LIKE "Report") ON COMMIT DROP');
    const all = [...rows.values()];
    if (all.length) {
      const columns = Object.keys(all[0])
        .map((k) => '"' + k + '"')
        .join(",");
      for (let i = 0; i < all.length; i += 2000) {
        signal.throwIfAborted();
        await q(
          `INSERT INTO incoming(id,${columns},"updatedAt",hidden) SELECT 0,${columns},now(),false FROM json_populate_recordset(null::"Report",$1::json)`,
          [JSON.stringify(all.slice(i, i + 2000))],
        );
      }
      await q('CREATE INDEX ON incoming("externalId")');
      const [counts] = await q(`WITH changed AS (
 INSERT INTO "Report" AS r (${columns},"lastSeen","updatedAt")
 SELECT ${columns},now(),now() FROM incoming
 ON CONFLICT ("sourceKey","externalId") DO UPDATE SET
 ${Object.keys(all[0])
   .map((k) => '"' + k + '"=excluded."' + k + '"')
   .join(",")},"lastSeen"=now(),"updatedAt"=now()
 WHERE (r.status,r."requestStatus",r."sourceUpdated",r."sourceClosed",r.latitude,r.longitude,r."issueType",r.address,r.resolution,r."parentId",r.confidence,r.reliability,r."createdAt") IS DISTINCT FROM
 (excluded.status,excluded."requestStatus",excluded."sourceUpdated",excluded."sourceClosed",excluded.latitude,excluded.longitude,excluded."issueType",excluded.address,excluded.resolution,excluded."parentId",excluded.confidence,excluded.reliability,excluded."createdAt")
 AND (r."sourceUpdated" IS NULL OR excluded."sourceUpdated" IS NULL OR excluded."sourceUpdated">=r."sourceUpdated")
 RETURNING id,status,"requestStatus",resolution,(xmax=0) inserted
 ), history AS (
 INSERT INTO "ReportEvent" ("reportId",action,evidence)
 SELECT id,status::text,concat_ws(' · ',"requestStatus",resolution) FROM changed)
 SELECT count(*) filter(where inserted)::int inserted,count(*) filter(where not inserted)::int updated FROM changed`);
      Object.assign(stats, counts);
      await q(
        `UPDATE "Report" r SET "lastSeen"=now() FROM incoming i WHERE r."sourceKey"=$1 AND r."externalId"=i."externalId" AND r."lastSeen"<now()`,
        [key],
      );
      if (full) {
        stats.missing = (
          await q(
            `SELECT count(*)::int n FROM "Report" r WHERE r."sourceKey"=$1 AND NOT EXISTS (SELECT FROM incoming i WHERE i."externalId"=r."externalId")`,
            [key],
          )
        )[0].n;
        if (stats.missing > Math.max(100, rows.size * 0.2))
          throw Error("Unexpected snapshot shrink");
        if (!stats.rejected && key === "waymo")
          await q(
            `WITH expired AS (UPDATE "Report" r SET status='unknown',"updatedAt"=now() WHERE r."sourceKey"=$1 AND status='possible' AND NOT EXISTS(SELECT FROM incoming i WHERE i."externalId"=r."externalId") RETURNING id) INSERT INTO "ReportEvent"("reportId",action) SELECT id,'Absent from vehicle log' FROM expired`,
            [key],
          );
      }
    }
    await q(
      `UPDATE "Source" SET success=now(),published=$2,watermark=$2,health='ok',enabled=true WHERE key=$1`,
      [key, published.toISOString()],
    );
    await q('UPDATE "SyncRun" SET finished=now(),stats=$2 WHERE id=$1', [
      run,
      stats,
    ]);
    await q("COMMIT");
    return { ...stats, published };
  } catch (e) {
    await q("ROLLBACK");
    if (run) {
      await q(
        'UPDATE "SyncRun" SET finished=now(),error=$2,stats=$3 WHERE id=$1',
        [
          run,
          e.retryAt
            ? "Publisher backoff"
            : e.message?.startsWith("Stale")
              ? "Stale release"
              : "Import failed",
          e.retryAt ? { retryAt: e.retryAt } : null,
        ],
      );
      await q('UPDATE "Source" SET health=$2 WHERE key=$1', [
        key,
        e.message?.startsWith("Stale") ? "stale" : "error",
      ]);
    }
    throw e;
  } finally {
    await q("SELECT pg_advisory_unlock(hashtext($1))", ["cts:" + key]);
  }
}
