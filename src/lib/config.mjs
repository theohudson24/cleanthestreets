export function isLocal(origin = process.env.APP_ORIGIN) {
  return /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(
    origin || "",
  );
}
export function validateDeployment(env) {
  if (!/^(?:[1-9]\d?|100)$/.test(env.RATE_LIMIT_PERCENT ?? "100"))
    throw Error("Invalid rate budget.");
  if (env.NODE_ENV !== "production") return;
  const local = isLocal(env.APP_ORIGIN);
  let app, db, role, password, database;
  try {
    app = new URL(env.APP_ORIGIN);
    db = new URL(env.DATABASE_URL);
    role = decodeURIComponent(db.username);
    password = decodeURIComponent(db.password);
    database = decodeURIComponent(db.pathname);
  } catch {
    throw Error(
      "Configure a canonical HTTPS APP_ORIGIN and private PostgreSQL connection.",
    );
  }
  if (
    app.origin !== env.APP_ORIGIN ||
    (!local && app.protocol !== "https:") ||
    !/^postgres(ql)?:$/.test(db.protocol) ||
    !db.hostname ||
    !role ||
    !/^\/[^/]+$/.test(database) ||
    db.hash ||
    password.length < 24 ||
    new Set(password).size < 8 ||
    /password|generate_locally|change.?me/i.test(password) ||
    env.LOCAL_ADMIN_PASSWORD ||
    (local
      ? !["localhost", "127.0.0.1", "db"].includes(db.hostname)
      : /^postgres$/i.test(role) || /_(dev|test)$/i.test(database))
  )
    throw Error(
      "Unsafe public configuration. Use a dedicated database, restricted role and strong credential.",
    );
}
export function testIdentity(email) {
  return (
    !isLocal() &&
    process.env.NODE_ENV === "production" &&
    /(?:@example\.(invalid|com)|^(?:test|admin)@test\.com)$/i.test(email)
  );
}
