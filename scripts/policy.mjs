// Keep the corresponding service and licensing notes in docs/DEPENDENCIES.md.
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const allowedHosts = new Set(
  `localhost 127.0.0.1 www.w3.org
tile.openstreetmap.org www.openstreetmap.org www.geonames.org creativecommons.org geocoding.geo.census.gov
data.sandiego.gov seshat.datasd.org api.us.socrata.com data.sf.gov data.austintexas.gov data.cityofchicago.org data.cityofnewyork.us data.lacity.org services.arcgis.com www.arcgis.com
opendataphilly.org phl.carto.com hfdapp.houstontx.gov my311.houstontx.gov`.split(
    /\s+/,
  ),
);
const settings = new Set(
  `NODE_ENV NEXT_RUNTIME CHECKPOINT_DISABLE NPM_CONFIG_UPDATE_NOTIFIER NEXT_TELEMETRY_DISABLED POSTGRES_PASSWORD POSTGRES_DB POSTGRES_USER DATABASE_URL APP_ORIGIN TRUST_PROXY RATE_LIMIT_PERCENT COOKIE_SECURE SOURCES ACTIVE_DAYS VEHICLE_DAYS NEXT_PUBLIC_NEARBY_METERS NEXT_PUBLIC_NEARBY_DAYS NEXT_PUBLIC_SELF_HOSTED_TILES LOCAL_ADMIN_PASSWORD APP_URL MAP_URL DB_PORT APP_PORT COMPOSE_PROJECT_NAME HOURS_`.split(
    " ",
  ),
);
const direct = new Set(
  `@prisma/client bcryptjs csv-parse dotenv leaflet lucide-react luxon next pg react react-dom react-leaflet sharp topojson-client us-atlas zod @axe-core/playwright @eslint/eslintrc eslint eslint-config-next playwright postcss prettier prisma tailwindcss`.split(
    " ",
  ),
);
const requests = {
  "tests/measure.mjs": 1,
  "tests/security.mjs": 1,
  "scripts/fetch.mjs": 1,
  "scripts/local-smoke-test.js": 3,
  "src/lib/client/csrf.js": 2,
  "src/app/api/search/route.js": 1,
  "src/components/Workspace.js": 1,
  "src/components/Search.js": 1,
  "src/components/ReportForm.js": 1,
};
const read = (file) => readFileSync(file, "utf8");
const issues = [];
function review(file, code) {
  const problems = [];
  if (file.startsWith("src/")) {
    if (/\$(?:queryRaw|executeRaw)Unsafe\b|dangerouslySetInnerHTML/.test(code))
      problems.push("unsafe SQL or HTML");
    if (file.startsWith("src/app/api/")) {
      if (
        /export async function GET\(/.test(code) &&
        !code.includes("guardRead(")
      )
        problems.push("missing read guard");
      if (
        /export async function (POST|PATCH|DELETE)\(/.test(code) &&
        !code.includes("requireCsrf(")
      )
        problems.push("missing CSRF guard");
      if (/report\.findMany\(/.test(code) && !code.includes("take:"))
        problems.push("unbounded report listing");
    }
  }
  if (
    file !== "scripts/secrets.mjs" &&
    /api[-_]?key|x-app-token|access[-_]?token|client[-_]?secret|cloudinary|stadiamaps|mapbox|stripe|sentry_dsn|google-analytics|next\/font\/google/i.test(
      code,
    )
  )
    problems.push("external credential or provider");
  if (
    /(?:POSTGRES_PASSWORD|DATABASE_URL)[:=]\s*(?:password\b|postgresql:\/\/\w+:password@)/i.test(
      code,
    )
  )
    problems.push("default internal password");
  for (const [, host] of code.matchAll(
    /(?:https?:\/\/|["'`]\/\/|["'](?=data\.))([\w.-]+)/gi,
  )) {
    if (
      (file.startsWith("tests/") || file === "scripts/local-smoke-test.js") &&
      ["example.org", "evil"].includes(host)
    )
      continue;
    if (!allowedHosts.has(host.toLowerCase()))
      problems.push("unreviewed network host");
  }
  for (const [, key] of code.matchAll(
    /(?:process\.env(?:\.|\[["'])|import\.meta\.env\.|\$\{(?=[A-Z][A-Z_]+[:}])|\benv\(["'])([\w]+)/g,
  ))
    if (!settings.has(key)) problems.push("unknown environment variable");
  if (file.includes(".env") || /Dockerfile|compose.*ya?ml/.test(file)) {
    for (const [, key] of code.matchAll(
      /^\s*(?:(?:ARG|ENV) )?([A-Z][A-Z_0-9]+)\s*[:=]/gm,
    ))
      if (!settings.has(key)) problems.push("unreviewed configuration");
  }
  const calls =
    code.match(
      /\b(?:fetch|fetcher|WebSocket|EventSource|XMLHttpRequest|sendBeacon|(?:https?|axios)\.(?:get|request))\s*\(/g,
    ) || [];
  if (calls.length > (requests[file] || 0))
    problems.push("review new network call");
  return [...new Set(problems)];
}
function walk(dir = "") {
  for (const entry of readdirSync(dir || ".", { withFileTypes: true })) {
    const file = dir + entry.name;
    if (entry.isDirectory()) {
      if (
        ![
          ".git",
          ".next",
          "node_modules",
          "tmp",
          "dist",
          "coverage",
          "build",
          "out",
          ".cache",
          "secrets",
        ].includes(entry.name)
      )
        walk(file + "/");
    } else if (
      entry.isFile() &&
      file !== "scripts/policy.mjs" &&
      file !== "package-lock.json" &&
      /(?:\.(?:[cm]?[jt]sx?|css|scss|json|prisma|sql|toml|html?|svg|ya?ml|sh|ps1)|\.env.*example|Dockerfile)$/.test(
        file,
      )
    ) {
      for (const reason of review(file, read(file)))
        issues.push(file + " — " + reason);
    }
  }
}
const pkg = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json")).packages;
for (const group of [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
]) {
  for (const [name, version] of Object.entries(pkg[group] || {})) {
    if (!direct.has(name) || lock[""][group]?.[name] !== version)
      issues.push("Unreviewed package or version " + name);
  }
}
const digest = createHash("sha256").update(JSON.stringify(lock)).digest("hex");
if (
  digest !== "73c98812d4d45dc761ad0294d0fc59a86b6058c32989b92d20e82945311abc1b"
)
  issues.push("Review dependency tree change " + digest);
for (const item of Object.values(lock)) {
  if (item.resolved && !item.resolved.startsWith("https://registry.npmjs.org/"))
    issues.push("Unknown package registry");
}
for (const bad of [
  "https://new.invalid",
  "process.env.SERVICE_ID",
  "X-App-Token",
  "paidApiKey",
  "fetch(dynamic)",
  "NEW_SERVICE=abc",
  "POSTGRES_PASSWORD=password",
])
  assert.ok(review(".env.example", bad).length);
assert.equal(
  review(".env.example", "DATABASE_URL=internal\nLOCAL_ADMIN_PASSWORD=test")
    .length,
  0,
);
assert.ok(
  review("src/app/api/sample/route.js", "export async function GET(){}").length,
);
assert.ok(review("src/example.js", "db.report.$queryRawUnsafe(input)").length);
walk();
if (issues.length) {
  console.error(issues.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    "Dependency, network and credential policy passed for",
    Object.keys(lock).length - 1,
    "locked packages",
  );
