// Local, count-only release checks. Never report matches, names, or Git stderr.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, existsSync, readdirSync, lstatSync } from "node:fs";
import { parse } from "dotenv";

const mode = process.argv[2] ?? "--audit";
const strict = ["--release", "--push"].includes(mode);
const git = (args, input) =>
  execFileSync(
    "git",
    [
      "--no-replace-objects",
      "-c",
      "safe.directory=" + process.cwd().replaceAll("\\", "/"),
      ...args,
    ],
    {
      input,
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 128 * 1024 * 1024,
    },
  );
const list = (...args) =>
  git(args)
    .toString()
    .split(/[\0\n]/)
    .filter(Boolean);
const report = {};
// Previously published synthetic smoke fixtures are still reported and block publication.
const historicalFixtures = new Set([
  "a9a0eefc5858c430f8320d0ac848af3f8394282d",
  "b77532dd7214264bdad2f27e5ae3baff16bf542d",
  "78ecb8a1a08129e585c7eec2deb4abecd258b3ff",
]);
const local = new Set();
let failed = false;
function mark(scope, key) {
  const row = (report[scope] ??= {
    scanned: 0,
    forbidden: 0,
    credentials: 0,
    defaults: 0,
    paths: 0,
    contacts: 0,
    template: 0,
    opaque: 0,
  });
  row[key]++;
  if (
    key !== "scanned" &&
    (scope !== "history" || strict || key === "credentials")
  )
    failed = true;
}
function forbidden(file) {
  if (
    file === ".env.example" ||
    /^prisma\/migrations\/[^/]+\/migration\.sql$/.test(file) ||
    /^src\/app\/api\/uploads\/(signature\/)?route\.js$/.test(file)
  )
    return false;
  return /(^|\/)(?:\.env[^/]*|\.npmrc|\.pgpass|\.netrc|id_rsa|id_ed25519|\.aws|\.ssh|\.codex|\.next|\.vscode|\.idea|tmp|temp|node_modules|coverage|pgdata|postgres-data|backups?|uploads?|private-media|secrets?|recovery|logs?|test-results|playwright-report|security-reports|\.auth)(\/|$)|\.(?:dump|backup|bak|pgdump|sql|sqlite3?|db|pem|crt|key|jks|pfx|p12|secret|log|har|heapsnapshot|sarif|webm|trace|zip|tar|gz|7z|rar)(?:\.|$)|[\x00-\x1f\\]/i.test(
    file,
  );
}
function inspect(scope, file, buf, oid, type) {
  mark(scope, "scanned");
  if (forbidden(file)) mark(scope, "forbidden");
  const text = buf.toString("utf8").replaceAll("\r\n", "\n");
  if (
    file === ".env.example" &&
    createHash("sha256").update(text).digest("hex") !==
      "e736574fc9f7ccbb5e7d244607b80617f3a9ad05c6fcc6758b6e445f1af3a4e6"
  )
    mark(scope, "template");
  const defaults = /postgres(?:ql)?:\/\/[^:\s]+:(?:password|postgres)@/i;
  if (defaults.test(text)) mark(scope, "defaults");
  const signature =
    /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|gh[pousr]_[\w]{30,}|github_pat_\w{30,}|xox[baprs]-[\w-]{16,}|\$2[aby]\$\d\d\$[./a-z0-9]{53}|\$argon2(?:id|i|d)\$v=|eyJ[\w-]{12,}\.[\w-]{12,}\.[\w-]{16,}|(?:cleanthestreets_session|cleanthestreets_csrf)=[a-f0-9]{64}|(?:postgres(?:ql)?|redis|mysql|mongodb|https?|smtps?|cloudinary):\/\/[^:\s/]+:[^\s/@$"']+@|(?<![\w-])(?:password|api[_-]?(?:key|secret)|access[_-]?token|private_key|client_secret|auth_secret|webhook_secret|signing_secret|secret_key|auth_token)["']?[ \t]*[:=][ \t]*(?:["'][\w/+.-]{16,}["']|[A-Za-z0-9_+/=-]{16,}(?=[ \t]*$))/im;
  const clean = text
    .replaceAll("GENERATE_LOCALLY", "")
    .replace(/postgres(?:ql)?:\/\/[^:\s]+:(?:password|postgres)@[^\s"']+/gi, "")
    .replace(/API_(KEY|SECRET)[ \t]*[:=][ \t]*["']?your-[a-z-]+/gi, "");
  if (
    signature.test(clean) ||
    [...local].some((s) => (scope === "history" ? clean : text).includes(s))
  )
    mark(
      scope,
      scope === "history" && historicalFixtures.has(oid)
        ? "defaults"
        : "credentials",
    );
  if (scope === "build") return;
  if (/(?:[a-z]:[\\/]+users[\\/]+|\/(?:home|Users)\/)[\w.-]+[\\/]/i.test(text))
    mark(scope, "paths");
  // Only omit GitHub's service mailbox in the actual Git committer header.
  // A blob named "commit" or a matching line in the message is still scanned.
  const contacts =
    type === "commit"
      ? text.replace(
          /^(tree [a-f0-9]+\n(?:parent [a-f0-9]+\n)*author [^\n]+\ncommitter GitHub <)noreply@github\.com(?=> \d+ [+-]\d{4}\n)/,
          "$1",
        )
      : text;
  if (
    [...contacts.matchAll(/[\w.+-]+@([\w.-]+\.[a-z]{2,})\b/gi)].some(
      ([, domain]) =>
        !/^(?:(?:users\.)?noreply\.github\.com|example\.(?:invalid|org|com)|test\.com)$/i.test(
          domain,
        ),
    )
  )
    mark(scope, "contacts");
  if (buf.includes(0)) {
    if (
      !/^(?:src\/app\/favicon\.ico|public\/(?:favicon\.ico|logo\d+\.png))$/.test(
        file,
      )
    )
      mark(scope, "opaque");
    return;
  }
  // Inspect unusual tokens and encoded credentials, ignoring pinned dependency integrity digests.
  const normalized = (
    file === "commit"
      ? text.replace(
          /^gpgsig -----BEGIN PGP SIGNATURE-----[\s\S]*?^ -----END PGP SIGNATURE-----$/gm,
          "",
        )
      : text
  ).replace(/"integrity":\s*"sha(?:1|256|512)-[A-Za-z0-9+/=]+"/g, "");
  for (const [word] of normalized.matchAll(/[A-Za-z0-9+/_=-]{36,}/g)) {
    if (word.length > 8192) {
      mark(scope, "opaque");
      break;
    }
    const decoded = Buffer.from(word, "base64").toString();
    const freq = new Map();
    for (const c of word) freq.set(c, (freq.get(c) || 0) + 1);
    const entropy = [...freq.values()].reduce(
      (n, count) => n - (count / word.length) * Math.log2(count / word.length),
      0,
    );
    if (
      signature.test(decoded) ||
      (entropy > 4.8 &&
        word !==
          "gov/311/311-CRIS-Public-Data-Extract-D365-YTD-compressed-2027")
    ) {
      mark(scope, "opaque");
      break;
    }
  }
}
function batch(scope, files) {
  if (!files.length) return;
  const data = git(
    ["cat-file", "--batch"],
    files.map(([id]) => id + "\n").join(""),
  );
  let offset = 0;
  for (const [id, file] of files) {
    const end = data.indexOf(10, offset);
    const [oid, type, size] = data.toString("ascii", offset, end).split(" ");
    offset = end + 1;
    if (
      oid !== id ||
      !["blob", "commit", "tag"].includes(type) ||
      !/^\d+$/.test(size) ||
      data[offset + Number(size)] !== 10
    )
      throw Error();
    inspect(scope, file, data.subarray(offset, offset + Number(size)), id, type);
    offset += Number(size) + 1;
  }
  if (offset !== data.length) throw Error();
}
function entries(args) {
  return git(args)
    .toString()
    .split("\0")
    .filter(Boolean)
    .map((line) => {
      const match =
        /^100(?:644|755) (?:blob )?([0-9a-f]+)(?: 0)?\t([\s\S]+)$/.exec(line);
      if (!match) throw Error();
      return match.slice(1);
    });
}
// A retirement needs an explicit local lease and a verified private archive.
// Scan the archived branch as well as every commit being sent.
function archivedBranch(source, target, previous) {
  if (
    source !== "(delete)" ||
    !/^refs\/heads\/[a-z0-9-]+$/.test(target) ||
    target === "refs/heads/main" ||
    !/^[a-f0-9]{40}$/.test(previous) ||
    /^0+$/.test(previous)
  )
    throw Error();
  const name = target.slice("refs/heads/".length);
  const setting = (key) =>
    git(["config", "--local", "--get", "retire." + name + "." + key])
      .toString()
      .trim();
  if (setting("lease") !== previous) throw Error();
  const archive = setting("bundle");
  const local = list("rev-parse", "--verify", target)[0];
  git(["bundle", "verify", archive]);
  const heads = list("bundle", "list-heads", archive);
  if (heads.length !== 1 || heads[0] !== local + " " + target) throw Error();
  return local;
}
function history() {
  if (list("rev-parse", "--is-shallow-repository")[0] !== "false")
    throw Error();
  let refs = ["--all", "HEAD"];
  if (mode === "--push") {
    refs = [];
    for (const line of readFileSync(0, "utf8").trim().split("\n")) {
      const [source, id, target, previous] = line.split(" ");
      if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id)) throw Error();
      refs.push(
        /^0+$/.test(id) ? archivedBranch(source, target, previous) : id,
      );
    }
  }
  const files = new Map();
  for (const id of list("rev-list", ...refs)) {
    files.set(id, [id, "commit"]);
    for (const [oid, file] of entries(["ls-tree", "-rz", id]))
      files.set(oid + ":" + file, [oid, file]);
  }
  const objects = list("rev-list", "--objects", "--no-object-names", ...refs);
  const types = git(
    ["cat-file", "--batch-check=%(objectname) %(objecttype)"],
    objects.join("\n") + "\n",
  )
    .toString()
    .trim()
    .split("\n");
  const seen = new Set([...files.values()].map(([id]) => id));
  for (const line of types) {
    const [id, type] = line.split(" ");
    if (type === "tag") files.set(id, [id, "tag"]);
    else if (type !== "tree" && !seen.has(id)) throw Error();
  }
  batch("history", [...files.values()]);
}
try {
  if (!["--audit", "--staged", "--release", "--push"].includes(mode))
    throw Error();
  for (const f of [
    ".env",
    ".env.local",
    ".env.production",
    ".env.production.local",
  ]) {
    if (!existsSync(f)) continue;
    for (const [k, v] of Object.entries(parse(readFileSync(f)))) {
      if (v.length >= 12 && /password|secret|token|database_url/i.test(k))
        local.add(v);
      if (k === "DATABASE_URL") {
        const pw = decodeURIComponent(new URL(v).password);
        if (pw.length >= 12) local.add(pw);
      }
    }
  }
  if (mode !== "--staged") {
    for (const file of git(["ls-files", "-co", "--exclude-standard", "-z"])
      .toString()
      .split("\0")
      .filter(Boolean)) {
      if (!existsSync(file)) continue;
      const stat = lstatSync(file);
      if (!stat.isFile() || stat.size > 16 * 1024 * 1024) throw Error();
      inspect("workspace", file, readFileSync(file));
    }
    for (const folder of [".next/static", ".next/server"]) {
      if (existsSync(folder))
        for (const name of readdirSync(folder, { recursive: true })) {
          const file = folder + "/" + name;
          if (lstatSync(file).isFile())
            inspect("build", "asset", readFileSync(file));
        }
    }
    history();
  }
  if (mode !== "--audit")
    batch("index", entries(["ls-files", "--stage", "-z"]));
  console.table(report);
  if (failed) process.exitCode = 1;
} catch {
  console.error(
    "Repository scan incomplete. Check Git access, object sizes, file types and local configuration.",
  );
  process.exitCode = 1;
}
