import { encodePhoto, readPhoto, storePhoto } from "@/lib/photos.mjs";
import { requireUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  requireCsrf,
  applyRateLimit,
  jsonError,
  validationError,
  toErrorResponse,
} from "@/lib/security";
export async function POST(request) {
  try {
    return await upload(request);
  } catch (e) {
    return toErrorResponse(e, "Photo unavailable.");
  }
}
async function upload(request) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const denied =
    requireCsrf(request) ||
    (await applyRateLimit(request, {
      identity: auth.user.id,
      bucket: "photos",
      limit: 10,
      windowMs: 3600000,
    }));
  if (denied) return denied;
  const globalLimit = await applyRateLimit(request, {
    bucket: "upload-total",
    identity: "all",
    limit: 60,
    windowMs: 60000,
  });
  if (globalLimit) return globalLimit;
  if ((globalThis.__photoJobs ?? 0) >= 2)
    return jsonError("Photo processing busy. Try again shortly.", 503);
  globalThis.__photoJobs = (globalThis.__photoJobs || 0) + 1;
  try {
    return await processUpload(request, auth.user.id);
  } finally {
    globalThis.__photoJobs--;
  }
}
async function processUpload(request, owner) {
  let photo;
  try {
    photo = await encodePhoto(await readPhoto(request));
  } catch {
    return validationError(
      "Choose a valid JPG, PNG or WebP up to 5 MB and 36 megapixels.",
    );
  }
  try {
    const stored = await storePhoto(prisma, owner, photo);
    if (!stored)
      return jsonError(
        "Photo limit reached. Retry later or remove the photo.",
        507,
      );
    return Response.json(stored);
  } catch {
    return jsonError("Photo upload failed. Retry or remove it.", 503);
  }
}
