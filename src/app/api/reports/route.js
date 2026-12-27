import { guardRead } from "@/lib/security";
import { getCurrentUser, requireUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { serializeReport, photoRefs } from "@/lib/reports";
import {
  applyRateLimit,
  parseValidatedSearchParams,
  readValidatedJson,
  requireCsrf,
  toErrorResponse,
} from "@/lib/security";
import { createReportSchema, reportsQuerySchema } from "@/lib/validation";

export async function GET(request) {
  const blocked = await guardRead(request);
  if (blocked) return blocked;
  try {
    const user = await getCurrentUser(request);
    const { limit, page, issueType, status, mine } = parseValidatedSearchParams(
      request,
      reportsQuerySchema,
    );

    const where = {
      hidden: false,
      OR: [{ sourceKey: null }, { source: { enabled: true } }],
    };

    if (issueType) {
      where.issueType = issueType;
    }

    if (status) {
      where.status = status;
    }

    if (mine) {
      if (!user) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }

      where.userId = user.id;
    }

    const [reports, total] = await Promise.all([
      prisma.report.findMany({
        where,
        include: {
          images: photoRefs,
          source: true,
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.report.count({ where }),
    ]);

    return Response.json({
      items: reports.map((r) => serializeReport(r, user)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(Math.ceil(total / limit), 1),
      },
    });
  } catch (error) {
    return toErrorResponse(error, "Failed to fetch reports");
  }
}

export async function POST(request) {
  try {
    const auth = await requireUser(request);
    if (auth.response) {
      return auth.response;
    }

    const csrfError = requireCsrf(request);
    if (csrfError) {
      return csrfError;
    }

    const body = await readValidatedJson(request, createReportSchema);
    const rateLimitResponse = await applyRateLimit(request, {
      bucket: "reports:create",
      identity: auth.user.id,
      limit: 10,
      windowMs: 3600000,
    });

    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const { images, ...fields } = body;
    const userId = auth.user.id;
    const created = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(9,hashtext(${userId}))`;
      if (fields.submissionId) {
        const prior = await tx.report.findFirst({
          where: { submissionId: fields.submissionId, userId },
          include: { images: photoRefs },
        });
        if (prior) return prior;
      }
      // Legacy clients without a submission UUID also need protection against rapid repeats.
      const duplicate = await tx.report.findFirst({
        where: {
          userId,
          sourceKey: null,
          issueType: fields.issueType,
          latitude: fields.latitude,
          longitude: fields.longitude,
          description: fields.description ?? null,
          address: fields.address ?? null,
          severity: fields.severity ?? null,
          createdAt: { gt: new Date(Date.now() - 60000) },
        },
        include: { images: photoRefs },
      });
      if (duplicate) {
        if (!images.length && !duplicate.images.length) return duplicate;
        return "duplicate";
      }
      const available = {
        owner: userId,
        reportImageId: null,
        expires: { gt: new Date() },
      };
      const uploads = await tx.photo.findMany({
        where: { ...available, id: { in: images } },
        select: { id: true, width: true, height: true, bytes: true },
      });
      if (uploads.length !== images.length) return null;
      const report = await tx.report.create({
        data: { ...fields, userId },
        select: { id: true },
      });
      for (const { id, ...meta } of uploads) {
        const image = await tx.reportImage.create({
          data: {
            ...meta,
            reportId: report.id,
            url: "/api/photos/" + id,
            format: "webp",
          },
        });
        const claimed = await tx.photo.updateMany({
          where: { ...available, id },
          data: { reportImageId: image.id, expires: null },
        });
        if (!claimed.count) throw Error("Photo already claimed");
      }
      return tx.report.findUnique({
        where: { id: report.id },
        include: { images: photoRefs },
      });
    });
    if (created === "duplicate")
      return Response.json(
        { error: "A matching report was just submitted. Check My reports." },
        { status: 409 },
      );
    if (!created)
      return Response.json(
        { error: "Photo expired or unavailable. Reselect it." },
        { status: 400 },
      );
    return Response.json(serializeReport(created, auth.user), { status: 201 });
  } catch (error) {
    return toErrorResponse(error, "Failed to create report");
  }
}
