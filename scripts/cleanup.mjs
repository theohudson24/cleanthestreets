export async function cleanup(db) {
  await db.query(
    'DELETE FROM "Photo" WHERE "reportImageId" IS NULL AND expires<=now()',
  );
  for (const sql of [
    'DELETE FROM "Throttle" WHERE key IN (SELECT key FROM "Throttle" WHERE expires<=now() LIMIT 5000) AND expires<=now()',
    'DELETE FROM "Session" WHERE id IN (SELECT id FROM "Session" WHERE "expiresAt"<=now() LIMIT 1000) AND "expiresAt"<=now()',
  ])
    await db.query(sql);
}
