// Only run against the isolated test app and test database in docs/QA.md.
import { request } from "playwright";
import { randomUUID, createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import assert from "node:assert/strict";
const origin = "http://localhost:3148";
const url = new URL(process.env.DATABASE_URL);
assert.ok(
  url.hostname === "127.0.0.1" &&
    ["/cts_security_test", "/cts_security_final_test"].includes(url.pathname) &&
    process.env.APP_ORIGIN === origin,
);
const db = new PrismaClient();
const ctx = await request.newContext({ baseURL: origin });
const second = await request.newContext({ baseURL: origin });
const expectStatus = (response, status) =>
  assert.equal(response.status(), status, new URL(response.url()).pathname);
const key = createHash("sha256").update("search:shared").digest("hex");
async function post(client, path, data, headers = {}, method = "POST") {
  const token = (await (await client.get("/api/auth/csrf")).json()).csrfToken;
  return client.fetch(path, {
    method,
    data,
    headers: {
      origin,
      "x-csrf-token": token,
      "Content-Type": "application/json",
      ...headers,
    },
  });
}
async function session(client) {
  const cookies = (await client.storageState()).cookies;
  const cookie = cookies.find((c) => c.name === "cleanthestreets_session");
  assert.ok(cookie?.httpOnly && cookie.secure && cookie.sameSite === "Lax");
  return cookie.value;
}
try {
  const search = "/api/search?q=92101";
  if (!process.argv.includes("--resume")) {
    const first = await ctx.get("/");
    const csp = first.headers()["content-security-policy"];
    assert.match(csp, /script-src 'self' 'nonce-/);
    assert.doesNotMatch(csp, /script-src[^;]*unsafe/);
    assert.notEqual(
      csp,
      (await ctx.get("/")).headers()["content-security-policy"],
    );
    assert.equal(first.headers()["x-frame-options"], "DENY");
    expectStatus(await ctx.get("/api/profile"), 401);
    expectStatus(await ctx.get("/api/me/reports"), 401);
    expectStatus(
      await ctx.get("/api/profile", {
        headers: { cookie: "cleanthestreets_session=invalid" },
      }),
      401,
    );
    expectStatus(await ctx.get("/api/map?zoom=4"), 400);
    expectStatus(
      await ctx.get("/api/map?zoom=4&north=91&west=-180&east=180&south=-90"),
      400,
    );
    expectStatus(await ctx.get("/api/reports?limit=1000"), 400);
    expectStatus(await ctx.get("/api/reports?limit=1&limit=2"), 400);
    expectStatus(await ctx.get("/api/sync"), 404);
    const credentials = {
      email: randomUUID() + "@example.invalid",
      password: randomUUID() + "aA1!",
    };
    const account = { ...credentials, displayName: "Fixture" };
    expectStatus(
      await post(ctx, "/api/auth/signup", account, { "x-csrf-token": "bad" }),
      403,
    );
    expectStatus(
      await post(ctx, "/api/auth/signup", account, {
        origin: "https://example.org",
      }),
      403,
    );
    expectStatus(
      await post(ctx, "/api/auth/signup", { ...account, role: "admin" }),
      400,
    );
    const register = async (client, data) => {
      const start = performance.now();
      const result = await post(client, "/api/auth/signup", data);
      const elapsed = performance.now() - start;
      expectStatus(result, 202);
      assert.ok(elapsed >= 490);
      assert.ok(!result.headers()["set-cookie"]);
      assert.match(result.headers()["cache-control"], /no-store/);
      const payload = await result.json();
      assert.deepEqual(Object.keys(payload), ["message"]);
      assert.ok(!payload.message.includes(data.email));
      expectStatus(await client.get("/api/profile"), 401);
      return { payload, elapsed: Math.round(elapsed) };
    };
    const created = await register(ctx, account);
    const duplicate = await register(second, {
      ...account,
      email: account.email.toUpperCase(),
      password: randomUUID() + "aA1!",
      displayName: "Different",
    });
    assert.deepEqual(created.payload, duplicate.payload);
    console.log("Registration times (ms)", created.elapsed, duplicate.elapsed);
    const login = await post(ctx, "/api/auth/signin", credentials);
    expectStatus(login, 200);
    const { user } = await login.json();
    assert.equal(user.displayName, account.displayName);
    assert.equal(user.role, "user");
    const own = await ctx.get("/api/profile");
    assert.match(own.headers()["cache-control"], /no-store/);
    assert.ok(!("passwordHash" in (await own.json())));
    expectStatus(
      await post(
        ctx,
        "/api/profile",
        { ...account, role: "admin" },
        {},
        "PATCH",
      ),
      400,
    );
    expectStatus(await post(ctx, "/api/reports", "{"), 400);
    expectStatus(
      await post(ctx, "/api/reports", { description: "x".repeat(17000) }),
      413,
    );
    expectStatus(
      await post(ctx, "/api/reports", {
        issueType: "pothole",
        latitude: 34,
        longitude: -118,
        userId: user.id,
      }),
      400,
    );
    const initial = await session(ctx);
    expectStatus(await post(second, "/api/auth/signin", credentials), 200);
    assert.ok(initial !== (await session(second)));
    expectStatus(
      await post(
        ctx,
        "/api/profile/password",
        {
          currentPassword: credentials.password,
          newPassword: randomUUID() + "bB2!",
        },
        {},
        "PATCH",
      ),
      200,
    );
    expectStatus(await second.get("/api/profile"), 401);
    assert.ok(initial !== (await session(ctx)));
    expectStatus(
      await second.get("/api/profile", {
        headers: { cookie: "cleanthestreets_session=" + initial },
      }),
      401,
    );
    expectStatus(await ctx.get("/api/profile"), 200);
    const report = {
      issueType: "pothole",
      latitude: 34.123,
      longitude: -118.123,
      submissionId: randomUUID(),
    };
    const attempts = await Promise.all([
      post(ctx, "/api/reports", report),
      post(ctx, "/api/reports", report),
    ]);
    attempts.forEach((r) => expectStatus(r, 201));
    const id = (await attempts[0].json()).id;
    assert.equal((await attempts[1].json()).id, id);
    const path = "/api/reports/" + id;
    const observations = await Promise.all(
      [1, 2].map(() =>
        post(ctx, path + "/observations", { type: "Still here" }),
      ),
    );
    observations.forEach((r) => expectStatus(r, 200));
    assert.equal(
      await db.observation.count({ where: { reportId: id, userId: user.id } }),
      1,
    );
    assert.equal(
      await db.reportEvent.count({ where: { reportId: id, actor: user.id } }),
      1,
    );
    const publicData = await (await second.get(path)).json();
    for (const field of [
      "email",
      "passwordHash",
      "userId",
      "role",
      "sessionTokenHash",
      "hidden",
      "user",
      "images",
    ])
      assert.ok(!(field in publicData));
    await db.session.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(0) },
    });
    expectStatus(await ctx.get("/api/profile"), 401);
    console.log(
      "Headers, auth, schema, privacy, duplicate and expiration checks passed",
    );
    await db.throttle.updateMany({
      where: { key },
      data: { expires: new Date(0) },
    });
    const burst = await Promise.all(
      Array.from({ length: 24 }, (_, i) =>
        ctx.get(search, {
          headers: {
            "x-real-ip": "192.0.2." + (i + 1),
            "x-forwarded-for": "192.0.2." + (i + 1),
          },
        }),
      ),
    );
    assert.equal(burst.filter((r) => r.ok()).length, 20);
    assert.equal(
      burst.filter(
        (r) => r.status() === 429 && Number(r.headers()["retry-after"]) >= 1,
      ).length,
      4,
    );
    console.log(
      "Concurrent read limit passed. Restart then run with --resume within 60 seconds.",
    );
  } else {
    expectStatus(await ctx.get(search), 429);
    await db.throttle.update({
      where: { key },
      data: { expires: new Date(0) },
    });
    expectStatus(await ctx.get(search), 200);
    console.log("Restart persistence and expiration passed");
  }
} finally {
  await ctx.dispose();
  await second.dispose();
  await db.$disconnect();
}
