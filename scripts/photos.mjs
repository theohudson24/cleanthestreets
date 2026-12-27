import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";
import { readFile, stat } from "node:fs/promises";
import { encodePhoto, storePhoto, maxBytes } from "../src/lib/photos.mjs";
dotenv.config({ path: ".env.local" });
dotenv.config();
const db = new PrismaClient();
const [arg, file] = process.argv.slice(2);
try {
  const where = { photo: null };
  if (!arg) {
    console.table(
      await db.reportImage.findMany({
        where,
        take: 100,
        orderBy: { id: "asc" },
        select: { id: true, reportId: true },
      }),
    );
  } else {
    if (!/^[1-9]\d*$/.test(arg) || !file)
      throw Error("Supply a ReportImage ID and a local original");
    const image = await db.reportImage.findFirst({
      where: { ...where, id: Number(arg) },
      select: { report: { select: { userId: true } } },
    });
    if (!image) throw Error("Missing reference or already restored");
    const info = await stat(file);
    if (!info.isFile() || info.size > maxBytes) throw Error("Invalid file");
    const stored = await storePhoto(
      db,
      image.report.userId || "legacy",
      await encodePhoto(await readFile(file)),
      Number(arg),
    );
    if (!stored) throw Error("Photo quota reached");
    console.log("Restored image", arg);
  }
} catch {
  console.error(
    "Photo operation failed. Check the local reference, file, quota and database.",
  );
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
