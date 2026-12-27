import { testIdentity } from "@/lib/config.mjs";
import prisma from "@/lib/prisma";
import { setTimeout as wait } from "node:timers/promises";
import {
  applyRateLimit,
  readValidatedJson,
  requireCsrf,
  toErrorResponse,
} from "@/lib/security";
import { signupSchema } from "@/lib/validation";
import bcrypt from "bcryptjs";

const PASSWORD_HASH_ROUNDS = 12;

export async function POST(request) {
  try {
    const csrfError = requireCsrf(request);
    if (csrfError) {
      return csrfError;
    }

    const throttle = await applyRateLimit(request, {
      bucket: "auth/signup",
      limit: 6,
      windowMs: 3600000,
    });
    if (throttle) return throttle;
    const { email, password, displayName } = await readValidatedJson(
      request,
      signupSchema,
    );
    const rateLimitResponse = await applyRateLimit(request, {
      bucket: "auth:signup",
      identity: email,
      limit: 5,
      windowMs: 10 * 60 * 1000,
    });

    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    // Perform the same costly work before checking eligibility. A unique index
    // handles concurrent submissions without replacing existing credentials.
    const start = performance.now();
    const passwordHash = await bcrypt.hash(password, PASSWORD_HASH_ROUNDS);
    if (!testIdentity(email)) {
      await prisma.user.createMany({
        data: [{ email, passwordHash, displayName }],
        skipDuplicates: true,
      });
    }
    // Absorb ordinary differences in insert time without busy waiting.
    const remaining = 500 - (performance.now() - start);
    if (remaining > 0) await wait(Math.ceil(remaining));
    return Response.json(
      {
        message:
          "Sign in to continue. If you already have an account, use your existing password.",
      },
      { status: 202, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error, "Sign up failed");
  }
}
