import { guardRead } from "@/lib/security";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { serializeReport, photoRefs } from "@/lib/reports";
import { parseValidatedSearchParams, toErrorResponse } from "@/lib/security";
import { myReportsQuerySchema } from "@/lib/validation";

export async function GET(request) {
  const blocked = await guardRead(request);
  if (blocked) return blocked;
  try {
    const user = await getCurrentUser(request);
    if (!user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { limit } = parseValidatedSearchParams(request, myReportsQuerySchema);

    const reports = await prisma.report.findMany({
      where: { userId: user.id },
      include: {
        images: photoRefs,
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return Response.json(reports.map((r) => serializeReport(r, user)));
  } catch (error) {
    return toErrorResponse(error, "Failed to fetch your reports");
  }
}
