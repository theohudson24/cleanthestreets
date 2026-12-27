import "server-only";
import { PrismaClient } from "@prisma/client";

function createClient() {
  const raw = process.env.DATABASE_URL;
  if (!raw) return new PrismaClient();
  const url = new URL(raw);
  for (const [key, value] of Object.entries({
    connection_limit: 8,
    pool_timeout: 4,
    connect_timeout: 5,
    socket_timeout: 12,
  })) {
    if (!url.searchParams.has(key)) url.searchParams.set(key, String(value));
  }
  return new PrismaClient({
    datasources: { db: { url: url.href } },
    errorFormat: "minimal",
  });
}
const prisma = (globalThis.__prisma__ ??= createClient());
export default prisma;
