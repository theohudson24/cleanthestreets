import { cleanup } from "./cleanup.mjs";
import pg from "pg";
import dotenv from "dotenv";
import { setTimeout as wait } from "node:timers/promises";
import { sync } from "./import.mjs";
import { sources } from "./sources.mjs";
dotenv.config({ path: ".env.local" });
dotenv.config();
const args = process.argv.slice(2),
  has = (x) => args.includes("--" + x);
const keys = (args.find((x) => !x.startsWith("-")) ?? process.env.SOURCES ?? "")
  .split(",")
  .filter(Boolean);
const worker = has("worker"),
  recurring = worker && !has("once");
async function tick() {
  const db = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 8000,
    lock_timeout: 5000,
    statement_timeout: 60000,
  });
  await db.connect();
  try {
    if ((worker && !has("dry-run")) || has("cleanup")) {
      await cleanup(db).catch((e) =>
        console.error("Worker operation failed", e.code || "check database"),
      );
      if (has("cleanup")) return;
    }
    if (has("health")) {
      console.table(
        (
          await db.query(
            `SELECT key,enabled,health,success,published,now()-least(published,success)>tolerance*interval '1 hour' stale,(SELECT count(*) FROM "Report" WHERE "sourceKey"=key) records FROM "Source"`,
          )
        ).rows,
      );
      for (const [key, s] of Object.entries(sources))
        if (s.blocked) console.log(key, s.blocked);
      return;
    }
    if (has("disable")) {
      await db.query('UPDATE "Source" SET enabled=false WHERE key=ANY($1)', [
        keys,
      ]);
      return;
    }
    if (!keys.length && worker) return;
    if (!keys.length)
      throw Error("Set SOURCES or supply comma-separated keys.");
    for (const key of keys) {
      try {
        const stats = await sync(db, key, {
          worker,
          full: has("full"),
          dry: has("dry-run"),
        });
        if (!stats.skipped) console.log(key, JSON.stringify(stats));
      } catch (e) {
        console.error(key, "sync failed", e.code || "inspect SyncRun");
        if (!recurring) process.exitCode = 1;
      }
    }
  } finally {
    await db.end();
  }
}
do {
  try {
    await tick();
  } catch (e) {
    console.error(
      "Worker connection or configuration failed",
      e.code || "inspect environment",
    );
    if (!recurring) process.exitCode = 1;
  }
  if (recurring) await wait(900000);
} while (recurring);
