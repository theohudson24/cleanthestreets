import "server-only";
import { readBytes, RequestError } from "./body.mjs";
import { isIP } from "node:net";
import prisma from "@/lib/prisma";
import crypto from "crypto";
import { ZodError } from "zod";

export const CSRF_COOKIE_NAME = "cleanthestreets_csrf";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getCookieValue(request, name) {
  return request.cookies.get(name)?.value || null;
}

function getClientIp(request) {
  const forwarded =
    process.env.TRUST_PROXY === "true" && request.headers.get("x-real-ip");
  if (forwarded && isIP(forwarded))
    return isIP(forwarded) === 6
      ? new URL("http://[" + forwarded + "]").hostname
      : forwarded;
  return "shared";
}

export function createCsrfToken() {
  return crypto.randomBytes(32).toString("hex");
}

export function setCsrfCookie(response, token = createCsrfToken()) {
  response.cookies.set(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    sameSite: "strict",
    secure: shouldUseSecureCookies(),
    path: "/",
  });

  return token;
}

export function clearCsrfCookie(response) {
  response.cookies.set(CSRF_COOKIE_NAME, "", {
    httpOnly: false,
    sameSite: "strict",
    secure: shouldUseSecureCookies(),
    expires: new Date(0),
    path: "/",
  });
}

export function shouldUseSecureCookies() {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.COOKIE_SECURE === "true"
  )
    return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  return process.env.NODE_ENV === "production";
}

export function getCsrfToken(request) {
  const token = getCookieValue(request, CSRF_COOKIE_NAME);
  return /^[0-9a-f]{64}$/.test(token || "") ? token : null;
}

export function logSecurityEvent(type, request) {
  console.warn(
    "[security]",
    JSON.stringify({
      type,
      method: request.method,
      timestamp: new Date().toISOString(),
    }),
  );
}

export function jsonError(message, status, extras) {
  return Response.json({ error: message, ...(extras || {}) }, { status });
}

export function serverError(message = "Internal server error") {
  return jsonError(message, 500);
}

export function validationError(message) {
  return jsonError(message, 400);
}

export function forbiddenError(message = "Forbidden") {
  return jsonError(message, 403);
}

export function unauthorizedError(message = "Unauthorized") {
  return jsonError(message, 401);
}

export function tooManyRequestsError(retryAfterSeconds) {
  return Response.json(
    { error: "Too many requests. Please try again later." },
    {
      status: 429,
      headers: retryAfterSeconds
        ? { "Retry-After": String(retryAfterSeconds) }
        : undefined,
    },
  );
}

export async function readValidatedJson(request, schema) {
  if (
    !/^application\/json(?:\s*;|$)/i.test(
      request.headers.get("content-type") || "",
    )
  )
    throw new RequestError(415, "Send JSON.");
  let body;
  try {
    const bytes = await readBytes(request, 16384, 10000);
    body = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      (key, value) => {
        if (typeof value === "string" && value.includes("\u0000"))
          throw Error();
        return value;
      },
    );
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, "Invalid JSON.");
  }
  const result = schema.safeParse(body);

  if (!result.success) {
    throw result.error;
  }

  return result.data;
}

export function parseValidatedSearchParams(request, schema) {
  const url = new URL(request.url);
  if (
    url.search.length > 2048 ||
    new Set(url.searchParams.keys()).size !== url.searchParams.size
  )
    throw new RequestError(400, "Invalid query.");
  const values = Object.fromEntries(url.searchParams.entries());
  const result = schema.safeParse(values);

  if (!result.success) {
    throw result.error;
  }

  return result.data;
}

export function parseValidatedParam(value, schema) {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw result.error;
  }

  return result.data;
}

