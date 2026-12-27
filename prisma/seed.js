const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
require("dotenv").config({ path: ".env.local" });
const url = new URL(process.env.DATABASE_URL);
if (
  !["development", "test"].includes(process.env.NODE_ENV) ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  !/^\/\w+_(dev|test)$/.test(url.pathname) ||
  !process.env.LOCAL_ADMIN_PASSWORD ||
  process.env.LOCAL_ADMIN_PASSWORD.length < 16 ||
  Buffer.byteLength(process.env.LOCAL_ADMIN_PASSWORD) > 72
)
  throw Error(
    "Explicit local dev/test environment and LOCAL_ADMIN_PASSWORD (16+ characters) required.",
  );
const prisma = new PrismaClient();
prisma.user
  .create({
    data: {
      email: "moderator@example.invalid",
      role: "admin",
      displayName: "Local moderator",
      passwordHash: bcrypt.hashSync(process.env.LOCAL_ADMIN_PASSWORD, 12),
    },
  })
  .catch(() => {
    console.error("Local seed failed. Check the fixture and database.");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
