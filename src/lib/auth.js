import "server-only";
import { testIdentity } from "./config.mjs";
import crypto from "crypto";
import { cookies } from "next/headers";
import prisma from "@/lib/prisma";
import {
  clearCsrfCookie,
  setCsrfCookie,
  shouldUseSecureCookies,
  unauthorizedError,
} from "@/lib/security";

export const SESSION_COOKIE_NAME = "cleanthestreets_session";

const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 30;

function hashSessionToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function getCookieStore(request) {
  return request?.cookies ?? (await cookies());
}

export function toPublicUser(user) {
  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    location: user.location,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

const publicFields = {
  id: true,
  email: true,
  displayName: true,
  avatarUrl: true,
  bio: true,
  location: true,
  role: true,
  createdAt: true,
  updatedAt: true,
};
export function newSession() {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  return { token, expiresAt, sessionTokenHash: hashSessionToken(token) };
}

export async function createSession(user) {
  const { token, expiresAt, sessionTokenHash } = newSession();
  await prisma.$transaction(async (tx) => {
    // Lock the account so an in-flight login cannot outlive a concurrent password change.
    const [current] =
      await tx.$queryRaw`SELECT "passwordHash" FROM "User" WHERE id=${user.id} FOR UPDATE`;
    if (!current || current.passwordHash !== user.passwordHash)
      throw Error("Credentials changed");
    await tx.session.create({
      data: {
        sessionTokenHash,
        userId: user.id,
        expiresAt,
      },
    });
  });
  return { token, expiresAt };
}

export async function getCurrentSession(request, withPassword = false) {
  const token = (await getCookieStore(request)).get(SESSION_COOKIE_NAME)?.value;
  if (!/^[a-f0-9]{64}$/.test(token || "")) return null;

  const session = await prisma.session.findUnique({
    where: { sessionTokenHash: hashSessionToken(token) },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      user: { select: { ...publicFields, passwordHash: withPassword } },
    },
  });

  if (
    !session ||
    session.expiresAt <= new Date() ||
    testIdentity(session.user.email)
  )
    return null;
  return session;
}

export async function getCurrentUser(request) {
  const session = await getCurrentSession(request);
  return session?.user ?? null;
}

export async function requireUser(request) {
  const user = await getCurrentUser(request);
  if (!user) {
    return {
      user: null,
      response: unauthorizedError(),
    };
  }

  return { user, response: null };
}

export function isAdmin(user) {
  return user?.role === "admin";
}

export async function invalidateSession(request) {
  const token = (await getCookieStore(request)).get(SESSION_COOKIE_NAME)?.value;
  if (!/^[a-f0-9]{64}$/.test(token || "")) return;

  await prisma.session.deleteMany({
    where: { sessionTokenHash: hashSessionToken(token) },
  });
}

export function setSessionCookie(response, token, expiresAt) {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(),
    expires: expiresAt,
    path: "/",
    priority: "high",
  });

  setCsrfCookie(response);
}

export function clearSessionCookie(response) {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(),
    expires: new Date(0),
    path: "/",
    priority: "high",
  });

  clearCsrfCookie(response);
}
