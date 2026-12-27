import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";

test("only the GitHub committer header can use the service mailbox", () => {
  const cwd = mkdtempSync(join(tmpdir(), "cts-committer-"));
  const mailbox = ["noreply", "github.com"].join("@");
  const env = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)),
    ),
    GIT_AUTHOR_NAME: "Fixture",
    GIT_AUTHOR_EMAIL: "fixture@example.invalid",
    GIT_COMMITTER_NAME: "GitHub",
    GIT_COMMITTER_EMAIL: mailbox,
  };
  const git = (...args) =>
    execFileSync("git", args, {
      cwd, env, stdio: "pipe", encoding: "utf8",
    }).trim();
  try {
    git("init", "-q");
    const tree = git("write-tree");
    const scan = (expected, message = "fixture", snapshot = tree) => {
      const id = git("commit-tree", snapshot, "-m", message);
      const ref = "refs/heads/fixture";
      const result = spawnSync(
        process.execPath,
        [resolve("scripts/secrets.mjs"), "--push"],
        {
          cwd, env, encoding: "utf8",
          input: [ref, id, ref, "0".repeat(id.length)].join(" ") + "\n",
        },
      );
      assert.equal(result.status, expected);
      assert.match(result.stdout, /history/);
      assert.ok(!result.stdout.includes(mailbox));
    };
    scan(0);
    const header = "committer GitHub <" + mailbox + "> 1700000000 +0000";
    scan(1, "fixture\n\n" + header);
    env.GIT_AUTHOR_EMAIL = mailbox;
    scan(1);
    env.GIT_AUTHOR_EMAIL = "fixture@example.invalid";
    env.GIT_COMMITTER_NAME = "Fixture";
    scan(1);
    env.GIT_COMMITTER_NAME = "GitHub";
    env.GIT_COMMITTER_EMAIL = "other" + mailbox;
    scan(1);
    env.GIT_COMMITTER_EMAIL = mailbox;
    const fake = [
      "tree " + tree,
      "author Fixture <fixture@example.invalid> 1700000000 +0000",
      header,
      "",
    ].join("\n");
    writeFileSync(join(cwd, "commit"), fake);
    git("add", "--", "commit");
    writeFileSync(join(cwd, "commit"), "clean");
    const snapshot = git("write-tree");
    git("read-tree", tree);
    scan(1, "blob", snapshot);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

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
