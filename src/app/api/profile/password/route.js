import bcrypt from "bcryptjs";
import { getCurrentSession, newSession, setSessionCookie } from "@/lib/auth";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  applyRateLimit,
  requireCsrf,
  unauthorizedError,
  validationError,
  readValidatedJson,
  toErrorResponse,
} from "@/lib/security";
import { passwordChangeSchema } from "@/lib/validation";
export async function PATCH(request) {
  try {
    const session = await getCurrentSession(request, true);
    if (!session) return unauthorizedError();
    const denied =
      requireCsrf(request) ||
      (await applyRateLimit(request, {
        bucket: "password",
        identity: session.userId,
        limit: 5,
        windowMs: 3600000,
      }));
    if (denied) return denied;
    const { currentPassword, newPassword } = await readValidatedJson(
      request,
      passwordChangeSchema,
    );
    if (!(await bcrypt.compare(currentPassword, session.user.passwordHash)))
      return validationError("Current password is incorrect.");
    const passwordHash = await bcrypt.hash(newPassword, 12);
    const { token, expiresAt, sessionTokenHash } = newSession();
    await prisma.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id: session.userId, passwordHash: session.user.passwordHash },
        data: { passwordHash, passwordUpdatedAt: new Date() },
      });
      if (!result.count) throw Error("Account changed");
      const rotated = await tx.session.updateMany({
        where: {
          id: session.id,
          userId: session.userId,
          expiresAt: { gt: new Date() },
        },
        data: { sessionTokenHash, expiresAt },
      });
      if (!rotated.count) throw Error("Session expired");
      await tx.session.deleteMany({
        where: { userId: session.userId, id: { not: session.id } },
      });
    });
    const response = NextResponse.json({ success: true });
    setSessionCookie(response, token, expiresAt);
    return response;
  } catch (e) {
    return toErrorResponse(e, "Password change failed.");
  }
}
