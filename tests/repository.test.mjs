import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";

test("the index gate rejects private artifacts, changed templates and staged-only secrets without printing them", () => {
  const cwd = mkdtempSync(join(tmpdir(), "cts-index-"));
  // Never inherit the developer's index or work tree in the temporary repository.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)),
  );
  const git = (...args) =>
    execFileSync("git", args, { cwd, env, stdio: "pipe" });
  const canary = ["gh", "p_", randomBytes(20).toString("hex")].join("");
  const scan = (expected) => {
    const result = spawnSync(
      process.execPath,
      [resolve("scripts/secrets.mjs"), "--staged"],
      { cwd, env, encoding: "utf8" },
    );
    assert.ok(![result.stdout, result.stderr].join("").includes(canary));
    assert.equal(result.status, expected);
    assert.match(result.stdout, /index/);
  };
  try {
    git("init", "-q");
    copyFileSync(".env.example", join(cwd, ".env.example"));
    git("add", "--", ".env.example");
    scan(0);
    for (const [file, content] of [
      ["note", canary],
      ["encoded", Buffer.from(canary).toString("base64")],
      ["archive.dump", "synthetic"],
      [".env.local", "synthetic"],
      [".env.example", "POSTGRES_PASSWORD=fixture"],
    ]) {
      writeFileSync(join(cwd, file), content);
      git("add", "--", file);
      writeFileSync(join(cwd, file), "clean");
      scan(1);
      git("rm", "--cached", "-f", "--", file);
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