export function toErrorResponse(error, fallbackMessage) {
  if (error instanceof RequestError)
    return jsonError(error.message, error.status);
  if (["P2024", "P2028", "P1001", "P1008"].includes(error?.code))
    return jsonError("Service busy. Please retry.", 503);
  if (error instanceof ZodError) {
    return validationError(
      error.issues[0]?.code === "unrecognized_keys"
        ? "Unexpected field."
        : error.issues[0]?.message || "Invalid request.",
    );
  }

  return serverError(fallbackMessage);
}

export function enforceSameOrigin(request) {
  const origin = request.headers.get("origin");
  if (
    process.env.NODE_ENV === "production" &&
    !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(
      process.env.APP_ORIGIN || "",
    )
  )
    return forbiddenError("Configure an HTTPS APP_ORIGIN.");
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return forbiddenError();
  if (!origin) return forbiddenError("Origin required.");

  const expectedOrigin = getExpectedOrigin(request);
  if (origin === expectedOrigin) return null;

  logSecurityEvent("csrf_origin_mismatch", request);
  return forbiddenError("Cross-site request blocked.");
}

function getExpectedOrigin(request) {
  const configuredOrigin = process.env.APP_ORIGIN;
  if (configuredOrigin) {
    return configuredOrigin;
  }

  return new URL(request.url).origin;
}

export function requireCsrf(request) {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) {
    return null;
  }

  if (new URL(request.url).search) return validationError("Unexpected query.");
  const originCheck = enforceSameOrigin(request);
  if (originCheck) {
    return originCheck;
  }

  const csrfCookie = getCsrfToken(request);
  const csrfHeader = request.headers.get("x-csrf-token");

  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    logSecurityEvent("csrf_token_mismatch", request, {
      hasCookie: String(Boolean(csrfCookie)),
      hasHeader: String(Boolean(csrfHeader)),
    });
    return forbiddenError("Invalid CSRF token.");
  }

  return null;
}

export async function applyRateLimit(request, options) {
  const identity = options.identity || getClientIp(request);
  const key = crypto
    .createHash("sha256")
    .update(options.bucket + ":" + identity)
    .digest("hex");

  const [entry] = await prisma.$queryRaw`
 INSERT INTO "Throttle" ("key","count","expires") VALUES (${key},1,now()+${options.windowMs}::int*interval '1 ms')
 ON CONFLICT ("key") DO UPDATE SET
 "count"=CASE WHEN "Throttle".expires<=now() THEN 1 ELSE least("Throttle".count+1,1000000) END,
 expires=CASE WHEN "Throttle".expires<=now() THEN excluded.expires ELSE "Throttle".expires END
 RETURNING "count","expires"`;
  if (Math.random() < 0.02)
    await prisma.$executeRaw`DELETE FROM "Throttle" WHERE key IN (SELECT key FROM "Throttle" WHERE expires<now() LIMIT 100) AND expires<now()`;
  const limit = Math.max(
    1,
    Math.floor(
      (options.limit * Number(process.env.RATE_LIMIT_PERCENT ?? 100)) / 100,
    ),
  );
  if (entry.count > limit)
    return tooManyRequestsError(
      Math.max(1, Math.ceil((entry.expires - Date.now()) / 1000)),
    );
  if (options.reservation)
    options.reservation.release = () =>
      prisma.throttle.updateMany({
        where: { key, expires: entry.expires, count: { gt: 0 } },
        data: { count: { decrement: 1 } },
      });
  return null;
}

export async function guardRead(request, bucket = "read", limit = 120) {
  try {
    const url = new URL(request.url);
    if (url.search.length > 2048) return jsonError("Query too long.", 414);
    if (new Set(url.searchParams.keys()).size !== url.searchParams.size)
      return validationError("Repeated parameter.");
    if (
      url.search &&
      ![
        "/api/map",
        "/api/reports",
        "/api/me/reports",
        "/api/search",
        "/api/leaderboard",
      ].includes(url.pathname)
    )
      return validationError("Unexpected query.");
    return await applyRateLimit(request, { bucket, limit, windowMs: 60000 });
  } catch {
    return jsonError("Service busy. Please retry.", 503);
  }
}
