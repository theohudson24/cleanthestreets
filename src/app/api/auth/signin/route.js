import { testIdentity } from "@/lib/config.mjs";
import { randomBytes } from "node:crypto";
import prisma from "@/lib/prisma";
import { createSession, setSessionCookie, toPublicUser } from "@/lib/auth";
import {
  applyRateLimit,
  logSecurityEvent,
  readValidatedJson,
  requireCsrf,
  toErrorResponse,
} from "@/lib/security";
import { signinSchema } from "@/lib/validation";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";

let dummyHash;
export async function POST(request) {
  try {
    const csrfError = requireCsrf(request);
    if (csrfError) {
      return csrfError;
    }

    const throttle = await applyRateLimit(request, {
      bucket: "auth/signin",
      limit: 30,
      windowMs: 900000,
    });
    if (throttle) return throttle;
    const { email, password } = await readValidatedJson(request, signinSchema);
    const reservation = {};
    const rateLimitResponse = await applyRateLimit(request, {
      bucket: "auth:signin",
      identity: email,
      reservation,
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });

    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) dummyHash ??= bcrypt.hash(randomBytes(32).toString("hex"), 12);
    const valid = await bcrypt.compare(
      password,
      user?.passwordHash ?? (await dummyHash),
    );
    if (!user || !valid || testIdentity(email)) {
      logSecurityEvent("signin_failed", request);
      return Response.json(
        { error: "Invalid email or password" },
        { status: 401 },
      );
    }
    await reservation.release();
    const { token, expiresAt } = await createSession(user);
    const response = NextResponse.json({ user: toPublicUser(user) });
    setSessionCookie(response, token, expiresAt);

    return response;
  } catch (error) {
    return toErrorResponse(error, "Sign in failed");
  }
}
