import { guardRead } from "@/lib/security";
import { requireUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  applyRateLimit,
  logSecurityEvent,
  readValidatedJson,
  requireCsrf,
  toErrorResponse,
} from "@/lib/security";
import { profileUpdateSchema } from "@/lib/validation";

async function buildProfile(user) {
  const groupedByStatus = await prisma.report.groupBy({
    by: ["status"],
    where: { userId: user.id },
    _count: { _all: true },
  });
  const totalReports = groupedByStatus.reduce(
    (n, row) => n + row._count._all,
    0,
  );
  const fixedReports =
    groupedByStatus.find((r) => r.status === "fixed")?._count._all || 0;

  const reportStats = {
    reported: 0,
    in_progress: 0,
    fixed: 0,
  };

  for (const row of groupedByStatus) {
    reportStats[row.status] = row._count._all;
  }

  return {
    id: user.id,
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    avatar: user.avatarUrl,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    location: user.location,
    role: user.role,
    memberSince: user.createdAt,
    totalReports,
    fixedRate:
      totalReports > 0 ? Math.round((fixedReports / totalReports) * 100) : 0,
    reportStats,
  };
}

export async function GET(request) {
  const blocked = await guardRead(request);
  if (blocked) return blocked;
  try {
    const auth = await requireUser(request);
    if (auth.response) {
      return auth.response;
    }

    return Response.json(await buildProfile(auth.user));
  } catch (error) {
    return toErrorResponse(error, "Failed to fetch profile");
  }
}

export async function PATCH(request) {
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
      bucket: "profile:update",
      identity: auth.user.id,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    });

    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const { displayName, bio, location, avatarUrl } = await readValidatedJson(
      request,
      profileUpdateSchema,
    );

    const updatedUser = await prisma.user.update({
      where: { id: auth.user.id },
      data: {
        displayName,
        bio,
        location,
        avatarUrl,
      },
    });

    return Response.json(await buildProfile(updatedUser));
  } catch (error) {
    if (!error?.issues) {
      logSecurityEvent("profile_update_failed", request, {});
    }
    return toErrorResponse(error, "Failed to update profile");
  }
}
