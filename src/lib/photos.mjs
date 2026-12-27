import { readBytes } from "./body.mjs";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

export const maxBytes = 5 * 1024 ** 2;

export function readPhoto(request) {
  return readBytes(request, maxBytes, 30000);
}
export async function encodePhoto(buffer) {
  if (!buffer.length || buffer.length > maxBytes) throw Error("size");
  const png = buffer
    .subarray(0, 8)
    .equals(Buffer.from("89504e470d0a1a0a", "hex"));
  const jpeg = buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255;
  const webp =
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP";
  if (!(png || jpeg || webp)) throw Error("type");
  if (png) {
    for (let i = 8; i + 8 <= buffer.length; i += 12 + buffer.readUInt32BE(i)) {
      if (buffer.toString("ascii", i + 4, i + 8) === "acTL")
        throw Error("animation");
    }
  }
  const input = sharp(buffer, {
    limitInputPixels: 36000000,
    failOn: "warning",
  });
  const meta = await input.metadata();
  if (
    meta.width > 12000 ||
    meta.height > 12000 ||
    meta.width * meta.height > 36000000
  )
    throw Error("dimensions");
  if (!["jpeg", "png", "webp"].includes(meta.format) || meta.pages > 1)
    throw Error("type");
  const { data, info } = await input
    .timeout({ seconds: 8 })
    .rotate()
    .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  if (data.length > maxBytes) throw Error("size");
  return { data, bytes: data.length, width: info.width, height: info.height };
}

export async function storePhoto(db, owner, encoded, reportImageId = null) {
  return db.$transaction(async (tx) => {
    // Serialize quota checks across application instances.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(123, 456)`;
    await tx.photo.deleteMany({
      where: { expires: { lte: new Date() }, reportImageId: null },
    });
    const sum = async (where) =>
      (await tx.photo.aggregate({ where, _sum: { bytes: true } }))._sum.bytes ||
      0;
    if (
      (await sum({})) + encoded.bytes > 1024 ** 3 ||
      (await sum({ owner })) + encoded.bytes > 50 * 1024 ** 2 ||
      (!reportImageId &&
        (await tx.photo.count({ where: { owner, reportImageId: null } })) >= 10)
    )
      return null;
    return tx.photo.create({
      data: {
        ...encoded,
        owner,
        id: randomUUID(),
        reportImageId,
        expires: reportImageId ? null : new Date(Date.now() + 7200000),
      },
      select: { id: true },
    });
  });
}
