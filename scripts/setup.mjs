import { randomBytes } from "node:crypto";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
if (existsSync(".env") || existsSync(".env.local"))
  throw Error("Existing configuration detected. Follow README upgrade steps.");
const password = randomBytes(32).toString("hex");
const template = readFileSync(".env.example", "utf8");
writeFileSync(
  ".env.local",
  template
    .replace("POSTGRES_PASSWORD=", "POSTGRES_PASSWORD=" + password)
    .replace("GENERATE_LOCALLY", password),
  { flag: "wx", mode: 0o600 },
);
console.log(
  "Local database credentials written to .env.local. Keep this file private.",
);
