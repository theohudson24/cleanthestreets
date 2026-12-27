import { requireUser } from "@/lib/auth";
import {
  applyRateLimit,
  requireCsrf,
  readValidatedJson,
  toErrorResponse,
  jsonError,
} from "@/lib/security";
import { reportIdSchema } from "@/lib/validation";
import prisma from "@/lib/prisma";
import { z } from "zod";
export async function POST(request, { params }) {
  try {
    const auth = await requireUser(request);
    if (auth.response) return auth.response;
    const userId = auth.user.id;
    const denied =
      requireCsrf(request) ||
      (await applyRateLimit(request, {
        bucket: "observe",
        identity: userId,
        limit: 30,
        windowMs: 3600000,
      }));
    if (denied) return denied;
    const reportId = reportIdSchema.parse((await params).id);
    const { type } = await readValidatedJson(
      request,
      z.object({ type: z.enum(["Still here", "Appears fixed"]) }).strict(),
    );
    const visible = await prisma.$transaction(async (tx) => {
      const [r] =
        await tx.$queryRaw`SELECT r.status FROM "Report" r WHERE r.id=${reportId} AND NOT r.hidden
        AND (r."sourceKey" IS NULL OR EXISTS (SELECT 1 FROM "Source" s WHERE s.key=r."sourceKey" AND s.enabled)) FOR UPDATE`;
      if (!r) return false;
      const prior = await tx.observation.findUnique({
        where: { reportId_userId: { reportId, userId } },
      });
      if (prior?.type === type && Date.now() - prior.observed.getTime() < 60000)
        return true;
      await tx.observation.upsert({
        where: { reportId_userId: { reportId, userId } },
        create: { reportId, userId, type },
        update: { type, observed: new Date() },
      });
      await tx.reportEvent.create({
        data: { reportId, actor: userId, action: "Community: " + type },
      });
      if (
        type === "Still here" &&
        ["reported", "possible", "in_progress"].includes(r.status)
      )
        await tx.report.update({
          where: { id: reportId },
          data: { confirmedAt: new Date() },
        });
      return true;
    });
    if (!visible) return jsonError("Report unavailable", 404);
    return Response.json({ success: true });
  } catch (e) {
    return toErrorResponse(e, "Observation could not be saved.");
  }
}
