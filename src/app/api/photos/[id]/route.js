import { guardRead, toErrorResponse } from "@/lib/security";
import prisma from "@/lib/prisma";
import { z } from "zod";

export async function GET(request, { params }) {
  const blocked = await guardRead(request, "media", 90);
  if (blocked) return blocked;
  try {
    const { id } = await params;
    const photo =
      z.uuid().safeParse(id).success &&
      (await prisma.photo.findFirst({
        where: {
          id,
          expires: null,
          image: {
            report: {
              hidden: false,
              OR: [{ sourceKey: null }, { source: { enabled: true } }],
            },
          },
        },
        select: { data: true },
      }));
    const headers = {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": 'inline; filename="report.webp"',
      "Cross-Origin-Resource-Policy": "same-origin",
    };
    if (!photo) return new Response(null, { status: 404, headers });
    return new Response(photo.data, {
      headers: { ...headers, "Content-Type": "image/webp" },
    });
  } catch (error) {
    return toErrorResponse(error, "Photo unavailable.");
  }
}
