const baseUrl = process.env.APP_URL || "http://localhost:3000";

if (
  !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(baseUrl) ||
  !process.env.LOCAL_ADMIN_PASSWORD
)
  throw Error("Use a loopback test server and explicit LOCAL_ADMIN_PASSWORD");
function getSetCookieHeaders(response) {
  if (typeof response.headers.getSetCookie === "function") {
    return response.headers.getSetCookie();
  }

  const single = response.headers.get("set-cookie");
  return single ? [single] : [];
}

function updateCookieJar(cookieJar, response) {
  for (const header of getSetCookieHeaders(response)) {
    const [cookie] = header.split(";");
    const [name] = cookie.split("=");
    cookieJar.set(name, cookie);
  }
}

async function getCsrfToken(cookieJar) {
  const response = await fetch(`${baseUrl}/api/auth/csrf`, {
    method: "GET",
    headers: cookieJar.size
      ? { cookie: Array.from(cookieJar.values()).join("; ") }
      : undefined,
    redirect: "manual",
  });

  updateCookieJar(cookieJar, response);
  const data = await response.json();
  return data.csrfToken;
}

async function request(path, options = {}, cookieJar = new Map()) {
  const headers = new Headers(options.headers || {});
  const method = (options.method || "GET").toUpperCase();

  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    headers.set("origin", baseUrl);
    if (typeof options.body === "string")
      headers.set("content-type", "application/json");
    const csrfToken = await getCsrfToken(cookieJar);
    headers.set("x-csrf-token", csrfToken);
  }

  if (cookieJar.size) {
    headers.set("cookie", Array.from(cookieJar.values()).join("; "));
  }

  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    method,
    headers,
    redirect: "manual",
  });

  updateCookieJar(cookieJar, response);

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  return { response, data };
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

