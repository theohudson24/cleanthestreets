import { guardRead } from "@/lib/security";
import { getCurrentUser, isAdmin, requireUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { details, canManageReport, serializeReport } from "@/lib/reports";
import {
  applyRateLimit,
  forbiddenError,
  logSecurityEvent,
  parseValidatedParam,
  readValidatedJson,
  requireCsrf,
  toErrorResponse,
} from "@/lib/security";
import { reportIdSchema, updateReportSchema } from "@/lib/validation";

async function parseId(params) {
  const resolvedParams = await params;
  return parseValidatedParam(resolvedParams.id, reportIdSchema);
}

export async function GET(request, { params }) {
  const blocked = await guardRead(request);
  if (blocked) return blocked;
  try {
    const id = await parseId(params);
    const viewer = await getCurrentUser(request);
    const report = await prisma.report.findFirst({
      where: isAdmin(viewer)
        ? { id }
        : {
            id,
            hidden: false,
            OR: [{ sourceKey: null }, { source: { enabled: true } }],
          },
      include: details,
    });

    if (!report) {
      return Response.json({ error: "Report not found" }, { status: 404 });
    }

    return Response.json(serializeReport(report, viewer));
  } catch (error) {
    return toErrorResponse(error, "Failed to fetch report");
  }
}

export async function PATCH(request, { params }) {
  try {
    const auth = await requireUser(request);
    if (auth.response) {
      return auth.response;
    }

    const csrfError = requireCsrf(request);
    if (csrfError) {
      return csrfError;
    }

    const rateLimitResponse = await applyRateLimit(request, {
      bucket: "reports:update",
      identity: auth.user.id,
      limit: 30,
      windowMs: 15 * 60 * 1000,
    });

    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const id = await parseId(params);
    const existing = await prisma.report.findUnique({
      where: { id },
      select: { id: true, userId: true, sourceKey: true, hidden: true },
    });

    if (!existing) {
      return Response.json({ error: "Report not found" }, { status: 404 });
    }

    if (
      !canManageReport(auth.user, existing) &&
      !(isAdmin(auth.user) && existing.sourceKey)
    ) {
      logSecurityEvent("report_update_forbidden", request, {
        userId: auth.user.id,
        reportId: String(id),
      });
      return forbiddenError();
    }

    const body = await readValidatedJson(request, updateReportSchema);
    if (
      existing.sourceKey &&
      (!isAdmin(auth.user) || Object.keys(body).some((k) => k !== "hidden"))
    )
      return forbiddenError("Source records are read-only.");
    if (body.hidden !== undefined && !isAdmin(auth.user))
      return forbiddenError();
    if (isAdmin(auth.user)) {
      const blocked = await applyRateLimit(request, {
        bucket: "moderate",
        identity: auth.user.id,
        limit: 20,
        windowMs: 3600000,
      });
      if (blocked) return blocked;
    }
    const data = {
      hidden: body.hidden,
      events: {
        create: {
          actor: auth.user.id,
          action:
            body.hidden !== undefined
              ? body.hidden
                ? "Hidden"
                : "Restored"
              : body.status || "Report edited",
        },
      },
    };

    if (body.description !== undefined) {
      data.description = body.description;
    }

    if (body.address !== undefined) {
      data.address = body.address;
    }

    if (body.severity !== undefined) {
      data.severity = body.severity;
    }

    if (body.issueType !== undefined) {
      data.issueType = body.issueType;
    }

    if (body.status !== undefined) {
      if (!isAdmin(auth.user)) {
        logSecurityEvent("report_status_update_forbidden", request, {
          userId: auth.user.id,
          reportId: String(id),
        });
        return forbiddenError("Only admins can update report status.");
      }

      data.status = body.status;
    }

    const { events, ...changes } = data;
    const updated = await prisma.$transaction(async (tx) => {
      const condition = isAdmin(auth.user)
        ? { sourceKey: existing.sourceKey }
        : { userId: auth.user.id, sourceKey: null };
      const changed = await tx.report.updateMany({
        where: { id, ...condition },
        data: changes,
      });
      if (!changed.count) throw Error("Report changed");
      await tx.reportEvent.create({ data: { reportId: id, ...events.create } });
      return tx.report.findUnique({ where: { id }, include: details });
    });

    return Response.json(serializeReport(updated, auth.user));
  } catch (error) {
    return toErrorResponse(error, "Failed to update report");
  }
}

export async function DELETE(request, { params }) {
  try {
    const auth = await requireUser(request);
    if (auth.response) {
      return auth.response;
    }

    const csrfError = requireCsrf(request);
    if (csrfError) {
      return csrfError;
    }

    const rateLimitResponse = await applyRateLimit(request, {
      bucket: "reports:delete",
      identity: auth.user.id,
      limit: 15,
      windowMs: 15 * 60 * 1000,
    });

    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const id = await parseId(params);
    const existing = await prisma.report.findUnique({
      where: { id },
      select: { id: true, userId: true, sourceKey: true, hidden: true },
    });

    if (!existing) {
      return Response.json({ error: "Report not found" }, { status: 404 });
    }

    if (!canManageReport(auth.user, existing)) {
      logSecurityEvent("report_delete_forbidden", request, {
        userId: auth.user.id,
        reportId: String(id),
      });
      return forbiddenError();
    }

    await prisma.$transaction(async (tx) => {
      await tx.reportImage.deleteMany({ where: { reportId: id } });
      const deleted = await tx.report.deleteMany({
        where: {
          id,
          sourceKey: null,
          ...(isAdmin(auth.user) ? {} : { userId: auth.user.id }),
        },
      });
      if (!deleted.count) throw Error("Report changed");
    });

    return Response.json({ success: true });
  } catch (error) {
    return toErrorResponse(error, "Failed to delete report");
  }
}
