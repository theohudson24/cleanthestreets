const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const { spawn } = require("child_process");

const envLocalPath = path.resolve(process.cwd(), ".env.local");
const envPath = path.resolve(process.cwd(), ".env");

if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
}

if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath, override: false });
}

const prismaBin = require.resolve("prisma");

const child = spawn(process.execPath, [prismaBin, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, CHECKPOINT_DISABLE: "1" },
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 1);
});

child.on("error", () => {
  console.error("Failed to run Prisma CLI.");
  process.exit(1);
});
