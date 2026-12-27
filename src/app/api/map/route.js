import { guardRead } from "@/lib/security";
import prisma from "@/lib/prisma";
import { parseValidatedSearchParams, toErrorResponse } from "@/lib/security";
import { query, viewportSQL } from "@/lib/viewport.mjs";
export async function GET(request) {
  const blocked = await guardRead(request, "map", 60);
  if (blocked) return blocked;
  try {
    const params = parseValidatedSearchParams(request, query);
    const [, [result]] = await prisma.$transaction([
      prisma.$executeRaw`SET LOCAL statement_timeout='4s'`,
      prisma.$queryRaw(viewportSQL(params)),
    ]);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return toErrorResponse(e, "Area reports unavailable. Please retry.");
  }
}