(async function main() {
  const freshPassword = () => crypto.randomUUID() + "Az1!";
  const initial = freshPassword(),
    changed = freshPassword();
  const uniqueEmail = `smoke-${Date.now()}@example.com`;
  const userCookies = new Map();
  const adminCookies = new Map();
  const attackerCookies = new Map();

  console.log(`Running local smoke test against ${baseUrl}`);

  const csrfBootstrap = await request("/api/auth/csrf", {}, userCookies);
  assert(csrfBootstrap.response.ok, "CSRF bootstrap failed");
  console.log("✓ csrf bootstrap");

  const adminCsrfBootstrap = await request("/api/auth/csrf", {}, adminCookies);
  assert(adminCsrfBootstrap.response.ok, "Admin CSRF bootstrap failed");

  const attackerCsrfBootstrap = await request(
    "/api/auth/csrf",
    {},
    attackerCookies,
  );
  assert(attackerCsrfBootstrap.response.ok, "Attacker CSRF bootstrap failed");

  const signup = await request(
    "/api/auth/signup",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: uniqueEmail,
        password: initial,
        displayName: "Smoke Test User",
      }),
    },
    userCookies,
  );

  assert(
    signup.response.status === 202 &&
      !signup.data.user &&
      !userCookies.has("cleanthestreets_session"),
    "Private registration failed",
  );
  const signin = await request(
    "/api/auth/signin",
    {
      method: "POST",
      body: JSON.stringify({ email: uniqueEmail, password: initial }),
    },
    userCookies,
  );
  assert(
    signin.response.ok && userCookies.has("cleanthestreets_session"),
    "Sign in after registration failed",
  );
  const session = await request("/api/auth/session", {}, userCookies);
  assert(session.response.ok, "Session lookup failed");
  assert(session.data.user?.email === uniqueEmail, "Session user mismatch");
  console.log("✓ auth session");

  const csrfFailure = await fetch(`${baseUrl}/api/profile`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      cookie: Array.from(userCookies.values()).join("; "),
    },
    body: JSON.stringify({
      displayName: "Blocked Update",
      bio: "",
      location: "",
      avatarUrl: "",
    }),
  });
  assert(
    csrfFailure.status === 403,
    "CSRF protection should reject missing token",
  );
  console.log("✓ csrf protection");

  const profile = await request("/api/profile", {}, userCookies);
  assert(profile.response.ok, "Profile fetch failed");
  assert(profile.data.email === uniqueEmail, "Profile email mismatch");
  console.log("✓ profile");

  const updatedProfile = await request(
    "/api/profile",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: "Smoke Test User Updated",
        bio: "Updated via smoke test",
        location: "Los Angeles, CA",
        avatarUrl: "",
      }),
    },
    userCookies,
  );
  assert(updatedProfile.response.ok, "Profile update failed");
  assert(
    updatedProfile.data.displayName === "Smoke Test User Updated",
    "Profile update did not persist",
  );
  console.log("✓ profile update");

  const invalidProfile = await request(
    "/api/profile",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: "A",
        bio: "",
        location: "",
        avatarUrl: "",
      }),
    },
    userCookies,
  );
  assert(
    invalidProfile.response.status === 400,
    "Profile validation should reject bad data",
  );
  console.log("✓ profile validation");

  const sharp = require("sharp");
  const image = await sharp({
    create: { width: 25, height: 32, channels: 3, background: "blue" },
  })
    .withMetadata()
    .png()
    .toBuffer();
  const upload = async (body) =>
    request("/api/uploads", { method: "POST", body }, userCookies);
  for (const bad of [Buffer.from("<svg/>"), Buffer.alloc(5242881)])
    assert(
      (await upload(bad)).response.status === 400,
      "invalid image accepted",
    );
  const pending = await upload(image);
  assert(pending.response.ok, "upload failed");
  const photoPath = "/api/photos/" + pending.data.id;
  assert(
    (await request(photoPath)).response.status === 404,
    "pending photo disclosed",
  );
  const createdReport = await request(
    "/api/reports",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        issueType: "pothole",
        description: "Smoke test pothole",
        images: [pending.data.id],
        latitude: 34.0522,
        longitude: -118.2437,
        severity: 2,
        address: "Smoke Test Ave",
      }),
    },
    userCookies,
  );
  assert(createdReport.response.status === 201, "Report creation failed");
  assert(
    createdReport.data.canEdit && !createdReport.data.user,
    "Created report was not attached to the session user",
  );
  assert(
    createdReport.data.imageUrls[0] === photoPath,
    "attached photo missing",
  );
  const published = await request(photoPath);
  assert(
    published.response.ok &&
      published.response.headers.get("content-type") === "image/webp",
    "published photo missing",
  );
  console.log("✓ report creation with optimized photo");

  for (const extra of [
    { issueType: "debris" },
    { latitude: 43.65, longitude: -79.38 },
    { images: [{ url: "https://example.org/photo" }] },
    { images: ["unowned"] },
    { images: [pending.data.id] },
  ]) {
    const bad = await request(
      "/api/reports",
      {
        method: "POST",
        body: JSON.stringify({
          issueType: "pothole",
          latitude: 34,
          longitude: -118,
          ...extra,
        }),
      },
      userCookies,
    );
    assert(
      bad.response.status === 400,
      "Reject bad report " + bad.response.status,
    );
  }
  for (const type of ["Still here", "Appears fixed"]) {
    const vote = await request(
      "/api/reports/" + createdReport.data.id + "/observations",
      { method: "POST", body: JSON.stringify({ type }) },
      userCookies,
    );
    assert(vote.response.ok, "Observation failed");
  }
  const detail = await request("/api/reports/" + createdReport.data.id);
  assert(
    detail.data.observations.length === 1 &&
      detail.data.status === "reported" &&
      !detail.data.userId,
    "Public observations",
  );
  const blocked = await request("/api/uploads", { method: "POST" });
  assert(blocked.response.status === 401, "Block anonymous upload");
  const imported = await request("/api/reports?limit=100&page=1");
  const external = imported.data.items.find((row) => row.sourceKey);
  if (external) {
    const forbidden = await request(
      "/api/reports/" + external.id,
      { method: "PATCH", body: JSON.stringify({ status: "fixed" }) },
      userCookies,
    );
    assert(
      forbidden.response.status === 403,
      "Imported reports must be immutable",
    );
  }
  const submissionId = crypto.randomUUID();
  const create = () =>
    request(
      "/api/reports",
      {
        method: "POST",
        body: JSON.stringify({
          submissionId,
          latitude: 34,
          longitude: -118,
          issueType: "cracked_pavement",
        }),
      },
      userCookies,
    );
  const attempts = await Promise.all([create(), create()]);
  assert(
    attempts[0].data.id && attempts[0].data.id === attempts[1].data.id,
    "Duplicate submission",
  );
  await request(
    "/api/reports/" + attempts[0].data.id,
    { method: "DELETE" },
    userCookies,
  );
  const invalidReport = await request(
    "/api/reports",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        issueType: "pothole",
        description: "Bad coordinates",
        latitude: 400,
        longitude: -118.2437,
      }),
    },
    userCookies,
  );
  assert(
    invalidReport.response.status === 400,
    "Report validation should reject bad coordinates",
  );
  console.log("✓ report validation");

  const updatedReport = await request(
    `/api/reports/${createdReport.data.id}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description: "Smoke test pothole updated",
        severity: 3,
      }),
    },
    userCookies,
  );
  assert(updatedReport.response.ok, "Report update failed");
  assert(
    updatedReport.data.severity === 3,
    "Report severity update did not persist",
  );
  console.log("✓ report update");

  const myReports = await request("/api/me/reports", {}, userCookies);
  assert(myReports.response.ok, "My reports fetch failed");
  assert(Array.isArray(myReports.data), "My reports response is not an array");
  assert(
    myReports.data.length >= 1,
    "Expected at least one report for session user",
  );
  console.log("✓ my reports");

  const publicReports = await request(
    "/api/reports?limit=5&page=1&issueType=pothole",
  );
  assert(publicReports.response.ok, "Public report listing failed");
  assert(
    Array.isArray(publicReports.data.items),
    "Public reports items missing",
  );
  assert(
    publicReports.data.pagination?.page === 1,
    "Pagination payload missing",
  );
  console.log("✓ report list pagination/filtering");

  const leaderboard = await request("/api/leaderboard?period=all");
  assert(leaderboard.response.ok, "Leaderboard fetch failed");
  assert(
    Array.isArray(leaderboard.data),
    "Leaderboard response is not an array",
  );
  console.log("✓ leaderboard");

  const adminSignin = await request(
    "/api/auth/signin",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "moderator@example.invalid",
        password: process.env.LOCAL_ADMIN_PASSWORD,
      }),
    },
    adminCookies,
  );
  assert(adminSignin.response.ok, "Admin signin failed");

  if (external) {
    const official = await request(
      "/api/reports/" + external.id,
      { method: "PATCH", body: JSON.stringify({ status: "fixed" }) },
      adminCookies,
    );
    assert(
      official.response.status === 403,
      "Admins cannot override official records",
    );
    for (const hidden of [true, false]) {
      const moderation = await request(
        "/api/reports/" + external.id,
        { method: "PATCH", body: JSON.stringify({ hidden }) },
        adminCookies,
      );
      assert(moderation.response.ok, "Hide or restore imported report");
      const visible = await request("/api/reports/" + external.id);
      if (!hidden)
        assert(
          !("hidden" in visible.data) &&
            !visible.data.events.some((e) =>
              ["Hidden", "Restored"].includes(e.action),
            ),
          "Private moderation history",
        );
      assert(
        visible.response.status === (hidden ? 404 : 200),
        "Imported visibility",
      );
    }
  }
  const otherCredentials = {
    email: "attacker-" + Date.now() + "@example.com",
    password: freshPassword(),
  };
  const attackerSignup = await request(
    "/api/auth/signup",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...otherCredentials,
        displayName: "Attacker User",
      }),
    },
    attackerCookies,
  );
  assert(attackerSignup.response.status === 202, "Second registration failed");
  const otherSignin = await request(
    "/api/auth/signin",
    { method: "POST", body: JSON.stringify(otherCredentials) },
    attackerCookies,
  );
  assert(otherSignin.response.ok, "Second sign in failed");

  const other = await upload(image);
  const theft = await request(
    "/api/reports",
    {
      method: "POST",
      body: JSON.stringify({
        latitude: 34,
        longitude: -118,
        issueType: "pothole",
        images: [other.data.id],
      }),
    },
    attackerCookies,
  );
  assert(theft.response.status === 400, "cross-account photo claim");
  for (const hidden of [true, false]) {
    const moderation = await request(
      "/api/reports/" + createdReport.data.id,
      { method: "PATCH", body: JSON.stringify({ hidden }) },
      adminCookies,
    );
    assert(
      moderation.response.ok &&
        (await request(photoPath)).response.status === (hidden ? 404 : 200),
      "photo visibility",
    );
  }
  console.log("✓ ownership, reuse and hidden photo access");
  const forbiddenDelete = await request(
    "/api/reports/" + createdReport.data.id,
    { method: "DELETE" },
    attackerCookies,
  );
  assert(
    forbiddenDelete.response.status === 403 &&
      (await request(photoPath)).response.ok,
    "Non-owner deleted photo",
  );
  const forbiddenUpdate = await request(
    `/api/reports/${createdReport.data.id}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "Unauthorized change" }),
    },
    attackerCookies,
  );
  assert(
    forbiddenUpdate.response.status === 403,
    "Non-owner update should be forbidden",
  );
  console.log("✓ authorization protection");

  const adminStatusUpdate = await request(
    `/api/reports/${createdReport.data.id}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "fixed" }),
    },
    adminCookies,
  );
  assert(adminStatusUpdate.response.ok, "Admin status update failed");
  assert(
    adminStatusUpdate.data.status === "fixed",
    "Admin status update did not persist",
  );
  console.log("✓ admin moderation");

  const password = await request(
    "/api/profile/password",
    {
      method: "PATCH",
      body: JSON.stringify({
        currentPassword: initial,
        newPassword: changed,
      }),
    },
    userCookies,
  );
  assert(password.response.ok, "Password change failed");
  const signout = await request(
    "/api/auth/signout",
    { method: "POST" },
    userCookies,
  );
  assert(signout.response.ok, "Signout failed");
  console.log("✓ signout");

  const postSignoutSession = await request(
    "/api/auth/session",
    {},
    userCookies,
  );
  assert(
    postSignoutSession.data.user === null,
    "Session should be cleared after signout",
  );
  console.log("✓ session cleared");

  const deleteAfterSignout = await request(
    `/api/reports/${createdReport.data.id}`,
    { method: "DELETE" },
    userCookies,
  );
  assert(
    deleteAfterSignout.response.status === 401,
    "Signed-out delete should be rejected",
  );
  console.log("✓ ownership protection");

  const login = await request(
    "/api/auth/signin",
    {
      method: "POST",
      body: JSON.stringify({
        email: uniqueEmail,
        password: changed,
      }),
    },
    userCookies,
  );
  assert(login.response.ok, "Updated password login failed");
  const deleted = await request(
    "/api/reports/" + createdReport.data.id,
    { method: "DELETE" },
    userCookies,
  );
  assert(deleted.response.ok, "Owner delete failed");
  assert(
    (await request(photoPath)).response.status === 404,
    "deleted photo still accessible",
  );
  const rateLimitEmail = `ratelimit-${Date.now()}@example.com`;
  let sawRateLimit = false;
  for (let attempt = 0; attempt < 11; attempt += 1) {
    const limitedResponse = await request(
      "/api/auth/signin",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: rateLimitEmail,
          password: freshPassword(),
        }),
      },
      attackerCookies,
    );

    if (limitedResponse.response.status === 429) {
      sawRateLimit = true;
      break;
    }
  }
  assert(
    sawRateLimit,
    "Rate limiting should trigger after repeated signin attempts",
  );
  console.log("✓ rate limiting");

  console.log("Local smoke test passed.");
})().catch((error) => {
  console.error("Local smoke test failed:", error.message);
  process.exit(1);
});
